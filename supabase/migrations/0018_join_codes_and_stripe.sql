-- Join codes (sign-up by invitation) and Stripe billing.
--
-- 1. join_codes: an admin generates a code; a new member needs a valid code to
--    create an account. A code can have a use limit, an expiry date, and can
--    be revoked. user_profiles.join_code_id records which code each member
--    used. The table is read and written only by the server (service role),
--    so RLS is on with no policies.
--
-- 2. Stripe: memberships are paid through Stripe Checkout. The site keeps the
--    Stripe customer on the profile and the Stripe subscription on our
--    subscription row, so Stripe's webhooks can find the member.
--
-- Apply in Supabase (idempotent).

create table if not exists public.join_codes (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  label text,
  max_uses int check (max_uses is null or max_uses > 0),
  uses int not null default 0,
  expires_at timestamptz,
  revoked_at timestamptz,
  created_by uuid references public.user_profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.join_codes enable row level security;
revoke all on public.join_codes from anon, authenticated;

alter table public.user_profiles
  add column if not exists join_code_id uuid references public.join_codes(id) on delete set null;

-- Use up one place on a code, if it is still valid. Returns the code's id, or
-- null when the code is unknown, revoked, expired or used up. Codes compare
-- without case, spaces or dashes ("abcd efgh" matches "ABCD-EFGH").
-- Skipped when 0019 has already replaced it with the version that also
-- returns the code's role, so running this file again is safe.
do $do$
begin
  if not exists (
    select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'redeem_join_code'
  ) then
    execute $fn$
create or replace function public.redeem_join_code(p_code text)
returns uuid
language plpgsql
security definer
set search_path = public
as $body$
declare
  redeemed uuid;
begin
  update public.join_codes
     set uses = uses + 1
   where regexp_replace(upper(code), '[^A-Z0-9]', '', 'g')
         = regexp_replace(upper(coalesce(p_code, '')), '[^A-Z0-9]', '', 'g')
     and revoked_at is null
     and (expires_at is null or expires_at > now())
     and (max_uses is null or uses < max_uses)
  returning id into redeemed;
  return redeemed;
end;
$body$;
    $fn$;
  end if;
end
$do$;

-- Give a place back when sign-up fails after the code was redeemed.
create or replace function public.release_join_code(p_id uuid)
returns void
language sql
security definer
set search_path = public
as $$
  update public.join_codes set uses = greatest(uses - 1, 0) where id = p_id;
$$;

revoke all on function public.redeem_join_code(text) from public, anon, authenticated;
revoke all on function public.release_join_code(uuid) from public, anon, authenticated;
grant execute on function public.redeem_join_code(text) to service_role;
grant execute on function public.release_join_code(uuid) to service_role;

alter table public.user_profiles
  add column if not exists stripe_customer_id text;

alter table public.subscriptions
  add column if not exists stripe_subscription_id text;

create unique index if not exists subscriptions_stripe_subscription_id_key
  on public.subscriptions (stripe_subscription_id)
  where stripe_subscription_id is not null;
