-- A parent signs up, adds a child with notes and joins a brand-new group by its
-- code. Run with `supabase test db`.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path = public, extensions;
SELECT no_plan();

CREATE FUNCTION pg_temp.act_as(n TEXT) RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('role', 'postgres', true);
  PERFORM set_config('request.jwt.claim.sub', md5(n)::uuid::text, true);
  PERFORM set_config('request.jwt.claims',
    json_build_object('sub', md5(n)::uuid, 'role', 'authenticated')::text, true);
  PERFORM set_config('role', 'authenticated', true);
END $$;

INSERT INTO auth.users (id, email, raw_user_meta_data)
  SELECT md5(n)::uuid, n || '@test.local', jsonb_build_object('full_name', n)
  FROM unnest(ARRAY['organizer', 'parent', 'stranger']) n;

-- New group, no code sent by the app
SELECT pg_temp.act_as('organizer');
INSERT INTO organizations (id, owner_id, name, sport_category)
  VALUES (md5('org')::uuid, auth.uid(), 'org', 'x');
INSERT INTO groups (id, organization_id, name) VALUES (md5('g')::uuid, md5('org')::uuid, 'g');
SELECT matches((SELECT invite_code FROM groups), '^[A-Z2-9]{6}$', 'a new group gets a code');
SELECT set_config('test.code', (SELECT invite_code FROM groups), true);
SELECT is((SELECT code FROM invite_codes WHERE is_default), current_setting('test.code'),
  'the code is registered for joining');
SELECT lives_ok($$ INSERT INTO groups (organization_id, name, invite_code)
  VALUES (md5('org')::uuid, 'older app', 'ABC234') $$, 'an app version that sends its own code still works');
SELECT set_config('test.child_code',
  (create_invite_code(md5('g')::uuid, 'parent_with_child')).code, true);

-- Parent
SELECT pg_temp.act_as('parent');
SELECT results_eq(
  $$ SELECT full_name FROM add_children('[
       {"full_name": " Emma ", "date_of_birth": "2018-01-01", "medical_notes": "Nut allergy"},
       {"full_name": "Lukas", "date_of_birth": "2020-01-01", "medical_notes": null}]') $$,
  $$ VALUES ('Emma'), ('Lukas') $$, 'parent adds two children');
SELECT results_eq(
  $$ SELECT c.full_name, n.medical_notes FROM get_my_children_notes() n JOIN children c ON c.id = n.child_id $$,
  $$ VALUES ('Emma', 'Nut allergy') $$, 'notes belong to the right child');
SELECT ok((SELECT position('Nut allergy'::bytea IN medical_notes_cipher) = 0 FROM children WHERE full_name = 'Emma'),
  'notes are stored encrypted');
SELECT throws_ok($$ SELECT add_children('[
    {"full_name": "Ok", "date_of_birth": "2018-01-01"},
    {"full_name": "Bad", "date_of_birth": "2018-13-01"}]') $$, '22008', NULL, 'one invalid child rejects the call');
SELECT is((SELECT count(*) FROM children), 2::bigint, 'and saves none of it');
SELECT throws_ok($$ SELECT add_children('[{"full_name": " ", "date_of_birth": "2018-01-01"}]') $$,
  '22023', NULL, 'a name is required');
SELECT throws_ok($$ SELECT medical_notes_key() $$, '42501', NULL, 'the key cannot be read');

SELECT set_config('test.emma', (SELECT id::text FROM children WHERE full_name = 'Emma'), true);
SELECT is((SELECT group_name FROM lookup_invite_metadata(current_setting('test.code'))), 'g', 'the code previews the group');
SELECT throws_ok($$ SELECT join_group_by_invite(current_setting('test.child_code')) $$, '23514', NULL,
  'a parent-with-child code needs a child');
SELECT is((join_group_by_invite(current_setting('test.code'), current_setting('test.emma')::uuid)).status,
  'active', 'the child joins with the group code');
SELECT is((SELECT name FROM groups), 'g', 'the parent sees the group');

-- Stranger
SELECT pg_temp.act_as('stranger');
SELECT is((SELECT count(*) FROM get_my_children_notes()), 0::bigint, 'strangers get no notes');
SELECT throws_ok($$ SELECT get_child_medical_notes(current_setting('test.emma')::uuid) $$, '42501', NULL,
  'strangers cannot read the notes of a known child');

SET ROLE postgres;
SELECT * FROM finish();
ROLLBACK;
