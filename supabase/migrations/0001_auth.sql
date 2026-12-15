-- 0001_auth.sql
-- Auth schema for the Socratic debugging tutor. Paste into the Supabase SQL editor.
-- Safe to re-run: uses create ... if not exists, create or replace, drop trigger if exists.
-- If re-run, re-run 0003_faculty_by_account.sql after it, or faculty goes back to email-based.

-- EDIT: your college email domain (lower-case, no @). This is the only place it is set.
create or replace function public.allowed_email_domain()
returns text
language sql
immutable
set search_path = ''
as $$
  select 'kct.ac.in'::text
$$;

-- Faculty are added by an admin, e.g.:
--   insert into public.faculty (email) values ('prof.smith@kct.ac.in');
-- Emails must be lower-case (enforced by the check).
create table if not exists public.faculty (
  email text primary key check (email = lower(email))
);

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  first_seen timestamptz not null default now(),
  last_seen timestamptz not null default now()
);

-- RLS on with no policies: the API roles cannot read or write these tables directly.
alter table public.faculty enable row level security;
alter table public.profiles enable row level security;
revoke all on public.faculty, public.profiles from public, anon, authenticated;

-- Reject sign-ups and email changes whose email is not exactly <local>@<allowed domain>.
-- Subdomain and suffix tricks fail because the domain must match exactly after the single '@'.
create or replace function public.check_signup_email()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  e text := lower(coalesce(new.email, ''));
begin
  if (length(e) - length(replace(e, '@', ''))) <> 1
     or split_part(e, '@', 1) = ''
     or split_part(e, '@', 2) <> public.allowed_email_domain() then
    raise exception 'email domain not allowed' using errcode = '42501';
  end if;
  return new;
end;
$$;

create or replace function public.create_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email) values (new.id, lower(new.email));
  return new;
end;
$$;

-- Keeps profiles.email in step with auth.users.email after an allowed change.
create or replace function public.sync_profile_email()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.profiles set email = lower(new.email) where id = new.id;
  return new;
end;
$$;

drop trigger if exists on_auth_user_check_email on auth.users;
create trigger on_auth_user_check_email
  before insert or update of email on auth.users
  for each row execute function public.check_signup_email();

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.create_profile();

drop trigger if exists on_auth_user_email_synced on auth.users;
create trigger on_auth_user_email_synced
  after update of email on auth.users
  for each row execute function public.sync_profile_email();

-- Backfill: profiles for auth.users rows created before the profile trigger existed.
insert into public.profiles (id, email)
select u.id, lower(u.email) from auth.users u where u.email is not null
on conflict (id) do nothing;

-- True when the caller's JWT email is in public.faculty (case-insensitive).
create or replace function public.is_faculty()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.faculty f
    where f.email = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;

-- Records that the caller was seen now.
create or replace function public.touch()
returns void
language sql
security definer
set search_path = ''
as $$
  update public.profiles set last_seen = now() where id = auth.uid();
$$;

-- Faculty only: students (non-faculty profiles), most recently seen first.
create or replace function public.list_students()
returns table (email text, first_seen timestamptz, last_seen timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_faculty() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return query
    select p.email, p.first_seen, p.last_seen
    from public.profiles p
    where not exists (select 1 from public.faculty f where f.email = p.email)
    order by p.last_seen desc;
end;
$$;

-- Grants: API roles may call only the three functions the site uses.
-- Trigger functions and the domain helper are not callable by API roles.
revoke execute on function
  public.allowed_email_domain(),
  public.check_signup_email(),
  public.create_profile(),
  public.sync_profile_email(),
  public.is_faculty(),
  public.touch(),
  public.list_students()
from public, anon, authenticated;

grant execute on function public.is_faculty(), public.touch(), public.list_students() to authenticated;
