-- =============================================================================
-- Repair child medical notes and invite codes for new groups
-- =============================================================================
-- 1. Medical notes. The baseline functions could not run on Supabase: pgcrypto
--    lives in the `extensions` schema, which was not on their search_path. Their
--    fallback key was derived from the cluster's system identifier, which changes
--    on a restore or major upgrade and would leave every note unreadable. The key
--    now lives in Supabase Vault, and saving fails if no key is available.
-- 2. Children are added through add_children(), so a child and its notes are
--    saved together or not at all.
-- 3. join_group_by_invite reads invite_codes, but new groups only had a code on
--    groups.invite_code. A trigger now registers that code for every new group.
-- 4. lookup_invite_metadata always failed with "column reference group_id is
--    ambiguous", so the join screen never showed which group a code belongs to.
--
-- No row level security policy is changed here.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Encryption key
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  v_exists BOOLEAN;
BEGIN
  IF to_regnamespace('vault') IS NULL
     AND EXISTS (SELECT 1 FROM pg_available_extensions WHERE name = 'supabase_vault') THEN
    CREATE EXTENSION supabase_vault;
  END IF;

  IF to_regnamespace('vault') IS NULL THEN
    RAISE WARNING 'Supabase Vault is not available: medical notes cannot be saved until app.settings.medical_notes_key is set';
    RETURN;
  END IF;

  EXECUTE 'SELECT EXISTS (SELECT 1 FROM vault.secrets WHERE name = $1)'
    INTO v_exists USING 'medical_notes_master_key';
  IF NOT v_exists THEN
    EXECUTE 'SELECT vault.create_secret($1, $2, $3)'
      USING encode(extensions.gen_random_bytes(32), 'hex'),
            'medical_notes_master_key',
            'Encrypts children.medical_notes_cipher. Losing it makes the notes unreadable.';
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.medical_notes_key()
RETURNS TEXT
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_key TEXT := NULLIF(current_setting('app.settings.medical_notes_key', true), '');
BEGIN
  IF v_key IS NULL AND to_regnamespace('vault') IS NOT NULL THEN
    EXECUTE 'SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = $1'
      INTO v_key USING 'medical_notes_master_key';
  END IF;
  IF v_key IS NULL THEN
    RAISE EXCEPTION 'Medical notes encryption key is not configured' USING ERRCODE = '55000';
  END IF;
  RETURN encode(decode(v_key, 'hex'), 'hex');
END;
$$;

CREATE OR REPLACE FUNCTION public.encrypt_medical_notes(plaintext TEXT)
RETURNS BYTEA
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
BEGIN
  IF plaintext IS NULL OR length(plaintext) = 0 THEN
    RETURN NULL;
  END IF;
  RETURN pgp_sym_encrypt(plaintext, public.medical_notes_key(), 'cipher-algo=aes256');
END;
$$;

-- Who may read a child's medical notes: the parent, and the organizer of a group
-- the child is an active member of. Access ends when the child leaves or the
-- membership is no longer active. Assistants and other members have none.
CREATE OR REPLACE FUNCTION public.can_read_medical_notes(c_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.children WHERE id = c_id AND parent_id = auth.uid()
  ) OR EXISTS (
    SELECT 1 FROM public.group_members gm
     WHERE gm.child_id = c_id
       AND gm.status = 'active'
       AND gm.deleted_at IS NULL
       AND public.is_group_organizer(gm.group_id)
  );
$$;

CREATE OR REPLACE FUNCTION public.decrypt_medical_notes(ciphertext BYTEA, c_id UUID)
RETURNS TEXT
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
BEGIN
  IF ciphertext IS NULL THEN
    RETURN NULL;
  END IF;
  IF NOT public.can_read_medical_notes(c_id) THEN
    RAISE EXCEPTION 'Not authorized to decrypt medical notes' USING ERRCODE = '42501';
  END IF;
  RETURN pgp_sym_decrypt(ciphertext, public.medical_notes_key());
END;
$$;

-- Re-encrypt any note that was saved with the old system-identifier key. A note
-- that neither key can read stops the migration, and nothing is changed.
DO $$
DECLARE
  v_old_key TEXT;
  v_child   RECORD;
  v_note    TEXT;
BEGIN
  IF NULLIF(current_setting('app.settings.medical_notes_key', true), '') IS NOT NULL THEN
    RETURN;
  END IF;
  FOR v_child IN
    SELECT id, medical_notes_cipher FROM public.children WHERE medical_notes_cipher IS NOT NULL
  LOOP
    SELECT encode(extensions.digest('hobio_default_' || system_identifier::text, 'sha256'), 'hex')
      INTO v_old_key FROM pg_control_system();
    BEGIN
      v_note := extensions.pgp_sym_decrypt(v_child.medical_notes_cipher, v_old_key);
    EXCEPTION WHEN external_routine_invocation_exception THEN
      -- Already on the new key when this migration is re-run.
      PERFORM extensions.pgp_sym_decrypt(v_child.medical_notes_cipher, public.medical_notes_key());
      CONTINUE;
    END;
    UPDATE public.children
       SET medical_notes_cipher = public.encrypt_medical_notes(v_note)
     WHERE id = v_child.id;
  END LOOP;
END $$;

-- -----------------------------------------------------------------------------
-- Client-facing functions for children
-- -----------------------------------------------------------------------------

