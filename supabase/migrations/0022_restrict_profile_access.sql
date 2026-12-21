-- 0022: keep private profile fields private.
--
-- 1. Members can read only their own profile row. Matched mentors used to be
--    able to read their mentee's whole row through the API, onboarding answers
--    included. The app now shows a mentor only the approved fields (name, bio,
--    city and contact details), which the server reads for them.
-- 2. Members can't change protected fields on their own row (role, age,
--    account status, free access, join code, Stripe id) by calling the API
--    directly. The server sets those.
-- 3. Profile rows are created only by the server, at sign-up.
--
-- Safe to run more than once.

begin;

-- 1. Read access: drop every policy that lets a signed-in member read profile
--    rows, except "read my own row" and the admin policy.
do $$
declare
  p record;
begin
  for p in
    select policyname
    from pg_policies
    where schemaname = 'public'
      and tablename = 'user_profiles'
      and cmd in ('SELECT', 'ALL')
      and policyname not in ('user_reads_own_profile', 'Admin can manage everyone')
  loop
    execute format('drop policy %I on public.user_profiles', p.policyname);
    raise notice 'Dropped read policy on user_profiles: %', p.policyname;
  end loop;
end $$;

-- Make sure the two kept policies exist.
do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'user_profiles' and policyname = 'user_reads_own_profile'
  ) then
    create policy "user_reads_own_profile" on public.user_profiles
      for select to authenticated using ((select auth.uid()) = id);
  end if;
end $$;

-- 3. No inserts from the browser; /api/auth/register creates the row.
drop policy if exists "Users can insert only themselves" on public.user_profiles;

-- 2. Protected columns. The trigger only checks requests made with a member's
--    sign-in (the browser). The server's service key and the SQL editor are
--    not affected, and admins can still change these fields.
create or replace function public.guard_profile_columns()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  locked text[] := array[
    'id', 'role', 'birth_year', 'age_confirmed_at', 'onboarding_completed',
    'deactivated_at', 'deactivated_reason', 'free_until', 'join_code_id',
    'stripe_customer_id', 'created_at'
  ];
  col text;
  before_row jsonb := to_jsonb(old);
  after_row jsonb := to_jsonb(new);
begin
  if coalesce(auth.role(), '') <> 'authenticated' then
    return new;
  end if;
  if public.get_user_role() = 'admin' then
    return new;
  end if;
  foreach col in array locked loop
    if (before_row -> col) is distinct from (after_row -> col) then
      raise exception 'The % field can only be changed by the M2D team', col
        using errcode = '42501';
    end if;
  end loop;
  return new;
end;
$$;

revoke all on function public.guard_profile_columns() from public, anon, authenticated;

drop trigger if exists guard_profile_columns on public.user_profiles;
create trigger guard_profile_columns
  before update on public.user_profiles
  for each row execute function public.guard_profile_columns();

commit;
