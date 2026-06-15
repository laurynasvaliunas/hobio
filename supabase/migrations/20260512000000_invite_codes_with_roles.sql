-- =============================================================================
-- Migration: invite_codes table with target role support
-- =============================================================================
-- Replaces the single-column `groups.invite_code` with a proper `invite_codes`
-- table that supports:
--   * Multiple codes per group (organizers can have separate "participant" vs
--     "parent_with_child" vs "assistant" codes).
--   * Optional expiry (`expires_at`).
--   * Optional usage caps (`max_uses` + `times_used`).
--   * Revocation (`revoked_at`).
--   * Target role — the role the joining user will be assigned to in
--     `group_members.role`, plus a "type" hint that the onboarding flow uses
--     to decide whether to send the user through family-setup.
--
-- The existing single `groups.invite_code` column is preserved (for backward
-- compatibility with already-issued QR codes) and migrated into the new table
-- with target_role='member' / invite_type='participant'.
-- =============================================================================

-- pgcrypto provides gen_random_bytes() for cryptographically-secure invite
-- code generation (SQL random() is predictable and must not be used for codes
-- that grant group access).
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Target-role enums. `invite_type` is the user-facing intent that the
-- onboarding flow uses; `group_role` is what gets stored in
-- group_members.role for the join.
CREATE TYPE public.invite_type AS ENUM ('participant', 'parent_with_child', 'assistant');
CREATE TYPE public.group_member_role AS ENUM ('member', 'assistant');

CREATE TABLE IF NOT EXISTS public.invite_codes (
  code         TEXT PRIMARY KEY,
  group_id     UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  invite_type  public.invite_type NOT NULL DEFAULT 'participant',
  group_role   public.group_member_role NOT NULL DEFAULT 'member',
  expires_at   TIMESTAMPTZ,
  max_uses     INT,
  times_used   INT NOT NULL DEFAULT 0,
  created_by   UUID NOT NULL REFERENCES public.profiles(id),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  revoked_at   TIMESTAMPTZ,
  -- "default" code per group is the one shared via the legacy QR. Only one
  -- can be marked default at a time per group.
  is_default   BOOLEAN NOT NULL DEFAULT FALSE,
  CONSTRAINT invite_codes_code_format CHECK (code ~ '^[A-Z2-9]{6}$')
);

CREATE INDEX IF NOT EXISTS idx_invite_codes_group
  ON public.invite_codes (group_id)
  WHERE revoked_at IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_invite_codes_default_per_group
  ON public.invite_codes (group_id)
  WHERE is_default = TRUE AND revoked_at IS NULL;

-- Backfill: migrate existing groups.invite_code → invite_codes table.
-- All existing codes become 'participant' / 'member' / default.
INSERT INTO public.invite_codes (code, group_id, invite_type, group_role, created_by, is_default)
SELECT
  g.invite_code,
  g.id,
  'participant'::public.invite_type,
  'member'::public.group_member_role,
  -- Group ownership is modelled as organizations.owner_id (joined via
  -- groups.organization_id). There is no organization_members table or
  -- groups.created_by column in this schema.
  (SELECT o.owner_id FROM public.organizations o WHERE o.id = g.organization_id),
  TRUE
FROM public.groups g
WHERE g.invite_code IS NOT NULL
  AND g.invite_code ~ '^[A-Z2-9]{6}$'
  AND g.organization_id IS NOT NULL
ON CONFLICT (code) DO NOTHING;

-- =============================================================================
-- RLS
-- =============================================================================
ALTER TABLE public.invite_codes ENABLE ROW LEVEL SECURITY;

-- Organizers see codes for groups they own.
CREATE POLICY invite_codes_select_organizer
  ON public.invite_codes FOR SELECT
  TO authenticated
  USING (public.is_group_organizer(group_id));

-- Organizers create/revoke codes on their groups (we don't allow direct
-- INSERT/UPDATE — use the RPCs below for atomicity).
CREATE POLICY invite_codes_no_direct_write
  ON public.invite_codes FOR ALL
  TO authenticated
  USING (FALSE)
  WITH CHECK (FALSE);

