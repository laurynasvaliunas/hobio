-- Who can read and change what, for every role. Run with `supabase test db`.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path = public, extensions;
SELECT no_plan();

-- ---------------------------------------------------------------------------
-- Fixtures (inserted as postgres, which bypasses RLS)
--   organizer owns g1; rival owns gx; member and mate are adults in g1;
--   parent has kid in g1; other has otherkid in gx; waiting is a pending
--   assistant in g1; outsider has just signed up.
-- ---------------------------------------------------------------------------
CREATE TEMP TABLE who (name TEXT PRIMARY KEY, id UUID);
INSERT INTO who SELECT n, md5(n)::uuid FROM unnest(ARRAY[
  'organizer','rival','member','mate','parent','other','waiting','outsider']) n;
GRANT SELECT ON who TO PUBLIC;
CREATE FUNCTION pg_temp.uid(n TEXT) RETURNS UUID LANGUAGE sql STABLE AS 'SELECT md5(n)::uuid';

INSERT INTO auth.users (id, email, raw_user_meta_data)
  SELECT id, name || '@test.local', jsonb_build_object('full_name', name) FROM who;
UPDATE profiles SET phone = '+370', date_of_birth = '1990-01-01';

INSERT INTO children (id, parent_id, full_name, date_of_birth) VALUES
  (md5('kid')::uuid, pg_temp.uid('parent'), 'kid', '2015-01-01'),
  (md5('otherkid')::uuid, pg_temp.uid('other'), 'otherkid', '2016-01-01');
INSERT INTO organizations (id, owner_id, name, sport_category) VALUES
  (md5('org1')::uuid, pg_temp.uid('organizer'), 'org1', 'x'),
  (md5('orgx')::uuid, pg_temp.uid('rival'), 'orgx', 'x');
INSERT INTO locations (organization_id, name, address, city) VALUES
  (md5('org1')::uuid, 'hall', 'street', 'Vilnius'), (NULL, 'orphan', 'street', 'Vilnius');
INSERT INTO groups (id, organization_id, name, invite_code) VALUES
  (md5('g1')::uuid, md5('org1')::uuid, 'g1', 'AAAAAA'),
  (md5('gx')::uuid, md5('orgx')::uuid, 'gx', 'BBBBBB');
-- Creating a group registers its own code (AAAAAA, BBBBBB) here too.
INSERT INTO invite_codes (code, group_id, invite_type, group_role, created_by) VALUES
  ('CCCCCC', md5('g1')::uuid, 'assistant', 'assistant', pg_temp.uid('organizer')),
  ('DDDDDD', md5('g1')::uuid, 'parent_with_child', 'member', pg_temp.uid('organizer'));
INSERT INTO group_members (id, group_id, profile_id, child_id, added_by, role, status) VALUES
  (md5('m-member')::uuid, md5('g1')::uuid, pg_temp.uid('member'), NULL, pg_temp.uid('member'), 'member', 'active'),
  (md5('m-mate')::uuid, md5('g1')::uuid, pg_temp.uid('mate'), NULL, pg_temp.uid('mate'), 'member', 'active'),
  (md5('m-kid')::uuid, md5('g1')::uuid, NULL, md5('kid')::uuid, pg_temp.uid('parent'), 'member', 'active'),
  (md5('m-waiting')::uuid, md5('g1')::uuid, pg_temp.uid('waiting'), NULL, pg_temp.uid('waiting'), 'assistant', 'pending'),
  (md5('m-otherkid')::uuid, md5('gx')::uuid, NULL, md5('otherkid')::uuid, pg_temp.uid('other'), 'member', 'active');
INSERT INTO sessions (id, group_id, starts_at, ends_at)
  VALUES (md5('s1')::uuid, md5('g1')::uuid, now(), now() + interval '1 hour');
INSERT INTO recurring_schedule (group_id, day_of_week, start_time, end_time, valid_from)
  VALUES (md5('g1')::uuid, 1, '10:00', '11:00', '2026-01-01');
INSERT INTO attendance (session_id, member_id, status)
  SELECT md5('s1')::uuid, md5(m)::uuid, 'present' FROM unnest(ARRAY['m-member','m-mate','m-kid']) m;
INSERT INTO contracts (group_id, member_id, title, price, starts_at)
  SELECT md5('g1')::uuid, md5(m)::uuid, m, 10, '2026-01-01' FROM unnest(ARRAY['m-member','m-mate','m-kid']) m;
INSERT INTO invoices (group_id, member_id, amount, billing_period, period_start, period_end)
  SELECT md5('g1')::uuid, md5(m)::uuid, 10, 'monthly', '2026-01-01', '2026-01-31' FROM unnest(ARRAY['m-member','m-mate','m-kid']) m;
