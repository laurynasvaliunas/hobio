-- =============================================================================
-- Fix the access rules
-- =============================================================================
-- The baseline policies on children and group_members read each other, so every
-- query that touched them failed with "infinite recursion detected in policy".
-- That failure also hid several leaks. Both are fixed here, in one transaction,
-- because removing only the recursion would open the leaks:
--
--   * Anyone signed in could add themselves to any group, as assistant.
--   * An organizer could attach any profile or child to their own group and
--     then read that person's details.
--   * Members could read each other's email, phone and birth date.
--   * Every active group, including its invite code, was readable signed out.
--   * decrypt_medical_notes() decrypted any ciphertext for any parent.
--
-- The rules after this migration:
--   signed out        nothing
--   signed in         own rows only
--   member / parent   their groups' content, and other adults' name and avatar
--   organizer         everything in the groups they own
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. Policy helpers. SECURITY DEFINER, so they do not re-enter RLS.
-- -----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.is_my_child(c_id UUID)
RETURNS BOOLEAN
LANGUAGE SQL STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.children WHERE id = c_id AND parent_id = auth.uid()
  );
$$;

-- Does this child belong to a group the caller organizes?
CREATE OR REPLACE FUNCTION public.organizes_child(c_id UUID)
RETURNS BOOLEAN
LANGUAGE SQL STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.group_members gm
    WHERE gm.child_id = c_id
      AND gm.deleted_at IS NULL
      AND public.is_group_organizer(gm.group_id)
  );
$$;

-- Does this profile belong to a group the caller organizes?
CREATE OR REPLACE FUNCTION public.organizes_profile(p_id UUID)
RETURNS BOOLEAN
LANGUAGE SQL STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.group_members gm
    WHERE gm.profile_id = p_id
      AND gm.deleted_at IS NULL
      AND public.is_group_organizer(gm.group_id)
  );
$$;

-- Like is_group_member(), but also true while the caller waits for approval.
CREATE OR REPLACE FUNCTION public.has_group_membership(g_id UUID)
RETURNS BOOLEAN
LANGUAGE SQL STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.group_members gm
    WHERE gm.group_id = g_id
      AND gm.status IN ('active', 'pending')
      AND gm.deleted_at IS NULL
      AND (gm.profile_id = auth.uid() OR public.is_my_child(gm.child_id))
  );
$$;

-- Is this profile an active member of a group the caller is in or organizes?
CREATE OR REPLACE FUNCTION public.shares_group_with(p_id UUID)
RETURNS BOOLEAN
LANGUAGE SQL STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.group_members gm
    WHERE gm.profile_id = p_id
      AND gm.status = 'active'
      AND gm.deleted_at IS NULL
      AND (public.is_group_member(gm.group_id) OR public.is_group_organizer(gm.group_id))
  );
$$;

-- RLS cannot hide columns, so members read each other through this function,
-- which returns only a name and an avatar. Children are left out.
CREATE OR REPLACE FUNCTION public.get_group_directory(p_group_id UUID)
RETURNS TABLE (profile_id UUID, full_name TEXT, avatar_url TEXT)
LANGUAGE SQL STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT p.id, p.full_name, p.avatar_url
  FROM public.group_members gm
  JOIN public.profiles p ON p.id = gm.profile_id
  WHERE gm.group_id = p_group_id
    AND gm.status = 'active'
    AND gm.deleted_at IS NULL
    AND p.deleted_at IS NULL
    AND (public.is_group_member(p_group_id) OR public.is_group_organizer(p_group_id));
$$;

-- -----------------------------------------------------------------------------
-- 2. Policies
-- -----------------------------------------------------------------------------

DROP POLICY IF EXISTS profiles_select_self_and_related ON public.profiles;
CREATE POLICY profiles_select_self_or_organizer ON public.profiles
  FOR SELECT TO authenticated
  USING (id = auth.uid() OR public.organizes_profile(id));

DROP POLICY IF EXISTS children_select_organizer ON public.children;
CREATE POLICY children_select_organizer ON public.children
  FOR SELECT TO authenticated
  USING (public.organizes_child(id));

