-- 0002_open_signup.sql
-- Removes the college-domain restriction that 0001_auth.sql added. At the user's request,
-- anyone with any email can now sign up; Supabase sends a magic link to confirm it.
-- Everything else from 0001 stays: profiles, the email-sync trigger, faculty, is_faculty(),
-- touch(), their grants, RLS and the backfill.
-- list_students() is redefined below so it lists only people who have signed in.
-- Typing an email on the sign-in form creates an auth.users row before the link is clicked,
-- so without this filter typos, other people's addresses and bots would show on the faculty page.
-- Run after 0001_auth.sql. Safe to re-run.
-- If re-run, re-run 0003_faculty_by_account.sql after it, or faculty goes back to email-based.
-- Note: re-running 0001_auth.sql brings the domain check and the old list_students() back,
-- so run this file again after it.

drop trigger if exists on_auth_user_check_email on auth.users;
drop function if exists public.check_signup_email();
drop function if exists public.allowed_email_domain();

-- Faculty only: students who have signed in (auth.users.last_sign_in_at is set), most recently seen first.
-- Same guard, faculty exclusion and security definer as 0001.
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
      and not exists (select 1 from public.faculty f where f.email = p.email)
    order by p.last_seen desc;
end;
$$;

-- Grants, stated explicitly (create or replace keeps them, but this file should show them):
-- only signed-in API users may call list_students().
revoke execute on function public.list_students() from public, anon, authenticated;
grant execute on function public.list_students() to authenticated;