-- p_children: [{"full_name": "...", "date_of_birth": "YYYY-MM-DD", "medical_notes": "..." | null}, ...]
CREATE OR REPLACE FUNCTION public.add_children(p_children JSONB)
RETURNS TABLE(
  id            UUID,
  parent_id     UUID,
  full_name     TEXT,
  date_of_birth DATE,
  avatar_url    TEXT,
  created_at    TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
#variable_conflict use_column
DECLARE
  v_caller UUID := auth.uid();
BEGIN
  IF v_caller IS NULL THEN
    RAISE EXCEPTION 'Not authenticated' USING ERRCODE = '28000';
  END IF;
  IF p_children IS NULL OR jsonb_typeof(p_children) <> 'array'
     OR jsonb_array_length(p_children) NOT BETWEEN 1 AND 20 THEN
    RAISE EXCEPTION 'Provide between 1 and 20 children' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(p_children) e
    WHERE COALESCE(btrim(e->>'full_name'), '') = ''
       OR COALESCE(e->>'date_of_birth', '') = ''
       OR length(e->>'medical_notes') > 2000
  ) THEN
    RAISE EXCEPTION 'Each child needs a name and date of birth, and notes of at most 2000 characters'
      USING ERRCODE = '22023';
  END IF;

  RETURN QUERY
  INSERT INTO public.children AS c (parent_id, full_name, date_of_birth, medical_notes_cipher)
  SELECT v_caller,
         btrim(e.value->>'full_name'),
         (e.value->>'date_of_birth')::date,
         public.encrypt_medical_notes(NULLIF(btrim(e.value->>'medical_notes'), ''))
  FROM jsonb_array_elements(p_children) WITH ORDINALITY AS e(value, position)
  ORDER BY e.position
  RETURNING c.id, c.parent_id, c.full_name, c.date_of_birth, c.avatar_url, c.created_at;
END;
$$;

-- The caller's own children's notes, for the family screen and data export.
CREATE OR REPLACE FUNCTION public.get_my_children_notes()
RETURNS TABLE(child_id UUID, medical_notes TEXT)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT c.id, public.decrypt_medical_notes(c.medical_notes_cipher, c.id)
    FROM public.children c
   WHERE c.parent_id = auth.uid() AND c.medical_notes_cipher IS NOT NULL;
$$;

-- -----------------------------------------------------------------------------
-- Every group gets a joinable default code
-- -----------------------------------------------------------------------------

-- A random code that no group uses yet. Same alphabet as create_invite_code.
CREATE OR REPLACE FUNCTION public.generate_group_invite_code()
RETURNS TEXT
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_chars CONSTANT TEXT := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';  -- 31 chars
  v_code  TEXT;
  v_byte  INT;
BEGIN
  LOOP
    v_code := '';
    WHILE length(v_code) < 6 LOOP
      v_byte := get_byte(gen_random_bytes(1), 0);
      -- 248 = 8*31; reject the biased tail.
      IF v_byte < 248 THEN
        v_code := v_code || substr(v_chars, (v_byte % 31) + 1, 1);
      END IF;
    END LOOP;
    EXIT WHEN NOT EXISTS (SELECT 1 FROM public.invite_codes WHERE code = v_code)
          AND NOT EXISTS (SELECT 1 FROM public.groups WHERE invite_code = v_code);
  END LOOP;
  RETURN v_code;
END;
$$;

CREATE OR REPLACE FUNCTION public.tg_group_assign_invite_code()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.invite_code IS NULL THEN
    NEW.invite_code := public.generate_group_invite_code();
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.tg_group_register_invite_code()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  INSERT INTO public.invite_codes (code, group_id, created_by, is_default)
  SELECT NEW.invite_code, NEW.id, o.owner_id, TRUE
    FROM public.organizations o
   WHERE o.id = NEW.organization_id;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS group_assign_invite_code ON public.groups;
CREATE TRIGGER group_assign_invite_code
  BEFORE INSERT ON public.groups
  FOR EACH ROW EXECUTE FUNCTION public.tg_group_assign_invite_code();

DROP TRIGGER IF EXISTS group_register_invite_code ON public.groups;
CREATE TRIGGER group_register_invite_code
  AFTER INSERT ON public.groups
  FOR EACH ROW EXECUTE FUNCTION public.tg_group_register_invite_code();

-- Repair existing groups. A missing or malformed code never worked with the join
-- screen, so it is replaced. Valid codes are kept, so printed QR codes stay good.
UPDATE public.groups
   SET invite_code = public.generate_group_invite_code()
 WHERE invite_code IS NULL OR invite_code !~ '^[A-Z2-9]{6}$';

INSERT INTO public.invite_codes (code, group_id, created_by, is_default)
SELECT g.invite_code, g.id, o.owner_id,
       NOT EXISTS (
         SELECT 1 FROM public.invite_codes d
          WHERE d.group_id = g.id AND d.is_default AND d.revoked_at IS NULL)
  FROM public.groups g
  JOIN public.organizations o ON o.id = g.organization_id
ON CONFLICT (code) DO NOTHING;

-- -----------------------------------------------------------------------------
-- Invite preview. Same function as before, with the ambiguous column resolved.
-- -----------------------------------------------------------------------------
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
-- group_id is both an output column and a table column; prefer the table.
#variable_conflict use_column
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

-- -----------------------------------------------------------------------------
-- Privileges. Supabase grants new functions to anon and authenticated by
-- default, so the internal ones are revoked by name.
-- -----------------------------------------------------------------------------
REVOKE ALL ON FUNCTION public.medical_notes_key()                 FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.can_read_medical_notes(UUID)        FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.encrypt_medical_notes(TEXT)         FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.decrypt_medical_notes(BYTEA, UUID)  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.generate_group_invite_code()        FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.tg_group_assign_invite_code()       FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.tg_group_register_invite_code()     FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.lookup_invite_metadata(TEXT)         FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.add_children(JSONB)                 FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_my_children_notes()             FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.add_children(JSONB)              TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_my_children_notes()          TO authenticated;
GRANT EXECUTE ON FUNCTION public.lookup_invite_metadata(TEXT)      TO authenticated;