-- Discovery exposed whole rows, invite codes included. A public listing needs
-- its own view with only the columns meant for strangers.
DROP POLICY IF EXISTS groups_select_discoverable ON public.groups;
CREATE POLICY groups_select_owner_or_member ON public.groups
  FOR SELECT TO authenticated
  USING (
    public.is_org_owner(organization_id)
    OR (deleted_at IS NULL AND public.has_group_membership(id))
  );

-- An address without an organization used to be readable by everyone, and
-- deleting an organization turns its addresses into exactly that.
DROP POLICY IF EXISTS locations_select_related ON public.locations;
CREATE POLICY locations_select_related ON public.locations
  FOR SELECT TO authenticated
  USING (
    public.is_org_owner(organization_id)
    OR EXISTS (
      SELECT 1 FROM public.groups g
      WHERE g.organization_id = public.locations.organization_id
        AND public.is_group_member(g.id)
    )
  );

DROP POLICY IF EXISTS group_members_select_related ON public.group_members;
CREATE POLICY group_members_select_related ON public.group_members
  FOR SELECT TO authenticated
  USING (
    public.is_group_organizer(group_id)
    OR public.is_group_member(group_id)
    OR profile_id = auth.uid()
    OR public.is_my_child(child_id)
  );

-- No INSERT policy: joining goes through join_group_by_invite(), which checks
-- the code, the role it grants, the group size and who the child's parent is.
DROP POLICY IF EXISTS group_members_insert_self_or_organizer ON public.group_members;

-- Only the organizer approves, removes or changes the role of a member.
DROP POLICY IF EXISTS group_members_update_organizer_or_self ON public.group_members;
CREATE POLICY group_members_update_organizer ON public.group_members
  FOR UPDATE TO authenticated
  USING (public.is_group_organizer(group_id))
  WITH CHECK (public.is_group_organizer(group_id));

DROP POLICY IF EXISTS group_members_delete_organizer_or_self ON public.group_members;
CREATE POLICY group_members_delete_organizer_or_self ON public.group_members
  FOR DELETE TO authenticated
  USING (
    public.is_group_organizer(group_id)
    OR profile_id = auth.uid()
    OR public.is_my_child(child_id)
  );

-- show_on_leaderboard defaults to true, so it cannot mean "show to strangers".
DROP POLICY IF EXISTS user_stats_select_self_or_leaderboard ON public.user_stats;
CREATE POLICY user_stats_select_self_or_groupmates ON public.user_stats
  FOR SELECT TO authenticated
  USING (
    profile_id = auth.uid()
    OR (show_on_leaderboard AND public.shares_group_with(profile_id))
  );

DROP POLICY IF EXISTS user_achievements_select_self_or_leaderboard ON public.user_achievements;
CREATE POLICY user_achievements_select_self_or_groupmates ON public.user_achievements
  FOR SELECT TO authenticated
  USING (
    profile_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.user_stats s
      WHERE s.profile_id = public.user_achievements.profile_id
        AND s.show_on_leaderboard
        AND public.shares_group_with(s.profile_id)
    )
  );

-- -----------------------------------------------------------------------------
-- 3. Privileges
-- -----------------------------------------------------------------------------

-- The app reads nothing before sign-in.
DO $$
DECLARE t REGCLASS;
BEGIN
  FOR t IN
    SELECT c.oid::regclass FROM pg_class c
    WHERE c.relnamespace = 'public'::regnamespace
      AND c.relkind IN ('r', 'v', 'm', 'p', 'f')
      AND pg_has_role(c.relowner, 'USAGE') -- skips tables an extension owns
  LOOP
    EXECUTE format('REVOKE ALL ON %s FROM anon', t);
  END LOOP;
END $$;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon;

-- Even an organizer cannot point a membership at another person or group.
REVOKE INSERT, UPDATE ON public.group_members FROM authenticated;
GRANT UPDATE (status, role) ON public.group_members TO authenticated;

