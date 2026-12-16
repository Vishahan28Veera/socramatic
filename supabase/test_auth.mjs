// Offline test for migrations/0001_auth.sql and 0002_open_signup.sql using PGlite (Postgres in WASM).
// Run: npm test   (from the supabase/ folder)
import { PGlite } from '@electric-sql/pglite';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';

const db = await PGlite.create();

// Minimal stand-in for Supabase: auth.users, auth.uid(), auth.jwt() and the API roles.
await db.exec(`
  create role anon nologin;
  create role authenticated nologin;
  create schema auth;
  create table auth.users (
    id uuid primary key default gen_random_uuid(),
    email text,
    last_sign_in_at timestamptz
  );
  create function auth.uid() returns uuid language sql stable as $$
    select nullif(current_setting('test.uid', true), '')::uuid
  $$;
  create function auth.jwt() returns jsonb language sql stable as $$
    select jsonb_build_object('email', nullif(current_setting('test.email', true), ''))
  $$;
  grant usage on schema public, auth to anon, authenticated;
  grant execute on function auth.uid(), auth.jwt() to anon, authenticated;
`);

// A user that exists before the migration runs, to test the profile backfill.
const preExistingId = (
  await db.query("insert into auth.users (email) values ('old.user@kct.ac.in') returning id")
).rows[0].id;

const migration = await readFile(new URL('./migrations/0001_auth.sql', import.meta.url), 'utf8');
const openSignup = await readFile(new URL('./migrations/0002_open_signup.sql', import.meta.url), 'utf8');
const facultyByAccount = await readFile(new URL('./migrations/0003_faculty_by_account.sql', import.meta.url), 'utf8');
await db.exec(migration);
await db.exec(migration); // re-run must not fail or duplicate triggers
await db.exec(openSignup);
await db.exec(openSignup); // re-run must not fail
await db.exec(facultyByAccount);
await db.exec(facultyByAccount); // re-run must not fail
const hintLimit = await readFile(new URL('./migrations/0004_hint_limit.sql', import.meta.url), 'utf8');
await db.exec(hintLimit);
await db.exec(hintLimit); // re-run must not fail

async function scalar(sql, params = []) {
  return (await db.query(sql, params)).rows[0];
}

async function addUser(email) {
  const r = await db.query('insert into auth.users (email) values ($1) returning id', [email]);
  return r.rows[0].id;
}

async function setCaller(uid, email) {
  await db.query("select set_config('test.uid', $1, false), set_config('test.email', $2, false)", [
    uid ?? '',
    email ?? '',
  ]);
}

async function asRole(role) {
  await db.exec(role ? `reset role; set role ${role};` : "reset role;");
}

async function assertRejects(promiseFn, pattern, code) {
  let err = null;
  try {
    await promiseFn();
  } catch (e) {
    err = e;
  }
  assert.ok(err, 'expected an error but none was thrown');
  assert.match(err.message, pattern);
  if (code) assert.equal(err.code, code);
}

let failures = 0;
async function test(name, fn) {
  try {
    await fn();
    console.log(`PASS  ${name}`);
  } catch (e) {
    failures++;
    console.log(`FAIL  ${name}\n      ${e.message.split('\n').join('\n      ')}`);
  }
}

await test('migrations ran twice; exactly two triggers on auth.users, no domain check trigger or helper functions', async () => {
  const names = (
    await db.query(
      "select tgname from pg_trigger where tgrelid = 'auth.users'::regclass and not tgisinternal order by tgname"
    )
  ).rows.map((r) => r.tgname);
  assert.deepEqual(names, ['on_auth_user_created', 'on_auth_user_email_synced']);
  const gone = await scalar(
    "select to_regproc('public.check_signup_email') is null and to_regproc('public.allowed_email_domain') is null as v"
  );
  assert.equal(gone.v, true);
});

await test('backfill: a user that existed before the migration gets a profile; the migration re-run did not fail', async () => {
  const r = await scalar('select email from public.profiles where id = $1', [preExistingId]);
  assert.equal(r.email, 'old.user@kct.ac.in');
  // Removed so it does not appear in the shared list_students() fixture below.
  await db.query('delete from auth.users where id = $1', [preExistingId]);
});

await test('1. sign-up creates a profile; an upper-case kct email is stored lower-case', async () => {
  const a = await addUser('Ana.Student@KCT.AC.IN');
  const b = await addUser('ben@kct.ac.in');
  const rows = await db.query(
    'select id, email from public.profiles where id in ($1, $2) order by email',
    [a, b]
  );
  assert.deepEqual(
    rows.rows.map((r) => r.email),
    ['ana.student@kct.ac.in', 'ben@kct.ac.in']
  );
});

