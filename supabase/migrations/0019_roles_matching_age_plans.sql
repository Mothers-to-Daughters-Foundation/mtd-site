-- Join codes for mentors, the mentor matching switch, and age-based plans.
--
-- 1. join_codes.role: an admin makes a code for a mentee or a mentor. The
--    account created with it gets that role. redeem_join_code now returns the
--    code's id and role.
-- 2. user_profiles.available_for_matching: a mentor who is switched off is a
--    "legacy member". She stays in the system but is not offered new matches.
-- 3. plans.audience / min_age / max_age: which plans a member can choose,
--    from her role and her age at sign-up. Adds the membership plans from the
--    November 2026 playbook (standard rates from December 1, 2026).
-- 4. Mentors and admins made before this change never went through
--    onboarding; mark them done so they are not sent there now.
--
-- Apply in Supabase after 0018 (idempotent).

-- 1. Code roles ------------------------------------------------------------
alter table public.join_codes
  add column if not exists role text not null default 'mentee';

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'join_codes_role_check'
  ) then
    alter table public.join_codes
      add constraint join_codes_role_check check (role in ('mentee', 'mentor'));
  end if;
end $$;

drop function if exists public.redeem_join_code(text);

create function public.redeem_join_code(p_code text)
returns table (code_id uuid, code_role text)
language plpgsql
security definer
set search_path = public
as $$
begin
  return query
  update public.join_codes j
     set uses = j.uses + 1
   where regexp_replace(upper(j.code), '[^A-Z0-9]', '', 'g')
         = regexp_replace(upper(coalesce(p_code, '')), '[^A-Z0-9]', '', 'g')
     and j.revoked_at is null
     and (j.expires_at is null or j.expires_at > now())
     and (j.max_uses is null or j.uses < j.max_uses)
  returning j.id, j.role;
end;
$$;

revoke all on function public.redeem_join_code(text) from public, anon, authenticated;
grant execute on function public.redeem_join_code(text) to service_role;

-- 2. Mentor matching switch ------------------------------------------------
alter table public.user_profiles
  add column if not exists available_for_matching boolean not null default true;

-- 3. Age-based plans -------------------------------------------------------
alter table public.plans
  add column if not exists audience text,
  add column if not exists min_age int,
  add column if not exists max_age int;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'plans_audience_check'
  ) then
    alter table public.plans
      add constraint plans_audience_check
      check (audience is null or audience in ('mentee', 'mentor'));
  end if;
end $$;

-- Prices are in cents. monthly_price 0 means the plan is annual only.
insert into public.plans
  (name, slug, description, monthly_price, yearly_price, mentor_limit,
   resource_access, priority_support, is_active, audience, min_age, max_age)
select v.name, v.slug, v.description, v.monthly_price, v.yearly_price, 1,
       true, v.priority_support, true, v.audience, v.min_age, v.max_age
from (values
  ('Mentee, ages 18 to 29', 'mentee-18-29',
   'For women ages 18 to 29. Annual membership is the best value; monthly is the flexible option.',
   3000, 30000, false, 'mentee', 18, 29),
  ('Mentee, ages 30 to 39', 'mentee-30-39',
   'For women ages 30 to 39. Annual membership is the best value; monthly is the flexible option.',
   6000, 60000, false, 'mentee', 30, 39),
  ('Mentor', 'mentor',
   'Join a leadership community: peer relationships, advisory opportunities, member programming and visibility.',
   10000, 100000, false, 'mentor', null::int, null::int),
  ('Legacy Patron Mentor', 'legacy-patron-mentor',
   'Mentor membership, the Patron Legacy Walk experience, a front-row seat and a year of membership for one approved woman ages 18 to 29. Annual only.',
   0, 200000, true, 'mentor', null::int, null::int)
) as v(name, slug, description, monthly_price, yearly_price, priority_support, audience, min_age, max_age)
where not exists (select 1 from public.plans p where p.slug = v.slug);

-- 4. Existing mentors and admins skip onboarding ---------------------------
update public.user_profiles
   set onboarding_completed = true
 where role in ('mentor', 'admin')
   and onboarding_completed = false
   and join_code_id is null; -- made by an admin, not signed up with a code