-- Postgres lets everyone run a new function, and Supabase also grants anon and
-- authenticated. Start from none. Extension functions (citext) are left alone.
DO $$
DECLARE f REGPROCEDURE;
BEGIN
  FOR f IN
    SELECT p.oid::regprocedure FROM pg_proc p
    WHERE p.pronamespace = 'public'::regnamespace
      AND pg_has_role(p.proowner, 'USAGE')
      AND NOT EXISTS (
        SELECT 1 FROM pg_depend d
        WHERE d.classid = 'pg_proc'::regclass AND d.objid = p.oid AND d.deptype = 'e'
      )
  LOOP
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon, authenticated', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', f);
  END LOOP;
END $$;

-- Used by policies, which run with the caller's privileges.
GRANT EXECUTE ON FUNCTION
  public.is_org_owner(UUID),
  public.is_group_organizer(UUID),
  public.is_group_member(UUID),
  public.owns_member(UUID),
  public.is_my_child(UUID),
  public.organizes_child(UUID),
  public.organizes_profile(UUID),
  public.has_group_membership(UUID),
  public.shares_group_with(UUID)
TO authenticated;

-- Called by the app. encrypt_medical_notes() and decrypt_medical_notes() are
-- left out on purpose: they run only inside the get/set wrappers.
GRANT EXECUTE ON FUNCTION
  public.get_group_directory(UUID),
  public.join_group_by_invite(TEXT, UUID),
  public.lookup_invite_metadata(TEXT),
  public.create_invite_code(UUID, public.invite_type, TIMESTAMPTZ, INT),
  public.revoke_invite_code(TEXT),
  public.get_child_medical_notes(UUID),
  public.set_child_medical_notes(UUID, TEXT),
  public.is_pro(),
  public.is_pro(UUID)
TO authenticated;

-- Databases that ran the original baseline: pgcrypto lives in `extensions`.
ALTER FUNCTION public.encrypt_medical_notes(TEXT) SET search_path = public, extensions, pg_temp;
ALTER FUNCTION public.decrypt_medical_notes(BYTEA, UUID) SET search_path = public, extensions, pg_temp;

-- -----------------------------------------------------------------------------
-- 4. Storage
-- -----------------------------------------------------------------------------

-- No earlier migration creates the buckets. The two private ones are forced
-- private, because a public bucket ignores every policy when a file is read.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
SELECT b.id, b.id, b.is_public, 10485760, ARRAY[
  'image/jpeg', 'image/jpg', 'image/png', 'image/heic', 'image/heif', 'image/webp',
  'application/pdf'
]
FROM (VALUES
  ('avatars', TRUE), ('logos', TRUE), ('documents', FALSE), ('contracts', FALSE)
) AS b (id, is_public)
ON CONFLICT (id) DO NOTHING;

UPDATE storage.buckets SET public = FALSE
WHERE id IN ('documents', 'contracts') AND public IS DISTINCT FROM FALSE;

-- Public buckets serve files by URL without a policy. These policies only let
-- anyone list every file, and paths contain user ids.
DROP POLICY IF EXISTS "avatars_public_read" ON storage.objects;
DROP POLICY IF EXISTS "avatars_owner_read" ON storage.objects;
CREATE POLICY "avatars_owner_read"
  ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text);

DROP POLICY IF EXISTS "logos_public_read" ON storage.objects;
DROP POLICY IF EXISTS "logos_owner_read" ON storage.objects;
CREATE POLICY "logos_owner_read"
  ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'logos' AND (storage.foldername(name))[1] = auth.uid()::text);

-- Organizers could upload group documents but not read them back.
DROP POLICY IF EXISTS "documents_organizer_read" ON storage.objects;
CREATE POLICY "documents_organizer_read"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'documents'
    AND (storage.foldername(name))[1] = 'group-docs'
    AND (storage.foldername(name))[2] ~ '^[0-9a-fA-F-]{36}$'
    AND public.is_group_organizer(((storage.foldername(name))[2])::uuid)
  );

COMMIT;