await test('2. any well-formed email signs up and gets a lower-case profile (gmail, mixed case, lookalike, subdomain, other TLD)', async () => {
  const before = (await scalar('select count(*)::int as n from auth.users')).n;
  const cases = [
    ['x@gmail.com', 'x@gmail.com'],
    ['Mixed@Outlook.com', 'mixed@outlook.com'],
    ['x@evil-kct.ac.in', 'x@evil-kct.ac.in'],
    ['x@sub.kct.ac.in', 'x@sub.kct.ac.in'],
    ['x@other.edu', 'x@other.edu'],
  ];
  for (const [email, want] of cases) {
    const id = await addUser(email);
    assert.equal((await scalar('select email from public.profiles where id = $1', [id])).email, want);
    // Removed so these users do not appear in the shared list_students() fixture below.
    await db.query('delete from auth.users where id = $1', [id]);
  }
  const after = (await scalar('select count(*)::int as n from auth.users')).n;
  assert.equal(after, before);
});

// Shared fixture for tests 3-6. Tests 1-2 users get an old last_seen so they sort last.
await db.exec("update public.profiles set last_seen = '2024-12-01Z' where email = 'ana.student@kct.ac.in'");
await db.exec("update public.profiles set last_seen = '2025-01-01Z' where email = 'ben@kct.ac.in'");
await db.exec("insert into public.faculty (email) values ('prof.smith@kct.ac.in')");
const prof = await addUser('Prof.Smith@kct.ac.in');
// Faculty status needs the account linked (0003); an email match alone is not enough.
await db.query("update public.faculty set user_id = $1 where email = 'prof.smith@kct.ac.in'", [prof]);
const s1 = await addUser('s1@kct.ac.in');
const s2 = await addUser('s2@kct.ac.in');
const s3 = await addUser('s3@kct.ac.in');
// A typo'd address that never clicked the sign-in link: a profile exists, but last_sign_in_at is null.
const never = await addUser('typo.nosignin@kct.ac.in');
// Students and faculty who signed in get last_sign_in_at; list_students() only lists signed-in students.
await db.exec(
  "update auth.users set last_sign_in_at = now() where lower(email) in ('ana.student@kct.ac.in', 'ben@kct.ac.in', 's1@kct.ac.in', 's2@kct.ac.in', 's3@kct.ac.in', 'prof.smith@kct.ac.in')"
);
await db.query('update public.profiles set last_seen = $2 where id = $1', [s1, '2026-01-02T00:00:00Z']);
await db.query('update public.profiles set last_seen = $2 where id = $1', [s2, '2026-01-03T00:00:00Z']);
await db.query('update public.profiles set last_seen = $2 where id = $1', [s3, '2026-01-01T00:00:00Z']);
await db.query('update public.profiles set last_seen = $2 where id = $1', [prof, '2026-01-09T00:00:00Z']);

await test('3. list_students() raises for a student and returns only students (newest last_seen first) for faculty', async () => {
  await setCaller(s1, 's1@kct.ac.in');
  await asRole('authenticated');
  await assertRejects(() => db.query('select * from public.list_students()'), /not allowed/, '42501');

  await setCaller(prof, 'PROF.SMITH@kct.ac.in');
  const rows = (await db.query('select email from public.list_students()')).rows.map((r) => r.email);
  await asRole(null);
  assert.ok(!rows.includes('typo.nosignin@kct.ac.in'), 'a user who never signed in must not be listed');
  assert.deepEqual(rows, ['s2@kct.ac.in', 's1@kct.ac.in', 's3@kct.ac.in', 'ben@kct.ac.in', 'ana.student@kct.ac.in']);
});

await test('4. touch() updates only the caller last_seen', async () => {
  await setCaller(s1, 's1@kct.ac.in');
  await asRole('authenticated');
  await db.query('select public.touch()');
  await asRole(null);
  const get = async (id) => (await scalar('select last_seen from public.profiles where id = $1', [id])).last_seen;
  const s1Seen = new Date(await get(s1));
  assert.ok(s1Seen > new Date('2026-01-02T00:00:00Z'), `s1 last_seen not updated: ${s1Seen.toISOString()}`);
  assert.equal(new Date(await get(s2)).toISOString(), '2026-01-03T00:00:00.000Z');
  assert.equal(new Date(await get(s3)).toISOString(), '2026-01-01T00:00:00.000Z');
});

await test('5. is_faculty() is true for faculty (any case) and false for students and anonymous', async () => {
  await asRole('authenticated');
  await setCaller(prof, 'PROF.SMITH@kct.ac.in');
  assert.equal((await scalar('select public.is_faculty() as v')).v, true);
  await setCaller(s1, 's1@kct.ac.in');
  assert.equal((await scalar('select public.is_faculty() as v')).v, false);
  await setCaller(null, null);
  assert.equal((await scalar('select public.is_faculty() as v')).v, false);
  await asRole(null);
});