INSERT INTO announcements (id, group_id, author_id, title, body)
  VALUES (md5('a1')::uuid, md5('g1')::uuid, pg_temp.uid('organizer'), 't', 'b');
INSERT INTO announcement_reads VALUES (md5('a1')::uuid, pg_temp.uid('mate'));
INSERT INTO documents (id, group_id, uploaded_by, title, file_url, file_name)
  VALUES (md5('d1')::uuid, md5('g1')::uuid, pg_temp.uid('organizer'), 't', 'u', 'f');
INSERT INTO document_acknowledgements VALUES (md5('d1')::uuid, pg_temp.uid('mate'));
INSERT INTO app_notifications (recipient_id, type, title) VALUES (pg_temp.uid('mate'), 'general', 't');
INSERT INTO push_tokens (profile_id, token, platform) VALUES (pg_temp.uid('mate'), 't', 'ios');
INSERT INTO xp_log (profile_id, amount, reason) VALUES (pg_temp.uid('mate'), 1, 'r');
INSERT INTO achievements (id, slug, title, description, icon) VALUES (md5('ach')::uuid, 'test-ach', 't', 'd', 'i');
INSERT INTO user_achievements (profile_id, achievement_id) VALUES (pg_temp.uid('mate'), md5('ach')::uuid);
INSERT INTO subscriptions (profile_id, tier, platform, product_id, current_period_start, current_period_end)
  VALUES (pg_temp.uid('mate'), 'pro', 'apple', 'p', now(), now() + interval '1 day');
INSERT INTO stripe_webhook_events (id, type, payload) VALUES ('evt_test', 't', '{}');
INSERT INTO apple_webhook_events (notification_uuid, notification_type, payload) VALUES ('uuid_test', 't', '{}');
INSERT INTO audit_log (action, table_name) VALUES ('INSERT', 'children');
INSERT INTO storage.objects (bucket_id, name) VALUES
  ('avatars', pg_temp.uid('mate') || '/a.jpg'),
  ('logos', pg_temp.uid('organizer') || '/l.png'),
  ('contracts', 'c.pdf'),
  ('documents', 'group-docs/' || md5('g1')::uuid || '/f.pdf');

-- Act as a user, or as a signed-out visitor when n is NULL.
CREATE FUNCTION pg_temp.act_as(n TEXT) RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('role', 'postgres', true);
  PERFORM set_config('request.jwt.claim.sub', COALESCE(md5(n)::uuid::text, ''), true);
  PERFORM set_config('request.jwt.claims', CASE WHEN n IS NULL THEN '{"role":"anon"}'
    ELSE json_build_object('sub', md5(n)::uuid, 'role', 'authenticated')::text END, true);
  PERFORM set_config('role', CASE WHEN n IS NULL THEN 'anon' ELSE 'authenticated' END, true);
END $$;

-- 'table=rows' for every public table or view, plus stored files, with visible rows.
CREATE FUNCTION pg_temp.visible() RETURNS TEXT LANGUAGE plpgsql AS $$
DECLARE t TEXT; n INT; result TEXT[] := '{}';
BEGIN
  FOR t IN
    SELECT format('%I.%I', nspname, relname) FROM pg_class c JOIN pg_namespace s ON s.oid = c.relnamespace
    WHERE (nspname = 'public' AND relkind IN ('r', 'v', 'm', 'p')) OR (nspname = 'storage' AND relname = 'objects')
    ORDER BY nspname, relname COLLATE "C"
  LOOP
    BEGIN
      EXECUTE 'SELECT count(*) FROM ' || t INTO n;
    EXCEPTION WHEN insufficient_privilege THEN n := 0;
    END;
    -- achievements is shared reference data, the same for everyone signed in
    IF n > 0 AND t <> 'public.achievements' THEN
      result := result || (replace(t, 'public.', '') || '=' || n);
    END IF;
  END LOOP;
  RETURN array_to_string(result, ' ');
END $$;

-- ---------------------------------------------------------------------------
-- What each role can read. A new table shows up here if strangers can read it.
-- ---------------------------------------------------------------------------
SELECT pg_temp.act_as(NULL);
SELECT is(pg_temp.visible(), '', 'signed out: reads nothing');
SELECT is((SELECT count(*) FROM pg_proc p WHERE pronamespace = 'public'::regnamespace
    AND has_function_privilege('anon', p.oid, 'EXECUTE')
    AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.classid = 'pg_proc'::regclass AND d.objid = p.oid AND d.deptype = 'e')),
  0::bigint, 'signed out: can call no database function');
SELECT throws_ok($$ SELECT * FROM lookup_invite_metadata('AAAAAA') $$, '42501', NULL, 'signed out: cannot probe invite codes');

SELECT pg_temp.act_as('outsider');
SELECT is(pg_temp.visible(), 'profiles=1 user_preferences=1 user_stats=1', 'outsider: reads only their own rows');
SELECT is((SELECT id FROM profiles), pg_temp.uid('outsider'), 'outsider: the one profile is theirs');

