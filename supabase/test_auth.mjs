// Offline test for migrations/0001_auth.sql using PGlite (Postgres in WASM).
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
    email text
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
await db.exec(migration);
await db.exec(migration); // re-run must not fail or duplicate triggers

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

await test('migration ran twice; exactly one check, one profile and one email-sync trigger on auth.users', async () => {
  const r = await scalar(
    "select count(*)::int as n from pg_trigger where tgrelid = 'auth.users'::regclass and not tgisinternal"
  );
  assert.equal(r.n, 3);
});

await test('backfill: a user that existed before the migration gets a profile; the migration re-run did not fail', async () => {
  const r = await scalar('select email from public.profiles where id = $1', [preExistingId]);
  assert.equal(r.email, 'old.user@kct.ac.in');
  // Removed so it does not appear in the shared list_students() fixture below.
  await db.query('delete from auth.users where id = $1', [preExistingId]);
});

await test('1. allowed domain signs up and gets a profile; upper-case email works and is stored lower-case', async () => {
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

await test('2. other domains, subdomain/suffix tricks, and null email are rejected', async () => {
  const before = (await scalar('select count(*)::int as n from auth.users')).n;
  const bad = [
    'x@evil-kct.ac.in',
    'x@kct.ac.in.evil.com',
    'x@gmail.com',
    'x@outlook.com',
    'x@sub.kct.ac.in',
    '@kct.ac.in',
    'x@other.edu',
    null,
  ];
  for (const email of bad) {
    await assertRejects(() => addUser(email), /email domain not allowed/, '42501');
  }
  const after = (await scalar('select count(*)::int as n from auth.users')).n;
  assert.equal(after, before, 'rejected sign-ups must not leave auth.users rows');
});

// Shared fixture for tests 3-6. Tests 1-2 users get an old last_seen so they sort last.
await db.exec("update public.profiles set last_seen = '2024-12-01Z' where email = 'ana.student@kct.ac.in'");
await db.exec("update public.profiles set last_seen = '2025-01-01Z' where email = 'ben@kct.ac.in'");
await db.exec("insert into public.faculty (email) values ('prof.smith@kct.ac.in')");
const prof = await addUser('Prof.Smith@kct.ac.in');
const s1 = await addUser('s1@kct.ac.in');
const s2 = await addUser('s2@kct.ac.in');
const s3 = await addUser('s3@kct.ac.in');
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
  await assertRejects(() => db.query('select public.check_signup_email()'), /permission denied/);
  await assertRejects(() => db.query('select public.allowed_email_domain()'), /permission denied/);
  await asRole('anon');
  await assertRejects(() => db.query('select * from public.list_students()'), /permission denied/);
  await asRole(null);
});

await test('7. email change: a non-kct address is rejected and nothing changes; a kct address is allowed and the profile follows', async () => {
  const u = await addUser('edit.me@kct.ac.in');
  await assertRejects(
    () => db.query("update auth.users set email = 'x@gmail.com' where id = $1", [u]),
    /email domain not allowed/,
    '42501'
  );
  assert.equal((await scalar('select email from auth.users where id = $1', [u])).email, 'edit.me@kct.ac.in');
  assert.equal((await scalar('select email from public.profiles where id = $1', [u])).email, 'edit.me@kct.ac.in');

  await db.query("update auth.users set email = 'Edit.New@KCT.AC.IN' where id = $1", [u]);
  assert.equal((await scalar('select email from public.profiles where id = $1', [u])).email, 'edit.new@kct.ac.in');
});

await db.close();
console.log(failures === 0 ? '\nALL TESTS PASSED' : `\n${failures} TEST(S) FAILED`);
process.exitCode = failures === 0 ? 0 : 1;
