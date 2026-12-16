-- 0004_hint_limit.sql
-- A daily cap on AI hints per account. Sign-up is open to any email, so without a cap anyone could
-- create an account and spend the NVIDIA key through /api/hint (web/app/api/hint/route.ts).
-- Run after 0001-0003, in the Supabase SQL editor. Safe to re-run.

create table if not exists public.hint_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  count integer not null,
  primary key (user_id, day)
);

-- RLS on with no policies: only take_hint() below writes here.
alter table public.hint_usage enable row level security;
revoke all on public.hint_usage from public, anon, authenticated;

-- Counts one AI request for the caller and says whether it is within today's limit (India time).
-- The limit, 60, covers several bugs a day at 3 hints each plus questions. Change it here only.
-- One upsert, so two requests at the same moment cannot both read the old count.
create or replace function public.take_hint()
returns boolean
language sql
security definer
set search_path = ''
as $$
  insert into public.hint_usage as h (user_id, day, count)
  values (auth.uid(), (now() at time zone 'Asia/Kolkata')::date, 1)
  on conflict (user_id, day) do update set count = h.count + 1
  returning count <= 60;
$$;

revoke execute on function public.take_hint() from public, anon, authenticated;
grant execute on function public.take_hint() to authenticated;