-- =============================================================================
-- RPC: lookup_invite_metadata(code) — used by the join screen to fetch what
-- the user is joining BEFORE they confirm (group name, role they'll get, etc.)
-- Safe to call unauthenticated so the sign-up flow can preview the invite.
-- =============================================================================
CREATE OR REPLACE FUNCTION public.lookup_invite_metadata(p_code TEXT)
RETURNS TABLE(
  group_id       UUID,
  group_name     TEXT,
  invite_type    public.invite_type,
  group_role     public.group_member_role,
  is_expired     BOOLEAN,
  is_full        BOOLEAN,
  is_revoked     BOOLEAN
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_ic   public.invite_codes;
  v_g    public.groups;
  v_count INT;
BEGIN
  IF p_code IS NULL OR length(p_code) <> 6 THEN
    RETURN;
  END IF;

  SELECT * INTO v_ic FROM public.invite_codes
    WHERE code = upper(p_code) LIMIT 1;

  IF v_ic.code IS NULL THEN
    RETURN;
  END IF;

  SELECT * INTO v_g FROM public.groups WHERE id = v_ic.group_id LIMIT 1;
  IF v_g.id IS NULL OR v_g.deleted_at IS NOT NULL OR v_g.is_active = FALSE THEN
    RETURN;
  END IF;

  SELECT COUNT(*) INTO v_count FROM public.group_members
    WHERE group_id = v_g.id AND status = 'active' AND deleted_at IS NULL;

  RETURN QUERY SELECT
    v_g.id,
    v_g.name,
    v_ic.invite_type,
    v_ic.group_role,
    (v_ic.expires_at IS NOT NULL AND v_ic.expires_at < NOW()),
    (v_g.max_participants IS NOT NULL AND v_count >= v_g.max_participants),
    (v_ic.revoked_at IS NOT NULL);
END;
$$;

-- SECURITY: authenticated-only. Granting to `anon` would let unauthenticated
-- clients brute-force the code space and enumerate every group + target role.
-- The join screen routes logged-out users to sign-up before previewing, so no
-- functionality is lost.
GRANT EXECUTE ON FUNCTION public.lookup_invite_metadata(TEXT) TO authenticated;

-- =============================================================================
-- RPC: create_invite_code(group_id, invite_type, expires_at, max_uses)
-- Generates a 6-char code and inserts into invite_codes. Caller must be
-- a group organizer. The code character set matches generateInviteCode in
-- src/constants/categories.ts (A-Z minus I,L,O; 2-9).
-- =============================================================================
CREATE OR REPLACE FUNCTION public.create_invite_code(
  p_group_id    UUID,
  p_invite_type public.invite_type DEFAULT 'participant',
  p_expires_at  TIMESTAMPTZ DEFAULT NULL,
  p_max_uses    INT DEFAULT NULL
)
RETURNS public.invite_codes
LANGUAGE plpgsql
SECURITY DEFINER
-- `extensions` is on the search_path so pgcrypto's gen_random_bytes() resolves
-- (Supabase installs pgcrypto into the `extensions` schema, not `public`).
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_caller     UUID := auth.uid();
  v_chars      TEXT := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';  -- 31 chars
  v_nchars     INT  := 31;
  v_code       TEXT;
  v_attempt    INT := 0;
  v_group_role public.group_member_role;
  v_max_uses   INT := p_max_uses;
  v_bytes      BYTEA;
  v_new        public.invite_codes;
BEGIN
  IF v_caller IS NULL THEN
    RAISE EXCEPTION 'Not authenticated' USING ERRCODE = '28000';
  END IF;
  IF NOT public.is_group_organizer(p_group_id) THEN
    RAISE EXCEPTION 'Only organizers can create invite codes' USING ERRCODE = '42501';
  END IF;
  IF p_max_uses IS NOT NULL AND p_max_uses <= 0 THEN
    RAISE EXCEPTION 'max_uses must be positive' USING ERRCODE = '22023';
  END IF;

  -- Map invite_type → group_role. assistants get an elevated group role;
  -- everyone else is a plain 'member'.
  v_group_role := CASE p_invite_type
    WHEN 'assistant' THEN 'assistant'::public.group_member_role
    ELSE 'member'::public.group_member_role
  END;

  -- SECURITY (C5 defence-in-depth): assistant codes grant elevated group
  -- permissions, so default them to single-use when the caller doesn't set an
  -- explicit cap. This shrinks the blast radius if such a code leaks. The join
  -- RPC additionally forces assistant joins into 'pending' (organizer approval).
  IF p_invite_type = 'assistant' AND v_max_uses IS NULL THEN
    v_max_uses := 1;
  END IF;

  -- Generate a cryptographically-secure unique code. 31^6 ≈ 887M combinations.
  -- We sample bytes from pgcrypto.gen_random_bytes and reject values in the
  -- modulo-bias tail so each character is uniformly distributed.
  LOOP
    v_code := '';
    WHILE length(v_code) < 6 LOOP
      v_bytes := gen_random_bytes(1);
      -- 248 = floor(256/31)*31; reject the biased tail [248,255].
      IF get_byte(v_bytes, 0) < 248 THEN
        v_code := v_code || substr(v_chars, (get_byte(v_bytes, 0) % v_nchars) + 1, 1);
      END IF;
    END LOOP;

    BEGIN
      INSERT INTO public.invite_codes
        (code, group_id, invite_type, group_role, expires_at, max_uses, created_by, is_default)
      VALUES
        (v_code, p_group_id, p_invite_type, v_group_role, p_expires_at, v_max_uses, v_caller, FALSE)
      RETURNING * INTO v_new;
      RETURN v_new;
    EXCEPTION WHEN unique_violation THEN
      v_attempt := v_attempt + 1;
      IF v_attempt >= 10 THEN
        RAISE EXCEPTION 'Could not generate unique code after % attempts', v_attempt;
      END IF;
    END;
  END LOOP;
END;
$$;

GRANT EXECUTE ON FUNCTION public.create_invite_code(UUID, public.invite_type, TIMESTAMPTZ, INT) TO authenticated;

-- =============================================================================
-- RPC: revoke_invite_code(code) — soft-revoke a code.
-- =============================================================================
CREATE OR REPLACE FUNCTION public.revoke_invite_code(p_code TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_caller UUID := auth.uid();
  v_ic     public.invite_codes;
BEGIN
  IF v_caller IS NULL THEN
    RAISE EXCEPTION 'Not authenticated' USING ERRCODE = '28000';
  END IF;
  SELECT * INTO v_ic FROM public.invite_codes WHERE code = upper(p_code);
  IF v_ic.code IS NULL THEN
    RAISE EXCEPTION 'Invite code not found' USING ERRCODE = '02000';
  END IF;
  IF NOT public.is_group_organizer(v_ic.group_id) THEN
    RAISE EXCEPTION 'Only organizers can revoke invite codes' USING ERRCODE = '42501';
  END IF;
  UPDATE public.invite_codes SET revoked_at = NOW() WHERE code = v_ic.code;
END;
$$;

GRANT EXECUTE ON FUNCTION public.revoke_invite_code(TEXT) TO authenticated;

-- =============================================================================
-- Replace join_group_by_invite to use the new invite_codes table.
-- Backward-compatible signature: same params, same return type. Behaviour is
-- preserved for legacy `groups.invite_code` rows that were backfilled above.
-- =============================================================================
CREATE OR REPLACE FUNCTION public.join_group_by_invite(
  p_code     TEXT,
  p_child_id UUID DEFAULT NULL
)
RETURNS public.group_members
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_caller   UUID := auth.uid();
  v_ic       public.invite_codes;
  v_group    public.groups;
  v_existing public.group_members;
  v_new      public.group_members;
  v_count    INT;
BEGIN
  IF v_caller IS NULL THEN
    RAISE EXCEPTION 'Not authenticated' USING ERRCODE = '28000';
  END IF;
  IF p_code IS NULL OR length(p_code) <> 6 THEN
    RAISE EXCEPTION 'Invite code must be 6 characters' USING ERRCODE = '22023';
  END IF;

  -- Lock the invite_codes row to prevent two concurrent joins from both
  -- bypassing max_uses.
  SELECT * INTO v_ic FROM public.invite_codes
    WHERE code = upper(p_code) FOR UPDATE;

  IF v_ic.code IS NULL THEN
    RAISE EXCEPTION 'Invite code not found' USING ERRCODE = '02000';
  END IF;
  IF v_ic.revoked_at IS NOT NULL THEN
    RAISE EXCEPTION 'Invite code revoked' USING ERRCODE = '02000';
  END IF;
  IF v_ic.expires_at IS NOT NULL AND v_ic.expires_at < NOW() THEN
    RAISE EXCEPTION 'Invite code expired' USING ERRCODE = '02000';
  END IF;
  IF v_ic.max_uses IS NOT NULL AND v_ic.times_used >= v_ic.max_uses THEN
    RAISE EXCEPTION 'Invite code usage limit reached' USING ERRCODE = '02000';
  END IF;

  SELECT * INTO v_group FROM public.groups
    WHERE id = v_ic.group_id AND is_active = TRUE AND deleted_at IS NULL;
  IF v_group.id IS NULL THEN
    RAISE EXCEPTION 'Invite code not found' USING ERRCODE = '02000';
  END IF;

  -- Parent-with-child invites require p_child_id and a parent-owned child.
  IF v_ic.invite_type = 'parent_with_child' AND p_child_id IS NULL THEN
    RAISE EXCEPTION 'This invite requires selecting a child' USING ERRCODE = '23514';
  END IF;

  IF p_child_id IS NOT NULL THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.children WHERE id = p_child_id AND parent_id = v_caller
    ) THEN
      RAISE EXCEPTION 'Caller is not the parent of this child' USING ERRCODE = '42501';
    END IF;
    SELECT * INTO v_existing FROM public.group_members
      WHERE group_id = v_group.id AND child_id = p_child_id AND deleted_at IS NULL
      LIMIT 1;
  ELSE
    SELECT * INTO v_existing FROM public.group_members
      WHERE group_id = v_group.id AND profile_id = v_caller AND deleted_at IS NULL
      LIMIT 1;
  END IF;

  -- Idempotent: returning the existing membership is correct (same as
  -- previous baseline behaviour).
  IF v_existing.id IS NOT NULL THEN
    RETURN v_existing;
  END IF;

  IF v_group.max_participants IS NOT NULL THEN
    SELECT COUNT(*) INTO v_count FROM public.group_members
      WHERE group_id = v_group.id AND status = 'active' AND deleted_at IS NULL;
    IF v_count >= v_group.max_participants THEN
      RAISE EXCEPTION 'Group is full' USING ERRCODE = '23514';
    END IF;
  END IF;

  -- SECURITY (C5): assistant codes grant elevated group permissions. Even
  -- though codes are now cryptographically random and assistant codes default
  -- to single-use, we additionally require organizer approval for assistant
  -- joins — the membership is created as 'pending' and only becomes active
  -- when an organizer approves it. Member / parent joins remain immediate.
  INSERT INTO public.group_members (group_id, profile_id, child_id, added_by, role, status)
  VALUES (
    v_group.id,
    CASE WHEN p_child_id IS NULL THEN v_caller END,
    p_child_id,
    v_caller,
    v_ic.group_role::TEXT,
    CASE WHEN v_ic.invite_type = 'assistant' THEN 'pending' ELSE 'active' END
  )
  RETURNING * INTO v_new;

  UPDATE public.invite_codes
    SET times_used = times_used + 1
    WHERE code = v_ic.code;

  RETURN v_new;
END;
$$;

GRANT EXECUTE ON FUNCTION public.join_group_by_invite(TEXT, UUID) TO authenticated;