SELECT pg_temp.act_as('member');
SELECT is(pg_temp.visible(),
  'announcements=1 attendance=1 contracts=1 documents=1 group_members=4 groups=1 invoices=1 locations=1'
  || ' organizations=1 profiles=1 recurring_schedule=1 sessions=1 user_achievements=1 user_preferences=1 user_stats=2 storage.objects=1',
  'member: reads the group, and only their own billing, attendance and profile');

SELECT pg_temp.act_as('parent');
SELECT is(pg_temp.visible(),
  'announcements=1 attendance=1 children=1 contracts=1 documents=1 group_members=4 groups=1 invoices=1 locations=1'
  || ' organizations=1 profiles=1 recurring_schedule=1 sessions=1 user_achievements=1 user_preferences=1 user_stats=3 storage.objects=1',
  'parent: reads the group, and only their own child');
SELECT is((SELECT full_name FROM children), 'kid', 'parent: the one child is theirs');

SELECT pg_temp.act_as('waiting');
SELECT is(pg_temp.visible(), 'group_members=1 groups=1 profiles=1 user_preferences=1 user_stats=1',
  'pending assistant: reads the group row and nothing inside it');

SELECT pg_temp.act_as('organizer');
SELECT is(pg_temp.visible(),
  'announcements=1 attendance=3 children=1 contracts=3 document_acknowledgements=1 documents=1 group_members=4 groups=1'
  || ' invite_codes=3 invoices=3 locations=1 organizations=1 profiles=4 recurring_schedule=1 sessions=1'
  || ' user_achievements=1 user_preferences=1 user_stats=3 storage.objects=2',
  'organizer: reads everything in their group and nothing from another');
SELECT is((SELECT string_agg(full_name, ',' ORDER BY full_name) FROM profiles), 'mate,member,organizer,waiting',
  'organizer: reads the contact details of their members');
SELECT is((SELECT string_agg(full_name, ',') FROM children), 'kid', 'organizer: reads only children in their group');

SELECT pg_temp.act_as('rival');
SELECT is((SELECT string_agg(full_name, ',') FROM children), 'otherkid', 'other organizer: cannot read g1 children');
SELECT is((SELECT string_agg(name, ',') FROM groups), 'gx', 'other organizer: cannot read g1');

-- ---------------------------------------------------------------------------
-- Names of fellow members, without contact details
-- ---------------------------------------------------------------------------
SELECT pg_temp.act_as('member');
SELECT is((SELECT string_agg(full_name, ',' ORDER BY full_name) FROM get_group_directory(md5('g1')::uuid)), 'mate,member',
  'member: sees the names of active adults in the group');
SELECT pg_temp.act_as('outsider');
SELECT is((SELECT count(*) FROM get_group_directory(md5('g1')::uuid)), 0::bigint, 'outsider: directory is empty');
SELECT pg_temp.act_as('waiting');
SELECT is((SELECT count(*) FROM get_group_directory(md5('g1')::uuid)), 0::bigint, 'pending assistant: directory is empty');

-- ---------------------------------------------------------------------------
-- Ways in that must stay closed
-- ---------------------------------------------------------------------------
SELECT pg_temp.act_as('outsider');
SELECT throws_ok($$ INSERT INTO group_members (group_id, profile_id, added_by, role)
  VALUES (md5('g1')::uuid, md5('outsider')::uuid, md5('outsider')::uuid, 'assistant') $$,
  '42501', NULL, 'outsider: cannot add themselves to a group');

SELECT pg_temp.act_as('rival');
SELECT throws_ok($$ INSERT INTO group_members (group_id, child_id, added_by)
  VALUES (md5('gx')::uuid, md5('kid')::uuid, md5('rival')::uuid) $$,
  '42501', NULL, 'organizer: cannot attach someone else''s child');
SELECT throws_ok($$ INSERT INTO group_members (group_id, profile_id, added_by)
  VALUES (md5('gx')::uuid, md5('member')::uuid, md5('rival')::uuid) $$,
  '42501', NULL, 'organizer: cannot attach someone else''s profile');
SELECT throws_ok($$ UPDATE group_members SET child_id = md5('kid')::uuid WHERE id = md5('m-otherkid')::uuid $$,
  '42501', NULL, 'organizer: cannot point a membership at another child');

SELECT pg_temp.act_as('waiting');
UPDATE group_members SET status = 'active' WHERE id = md5('m-waiting')::uuid;
SELECT is((SELECT status FROM group_members WHERE id = md5('m-waiting')::uuid), 'pending', 'pending assistant: cannot approve themselves');
SELECT pg_temp.act_as('member');
UPDATE group_members SET role = 'assistant' WHERE id = md5('m-member')::uuid;
SELECT is((SELECT role FROM group_members WHERE id = md5('m-member')::uuid), 'member', 'member: cannot promote themselves');
DELETE FROM group_members WHERE id = md5('m-mate')::uuid;
SELECT is((SELECT count(*) FROM group_members WHERE id = md5('m-mate')::uuid), 1::bigint, 'member: cannot remove someone else');

