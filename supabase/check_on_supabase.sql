-- check_on_supabase.sql
-- Verifies the auth setup from migrations/0001_auth.sql and 0002_open_signup.sql on a REAL Supabase project.
-- Run it in the Supabase dashboard SQL Editor AFTER running 0001_auth.sql, then 0002_open_signup.sql, then 0003_faculty_by_account.sql.
--
-- What it does: creates a few throwaway users at zz-check-<random>-...@example.com (a reserved
-- domain that receives no mail). Checks 3 and 4 also use example.org and example.net, which are
-- reserved too, because they need a different domain. It creates a throwaway faculty row linked to
-- its account (user_id), plus an unlinked faculty-email row for check 5(a), runs the checks, then deletes everything it created.
-- It only reads and changes the rows it created; real users are never touched.
-- If any check fails it raises 'CHECK FAILED: <check>' and the whole script is
-- rolled back, so no test data is left behind.
-- On success the last statement returns one row: ALL CHECKS PASSED.
-- Keep every `set local role` outside the nested begin/exception blocks: a caught error
-- rolls back to the savepoint and would undo a role change made inside it.

do $check$
declare
  tag           text := substr(md5(random()::text || clock_timestamp()::text), 1, 12);
  fac_email     text := 'zz-check-' || tag || '-faculty@example.com';
  stu_email     text := 'zz-check-' || tag || '-student@example.com';
  stu2_email    text := 'zz-check-' || tag || '-student2@example.com';
  never_email   text := 'zz-check-' || tag || '-never@example.com';
  mixed_email   text := 'ZZ-Check-' || tag || '-Mixed@Example.com';
  second_email  text := 'zz-check-' || tag || '-second@example.org';
  renamed_email text := 'zz-check-' || tag || '-renamed@Example.net';
  unlinked_email text := 'zz-check-' || tag || '-unlinked@example.com';
  old_seen      timestamptz := '2001-01-01T00:00:00Z';
  fac_id        uuid;
  unlinked_id   uuid;
  stu_id        uuid;
  stu2_id       uuid;
  never_id      uuid;
  mixed_id      uuid;
  second_id     uuid;
  got_email     text;
  got_seen      timestamptz;
  got_seen2     timestamptz;
  got_fac_seen  timestamptz;
  got_count     int;
  got_named     int;
  has_old       boolean;
  has_stu       boolean;
  has_fac       boolean;
  has_never     boolean;
  fac_ok        boolean;
  err_state     text;
  err_msg       text;