await test('6. API roles cannot touch tables or trigger/helper functions directly', async () => {
  await setCaller(prof, 'prof.smith@kct.ac.in');
  await asRole('anon');
  await assertRejects(() => db.query('select * from public.profiles'), /permission denied/);
  await asRole('authenticated');
  await assertRejects(() => db.query('select * from public.faculty'), /permission denied/);
  await assertRejects(() => db.query('select public.create_profile()'), /permission denied/);
  await assertRejects(() => db.query('select public.sync_profile_email()'), /permission denied/);
  await asRole('anon');
  await assertRejects(() => db.query('select * from public.list_students()'), /permission denied/);
  await assertRejects(() => db.query('select public.is_faculty()'), /permission denied/);
  await asRole(null);
});

await test('7. email change to any address is allowed and the profile follows, lower-case', async () => {
  const u = await addUser('edit.me@kct.ac.in');
  await db.query("update auth.users set email = 'Edit.New@KCT.AC.IN' where id = $1", [u]);
  assert.equal((await scalar('select email from public.profiles where id = $1', [u])).email, 'edit.new@kct.ac.in');

  await db.query("update auth.users set email = 'Edit.Other@Gmail.com' where id = $1", [u]);
  assert.equal((await scalar('select email from auth.users where id = $1', [u])).email, 'Edit.Other@Gmail.com');
  assert.equal((await scalar('select email from public.profiles where id = $1', [u])).email, 'edit.other@gmail.com');
});

// ---- Faculty is tied to an account (0003), not to an email address ----
const pendingEmail = 'pending.prof@kct.ac.in';
let pendingId;

await test('faculty (a): a user whose email is in faculty but whose account is not linked is not faculty', async () => {
  await db.query('insert into public.faculty (email) values ($1)', [pendingEmail]);
  pendingId = await addUser('Pending.Prof@kct.ac.in');
  await setCaller(pendingId, pendingEmail);
  await asRole('authenticated');
  try {
    assert.equal((await scalar('select public.is_faculty() as v')).v, false);
    await assertRejects(() => db.query('select * from public.list_students()'), /not allowed/, '42501');
  } finally {
    await asRole(null);
  }
});

await test('faculty (b): after linking with the seed_faculty.sql statement, is_faculty is true and the list shows students but not this faculty user', async () => {
  await db.query('update auth.users set last_sign_in_at = now() where id = $1', [pendingId]);
  // The statement from seed_faculty.sql, with the email filled in.
  await db.exec(
    `update public.faculty f set user_id = u.id from auth.users u where lower(u.email) = f.email and f.email = '${pendingEmail}';`
  );
  await setCaller(pendingId, pendingEmail);
  await asRole('authenticated');
  try {
    assert.equal((await scalar('select public.is_faculty() as v')).v, true);
    const rows = (await db.query('select email from public.list_students()')).rows.map((r) => r.email);
    assert.ok(rows.includes('s1@kct.ac.in'), `signed-in student missing from list: ${rows}`);
    assert.ok(!rows.includes(pendingEmail), 'the linked faculty user must not be listed');
  } finally {
    await asRole(null);
  }
});

await test('faculty (c): a student who changes their email to a faculty email does not become faculty', async () => {
  const changer = await addUser('changer@kct.ac.in');
  await db.query('update auth.users set last_sign_in_at = now() where id = $1', [changer]);
  await db.query('update auth.users set email = $2 where id = $1', [changer, 'prof.smith@kct.ac.in']);
  await setCaller(changer, 'prof.smith@kct.ac.in');
  await asRole('authenticated');
  try {
    assert.equal((await scalar('select public.is_faculty() as v')).v, false);
    await assertRejects(() => db.query('select * from public.list_students()'), /not allowed/, '42501');
  } finally {
    await asRole(null);
    await db.query('delete from auth.users where id = $1', [changer]);
  }
});

await test('faculty (d): deleting the linked auth user sets faculty.user_id back to null', async () => {
  await db.query('delete from auth.users where id = $1', [pendingId]);
  assert.equal((await scalar('select count(*)::int as n from auth.users where id = $1', [pendingId])).n, 0);
  const r = await scalar('select user_id from public.faculty where email = $1', [pendingEmail]);
  assert.ok(r, 'the faculty row should still exist');
  assert.equal(r.user_id, null);
  await db.query('delete from public.faculty where email = $1', [pendingEmail]);
});

