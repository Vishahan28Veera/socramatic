-- 0003_faculty_by_account.sql
-- Faculty status belongs to an account, not to an email address. Before this, being faculty meant
-- "your JWT email is in public.faculty". Sign-up does not confirm the email, so anyone could register
-- or change an address to a faculty address and read the student list. Now an admin links each
-- faculty row to an account (see seed_faculty.sql).
-- Run after 0001_auth.sql and 0002_open_signup.sql. Safe to re-run.
-- Note: re-running 0001_auth.sql or 0002_open_signup.sql brings the email-based is_faculty() and
-- list_students() back, so run this file again after them.

alter table public.faculty
  add column if not exists user_id uuid unique references auth.users (id) on delete set null;

-- True when the caller's account is linked to a faculty row.
create or replace function public.is_faculty()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.faculty f
    where f.user_id = auth.uid()
  );
$$;

-- Faculty only: students who have signed in, most recently seen first.
-- Same guard and columns as 0002. Faculty are excluded by account id, not by email.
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
    join auth.users u on u.id = p.id
    where u.last_sign_in_at is not null
      and not exists (select 1 from public.faculty f where f.user_id = p.id)
    order by p.last_seen desc;
end;
$$;

-- Grants: only signed-in API users may call these two functions.
revoke execute on function public.is_faculty(), public.list_students() from public, anon, authenticated;
grant execute on function public.is_faculty(), public.list_students() to authenticated;
