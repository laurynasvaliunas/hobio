-- =============================================================================
-- Storage object RLS policies
-- =============================================================================
-- No storage.objects policies were tracked in version control, which is both a
-- config-drift risk and (if the buckets were ever created public-write) an
-- account-takeover vector. These policies pin write access to the owning user
-- or group, derived from the path conventions used by the upload code:
--
--   avatars   : "{uid}/{ts}.jpg"              (public bucket; src/hooks/useAvatarUpload.ts)
--   logos     : "{uid}/{file}"                (public bucket; org logo — uid-keyed per delete-user)
--   documents : "group-docs/{groupId}/{file}" (private; src/hooks/useDocuments.ts)
--   contracts : server-managed, signed-URL reads only (no client writes)
--
-- All policies are idempotent (DROP IF EXISTS → CREATE) so re-running the
-- migration is safe and it overrides any dashboard-configured drift.
-- =============================================================================

-- Supabase enables RLS on storage.objects and owns the table, so an ALTER here
-- fails with "must be owner of table objects". Check instead of altering.
DO $$
BEGIN
  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'storage.objects'::regclass) THEN
    RAISE EXCEPTION 'Row level security is off on storage.objects';
  END IF;
END $$;

-- ─────────────────────────────────────────────────────────────────────────────
-- avatars  (public read; owner-only write under their own {uid}/ folder)
-- ─────────────────────────────────────────────────────────────────────────────
DROP POLICY IF EXISTS "avatars_public_read"   ON storage.objects;
DROP POLICY IF EXISTS "avatars_owner_insert"  ON storage.objects;
DROP POLICY IF EXISTS "avatars_owner_update"  ON storage.objects;
DROP POLICY IF EXISTS "avatars_owner_delete"  ON storage.objects;

CREATE POLICY "avatars_public_read"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'avatars');

CREATE POLICY "avatars_owner_insert"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY "avatars_owner_update"
  ON storage.objects FOR UPDATE TO authenticated
  USING (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = auth.uid()::text
  )
  WITH CHECK (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY "avatars_owner_delete"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

-- ─────────────────────────────────────────────────────────────────────────────
-- logos  (public read; owner-only write under their own {uid}/ folder)
-- ─────────────────────────────────────────────────────────────────────────────
DROP POLICY IF EXISTS "logos_public_read"  ON storage.objects;
DROP POLICY IF EXISTS "logos_owner_insert" ON storage.objects;
DROP POLICY IF EXISTS "logos_owner_update" ON storage.objects;
DROP POLICY IF EXISTS "logos_owner_delete" ON storage.objects;

CREATE POLICY "logos_public_read"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'logos');

CREATE POLICY "logos_owner_insert"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'logos'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY "logos_owner_update"
  ON storage.objects FOR UPDATE TO authenticated
  USING (
    bucket_id = 'logos'
    AND (storage.foldername(name))[1] = auth.uid()::text
  )
  WITH CHECK (
    bucket_id = 'logos'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY "logos_owner_delete"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'logos'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

-- ─────────────────────────────────────────────────────────────────────────────
-- documents  (private; path "group-docs/{groupId}/...")
--   read  : any member of the group
--   write : organizers of the group only
-- The regex guard ensures the 2nd path segment is a UUID before the ::uuid cast
-- so a malformed path can't raise a cast error inside the policy.
-- ─────────────────────────────────────────────────────────────────────────────
DROP POLICY IF EXISTS "documents_member_read"      ON storage.objects;
DROP POLICY IF EXISTS "documents_organizer_insert" ON storage.objects;
DROP POLICY IF EXISTS "documents_organizer_update" ON storage.objects;
DROP POLICY IF EXISTS "documents_organizer_delete" ON storage.objects;

CREATE POLICY "documents_member_read"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'documents'
    AND (storage.foldername(name))[1] = 'group-docs'
    AND (storage.foldername(name))[2] ~ '^[0-9a-fA-F-]{36}$'
    AND public.is_group_member(((storage.foldername(name))[2])::uuid)
  );

CREATE POLICY "documents_organizer_insert"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'documents'
    AND (storage.foldername(name))[1] = 'group-docs'
    AND (storage.foldername(name))[2] ~ '^[0-9a-fA-F-]{36}$'
    AND public.is_group_organizer(((storage.foldername(name))[2])::uuid)
  );

CREATE POLICY "documents_organizer_update"
  ON storage.objects FOR UPDATE TO authenticated
  USING (
    bucket_id = 'documents'
    AND (storage.foldername(name))[1] = 'group-docs'
    AND (storage.foldername(name))[2] ~ '^[0-9a-fA-F-]{36}$'
    AND public.is_group_organizer(((storage.foldername(name))[2])::uuid)
  )
  WITH CHECK (
    bucket_id = 'documents'
    AND (storage.foldername(name))[1] = 'group-docs'
    AND (storage.foldername(name))[2] ~ '^[0-9a-fA-F-]{36}$'
    AND public.is_group_organizer(((storage.foldername(name))[2])::uuid)
  );

CREATE POLICY "documents_organizer_delete"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'documents'
    AND (storage.foldername(name))[1] = 'group-docs'
    AND (storage.foldername(name))[2] ~ '^[0-9a-fA-F-]{36}$'
    AND public.is_group_organizer(((storage.foldername(name))[2])::uuid)
  );

-- ─────────────────────────────────────────────────────────────────────────────
-- contracts  (private; server-managed). No client-facing policies → only the
-- service role can read/write. App reads go through signed URLs (which the
-- server generates with the service role, bypassing RLS). This is intentional:
-- contracts are sensitive legal documents and must never be directly listable
-- by authenticated clients.
-- ─────────────────────────────────────────────────────────────────────────────
DROP POLICY IF EXISTS "contracts_no_client_access" ON storage.objects;
-- (No CREATE — absence of any permissive policy denies all authenticated access.)

-- NOTE (follow-up, not fixed here): supabase/functions/delete-user cleans
-- storage under "{bucket}/{user.id}/" for documents/contracts, but documents
-- actually live under "group-docs/{groupId}/". That cleanup is a no-op for
-- documents and should be revisited so a deleted user's group docs are handled
-- by group-ownership rules instead.