// ---- check_on_supabase.sql, run against a fake auth that behaves like real Supabase ----
const checkSql = await readFile(new URL('./check_on_supabase.sql', import.meta.url), 'utf8');

// Real Supabase reads the JWT from request.jwt.claims (and request.jwt.claim.sub, which we do not set).
async function supabaseLike() {
  const d = await PGlite.create();
  await d.exec(`
    create role anon nologin;
    create role authenticated nologin;
    create schema auth;
    create table auth.users (
      id uuid primary key default gen_random_uuid(),
      aud varchar(255),
      role varchar(255),
      email text,
      last_sign_in_at timestamptz
    );
    create function auth.uid() returns uuid language sql stable as $$
      select coalesce(
        nullif(current_setting('request.jwt.claim.sub', true), ''),
        (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')
      )::uuid
    $$;
    create function auth.jwt() returns jsonb language sql stable as $$
      select coalesce(
        nullif(current_setting('request.jwt.claim', true), ''),
        nullif(current_setting('request.jwt.claims', true), '')
      )::jsonb
    $$;
    grant usage on schema public, auth to anon, authenticated;
    grant execute on function auth.uid(), auth.jwt() to anon, authenticated;
    insert into auth.users (aud, role, email)
      values ('authenticated', 'authenticated', 'real.user@kct.ac.in');
  `);
  await d.exec(migration);
  await d.exec(openSignup);
  await d.exec(facultyByAccount);
  return d;
}

// Every row of the three tables, as text, so a before/after comparison catches any change.
async function snapshot(d) {
  const out = {};
  for (const t of ['auth.users', 'public.profiles', 'public.faculty']) {
    out[t] = (await d.query(`select x::text as r from ${t} x order by x::text`)).rows.map((r) => r.r);
  }
  return out;
}

// Returns the rows of the script's last statement.
async function runCheck(d) {
  const results = await d.exec(checkSql);
  return results[results.length - 1].rows;
}

await test('8. check_on_supabase.sql passes on a Supabase-like auth schema and leaves auth.users, profiles and faculty unchanged', async () => {
  const d = await supabaseLike();
  try {
    const before = await snapshot(d);
    assert.deepEqual(await runCheck(d), [{ result: 'ALL CHECKS PASSED' }]);
    assert.deepEqual(await snapshot(d), before);
  } finally {
    await d.close();
  }
});

await test('11. take_hint() allows 60 AI requests a day per account, then refuses; others keep their own count', async () => {
  const a = await addUser('cap.a@kct.ac.in');
  const b = await addUser('cap.b@kct.ac.in');
  await setCaller(a, 'cap.a@kct.ac.in');
  await asRole('authenticated');
  try {
    for (let i = 1; i <= 60; i++) assert.equal((await scalar('select public.take_hint() as ok')).ok, true, `request ${i}`);
    assert.equal((await scalar('select public.take_hint() as ok')).ok, false, 'request 61');
    await assertRejects(() => db.query('select * from public.hint_usage'), /permission denied/);
    await setCaller(b, 'cap.b@kct.ac.in');
    assert.equal((await scalar('select public.take_hint() as ok')).ok, true, 'another account starts at 1');
    await setCaller(null, null);
    await asRole('anon');
    await assertRejects(() => db.query('select public.take_hint()'), /permission denied/);
  } finally {
    await asRole(null);
    await setCaller(null, null);
    await db.query('delete from auth.users where id in ($1, $2)', [a, b]);
  }
});

// Each case breaks one thing that still exists, so the script must stop with CHECK FAILED and roll everything back.
const brokenCases = [
  ['9. check fails when the email-sync trigger is dropped', 'drop trigger on_auth_user_email_synced on auth.users;', /CHECK FAILED: 1\./],
  ['10. check fails when the email-sync trigger is disabled (exists, but does nothing)', 'alter table auth.users disable trigger on_auth_user_email_synced;', /CHECK FAILED: 1\. expected exactly 2/],
];
for (const [name, breakSql, pattern] of brokenCases) {
  await test(name, async () => {
    const d = await supabaseLike();
    try {
      await d.exec(breakSql);
      const before = await snapshot(d);
      let err = null;
      try {
        await runCheck(d);
      } catch (e) {
        err = e;
      }
      assert.ok(err, 'expected check_on_supabase.sql to fail, but it passed');
      assert.match(err.message, /CHECK FAILED/);
      assert.match(err.message, pattern);
      assert.deepEqual(await snapshot(d), before, 'a failed check must roll back all test data');
    } finally {
      await d.close();
    }
  });
}

await db.close();
console.log(failures === 0 ? '\nALL TESTS PASSED' : `\n${failures} TEST(S) FAILED`);
process.exitCode = failures === 0 ? 0 : 1;