begin
  -- 1. Exactly the two enabled triggers on auth.users (on_auth_user_created, on_auth_user_email_synced),
  --    and the old domain check trigger (on_auth_user_check_email) is gone.
  select count(*) filter (where t.tgname in ('on_auth_user_created', 'on_auth_user_email_synced'))::int,
         count(*)::int,
         coalesce(bool_or(t.tgname = 'on_auth_user_check_email'), false)
    into got_named, got_count, has_old
  from pg_trigger t
  join pg_class c on c.oid = t.tgrelid
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'auth' and c.relname = 'users' and not t.tgisinternal and t.tgenabled <> 'D';
  if got_count <> 2 or got_named <> 2 or has_old then
    raise exception 'CHECK FAILED: 1. expected exactly 2 enabled triggers on auth.users (on_auth_user_created, on_auth_user_email_synced); found % enabled, % of them expected, on_auth_user_check_email present: %', got_count, got_named, has_old;
  end if;

  -- 2. A sign-up with a non-college address creates a profile, stored lower-case.
  insert into auth.users (id, email, aud, role)
  values (gen_random_uuid(), mixed_email, 'authenticated', 'authenticated')
  returning id into mixed_id;
  select email into got_email from public.profiles where id = mixed_id;
  if got_email is distinct from lower(mixed_email) then
    raise exception 'CHECK FAILED: 2. sign-up with a non-college address did not create a lower-case profile (profile email is %)', got_email;
  end if;

  -- 3. A second, different domain also signs up fine, with a lower-case profile.
  insert into auth.users (id, email, aud, role)
  values (gen_random_uuid(), second_email, 'authenticated', 'authenticated')
  returning id into second_id;
  select email into got_email from public.profiles where id = second_id;
  if got_email is distinct from lower(second_email) then
    raise exception 'CHECK FAILED: 3. sign-up on a second domain did not create a lower-case profile (profile email is %)', got_email;
  end if;

  -- 4. An email change to a different domain is allowed and the profile follows, lower-case.
  update auth.users set email = renamed_email where id = mixed_id;
  select email into got_email from public.profiles where id = mixed_id;
  if got_email is distinct from lower(renamed_email) then
    raise exception 'CHECK FAILED: 4. profile email did not follow an email change to a different domain (profile email is %)', got_email;
  end if;

  -- Faculty row (lower-case, as the migration requires), linked to its account, and two students.
  insert into public.faculty (email) values (fac_email);
  insert into auth.users (id, email, aud, role)
  values (gen_random_uuid(), fac_email, 'authenticated', 'authenticated') returning id into fac_id;
  update public.faculty set user_id = fac_id where email = fac_email;
  -- A faculty-looking row whose account is NOT linked (check 5e).
  insert into public.faculty (email) values (unlinked_email);
  insert into auth.users (id, email, aud, role)
  values (gen_random_uuid(), unlinked_email, 'authenticated', 'authenticated') returning id into unlinked_id;
  insert into auth.users (id, email, aud, role)
  values (gen_random_uuid(), stu_email, 'authenticated', 'authenticated') returning id into stu_id;
  insert into auth.users (id, email, aud, role)
  values (gen_random_uuid(), stu2_email, 'authenticated', 'authenticated') returning id into stu2_id;
  -- A sign-up that never clicked the link: profile exists, last_sign_in_at is null.
  insert into auth.users (id, email, aud, role)
  values (gen_random_uuid(), never_email, 'authenticated', 'authenticated') returning id into never_id;
  -- Faculty and the two students have signed in; list_students() only lists signed-in students.
  update auth.users set last_sign_in_at = now() where id in (fac_id, stu_id, stu2_id, unlinked_id);
  update public.profiles set last_seen = old_seen where id in (fac_id, stu_id, stu2_id);

  -- 5a. A student is refused by list_students().
  perform set_config('request.jwt.claims', json_build_object('sub', stu_id, 'email', stu_email, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  err_state := null;
  err_msg := null;
  begin
    perform 1 from public.list_students();
  exception when others then
    err_state := sqlstate;
    err_msg := sqlerrm;
  end;
  execute 'set local role postgres';
  if err_msg is distinct from 'not allowed' or err_state <> '42501' then
    raise exception 'CHECK FAILED: 5. list_students() for a student did not raise ''not allowed'' (got % %)', err_state, err_msg;
  end if;

  -- 5b. Faculty (JWT email in upper case) gets the student list without the faculty user, and is_faculty() is true.
  perform set_config('request.jwt.claims', json_build_object('sub', fac_id, 'email', upper(fac_email), 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  select exists (select 1 from public.list_students() s where s.email = stu_email) into has_stu;
  select exists (select 1 from public.list_students() s where s.email = fac_email) into has_fac;
  select exists (select 1 from public.list_students() s where s.email = never_email) into has_never;
  select public.is_faculty() into fac_ok;
  execute 'set local role postgres';
  if not has_stu then
    raise exception 'CHECK FAILED: 5. faculty list_students() does not include the test student';
  end if;
  if has_fac then
    raise exception 'CHECK FAILED: 5. faculty list_students() includes the faculty user';
  end if;
  if has_never then
    raise exception 'CHECK FAILED: 5. faculty list_students() includes a user who never signed in';
  end if;
  if not fac_ok then
    raise exception 'CHECK FAILED: 5. is_faculty() is false for a faculty user';
  end if;

  -- 5c. is_faculty() is false for a student.
  perform set_config('request.jwt.claims', json_build_object('sub', stu_id, 'email', stu_email, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  select public.is_faculty() into fac_ok;
  execute 'set local role postgres';
  if fac_ok then
    raise exception 'CHECK FAILED: 5. is_faculty() is true for a student';
  end if;

  -- 5d. touch() bumps only the caller's last_seen.
  perform set_config('request.jwt.claims', json_build_object('sub', stu_id, 'email', stu_email, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  perform public.touch();
  execute 'set local role postgres';
  select last_seen into got_seen from public.profiles where id = stu_id;
  select last_seen into got_seen2 from public.profiles where id = stu2_id;
  select last_seen into got_fac_seen from public.profiles where id = fac_id;
  if got_seen is null or got_seen <= old_seen then
    raise exception 'CHECK FAILED: 5. touch() did not update the caller last_seen';
  end if;
  if got_seen2 is distinct from old_seen or got_fac_seen is distinct from old_seen then
    raise exception 'CHECK FAILED: 5. touch() changed last_seen of another user';
  end if;

  -- 5e. A user whose email is in faculty but whose account is not linked is not faculty.
  perform set_config('request.jwt.claims', json_build_object('sub', unlinked_id, 'email', unlinked_email, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  select public.is_faculty() into fac_ok;
  err_state := null;
  err_msg := null;
  begin
    perform 1 from public.list_students();
  exception when others then
    err_state := sqlstate;
    err_msg := sqlerrm;
  end;
  execute 'set local role postgres';
  if fac_ok then
    raise exception 'CHECK FAILED: 5. is_faculty() is true for a faculty-email user whose account is not linked';
  end if;
  if err_msg is distinct from 'not allowed' or err_state <> '42501' then
    raise exception 'CHECK FAILED: 5. list_students() for a faculty-email user whose account is not linked did not raise ''not allowed'' (got % %)', err_state, err_msg;
  end if;

  -- 6a. An authenticated user cannot select profiles or faculty directly.
  perform set_config('request.jwt.claims', json_build_object('sub', stu_id, 'email', stu_email, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  err_state := null;
  begin
    execute 'select count(*) from public.profiles' into got_count;
  exception when others then
    err_state := sqlstate;
  end;
  if err_state is distinct from '42501' then
    execute 'set local role postgres';
    raise exception 'CHECK FAILED: 6. authenticated select on public.profiles was not insufficient_privilege (got %)', err_state;
  end if;
  err_state := null;
  begin
    execute 'select count(*) from public.faculty' into got_count;
  exception when others then
    err_state := sqlstate;
  end;
  execute 'set local role postgres';
  if err_state is distinct from '42501' then
    raise exception 'CHECK FAILED: 6. authenticated select on public.faculty was not insufficient_privilege (got %)', err_state;
  end if;

  -- 6b. The anon role cannot call list_students().
  perform set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
  execute 'set local role anon';
  err_state := null;
  begin
    perform 1 from public.list_students();
  exception when others then
    err_state := sqlstate;
  end;
  execute 'set local role postgres';
  if err_state is distinct from '42501' then
    raise exception 'CHECK FAILED: 6. anon call to list_students() was not insufficient_privilege (got %)', err_state;
  end if;

  -- Clean up: only the rows created above.
  perform set_config('request.jwt.claims', '', true);
  delete from public.faculty where email in (fac_email, unlinked_email);
  delete from auth.users where id = any (array[mixed_id, second_id, fac_id, stu_id, stu2_id, never_id, unlinked_id]);
  select count(*) into got_count from auth.users where email ilike '%' || tag || '%';
  if got_count <> 0 then
    raise exception 'CHECK FAILED: cleanup left % test user(s) in auth.users', got_count;
  end if;
  select count(*) into got_count from public.faculty where email ilike '%' || tag || '%';
  if got_count <> 0 then
    raise exception 'CHECK FAILED: cleanup left % test row(s) in public.faculty', got_count;
  end if;
  select count(*) into got_count from public.profiles where email ilike '%' || tag || '%';
  if got_count <> 0 then
    raise exception 'CHECK FAILED: cleanup left % test row(s) in public.profiles', got_count;
  end if;
end
$check$;

select 'ALL CHECKS PASSED' as result;