-- Medical notes: the parent, and the organizer of the child's active group.
SELECT pg_temp.act_as('parent');
SELECT lives_ok($$ SELECT set_child_medical_notes(md5('kid')::uuid, 'asthma') $$, 'parent: saves medical notes');
SELECT is(get_child_medical_notes(md5('kid')::uuid), 'asthma', 'parent: reads medical notes back');
SELECT pg_temp.act_as('organizer');
SELECT is(get_child_medical_notes(md5('kid')::uuid), 'asthma', 'organizer: reads medical notes in their group');
SELECT throws_ok($$ SELECT set_child_medical_notes(md5('kid')::uuid, 'x') $$, '42501', NULL, 'organizer: cannot change medical notes');
SELECT is((SELECT count(*) FROM get_my_children_notes()), 0::bigint, 'organizer: the family list holds only their own children');
SELECT throws_ok($$ SELECT decrypt_medical_notes(medical_notes_cipher, id) FROM children $$, '42501', NULL, 'nobody calls decrypt directly');
SELECT throws_ok(format($$ SELECT get_child_medical_notes(md5('kid')::uuid) /* %s */ $$, pg_temp.act_as(n)), '42501', NULL,
  n || ': cannot read medical notes') FROM unnest(ARRAY['rival', 'member', 'waiting', 'outsider']) n;
SELECT pg_temp.act_as('organizer');
UPDATE group_members SET status = 'inactive' WHERE id = md5('m-kid')::uuid;
SELECT throws_ok($$ SELECT get_child_medical_notes(md5('kid')::uuid) $$, '42501', NULL, 'organizer: loses the notes when the child is no longer active');
UPDATE group_members SET status = 'active' WHERE id = md5('m-kid')::uuid;

-- ---------------------------------------------------------------------------
-- What the app does must keep working
-- ---------------------------------------------------------------------------
SELECT pg_temp.act_as('outsider');
SELECT is((join_group_by_invite('AAAAAA')).status, 'active', 'join with a member code');
SELECT is((SELECT count(*) FROM documents), 1::bigint, 'after joining, the group''s documents are readable');
SELECT pg_temp.act_as('other');
SELECT throws_ok($$ SELECT join_group_by_invite('DDDDDD', md5('kid')::uuid) $$, '42501', NULL, 'join: only with your own child');
SELECT is((join_group_by_invite('DDDDDD', md5('otherkid')::uuid)).status, 'active', 'join with your own child');
SELECT is((join_group_by_invite('CCCCCC')).status, 'pending', 'assistant code waits for approval');

SELECT pg_temp.act_as('organizer');
UPDATE group_members SET status = 'active' WHERE id = md5('m-waiting')::uuid;
SELECT is((SELECT status FROM group_members WHERE id = md5('m-waiting')::uuid), 'active', 'organizer approves a member');
UPDATE group_members SET status = 'inactive' WHERE id = md5('m-mate')::uuid;
SELECT pg_temp.act_as('mate');
SELECT is((SELECT count(*) FROM documents) + (SELECT count(*) FROM groups), 0::bigint, 'a removed member loses access');

SELECT pg_temp.act_as('member');
DELETE FROM group_members WHERE id = md5('m-member')::uuid;
SELECT is((SELECT count(*) FROM groups), 0::bigint, 'a member can leave');

SELECT pg_temp.act_as('organizer');
SELECT lives_ok($$ INSERT INTO groups (organization_id, name) VALUES (md5('org1')::uuid, 'new') RETURNING * $$, 'organizer creates a group');
SELECT isnt((create_invite_code(md5('g1')::uuid)).code, NULL, 'organizer creates an invite code');
SELECT lives_ok($$ INSERT INTO storage.objects (bucket_id, name) VALUES ('documents', 'group-docs/' || md5('g1')::uuid || '/n.pdf') RETURNING * $$,
  'organizer uploads a document');

SELECT pg_temp.act_as('outsider');
UPDATE profiles SET phone = '1' ;
SELECT is((SELECT phone FROM profiles), '1', 'a user edits their own profile');
SELECT lives_ok($$ INSERT INTO children (parent_id, full_name, date_of_birth) VALUES (auth.uid(), 'new kid', '2018-01-01') RETURNING * $$,
  'a user adds a child');

SET ROLE postgres;
SELECT is((SELECT string_agg(id, ',' ORDER BY id) FROM storage.buckets WHERE NOT public), 'contracts,documents', 'document buckets are private');
SELECT * FROM finish();
ROLLBACK;
