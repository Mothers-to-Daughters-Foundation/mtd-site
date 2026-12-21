-- Free access that ends with the join code, and memberships granted by admins.
--
-- 1. user_profiles.free_until: a member who signs up without paying keeps
--    free access until this time. It is copied from their join code's expiry
--    when they register (null = the code never expires, so neither does free
--    access). Once it passes and they have no current membership, the app
--    deactivates the account.
--
-- 2. user_profiles.deactivated_reason: why an account was deactivated
--    ('admin' or 'free_expired'), so the admin Users page can say so.
--
-- 3. subscriptions.granted_by / granted_at: set when an admin gives a member a
--    membership by hand. expires_at is the end of the grant (null = no end).
--
-- Apply in Supabase after 0019 (idempotent).

alter table public.user_profiles
  add column if not exists free_until timestamptz,
  add column if not exists deactivated_reason text;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'user_profiles_deactivated_reason_check'
  ) then
    alter table public.user_profiles
      add constraint user_profiles_deactivated_reason_check
      check (deactivated_reason is null or deactivated_reason in ('admin', 'free_expired'));
  end if;
end $$;

-- Accounts already deactivated were deactivated by an admin.
update public.user_profiles
  set deactivated_reason = 'admin'
  where deactivated_at is not null and deactivated_reason is null;

alter table public.subscriptions
  add column if not exists granted_by uuid references public.user_profiles(id) on delete set null,
  add column if not exists granted_at timestamptz;

create index if not exists subscriptions_granted_by_idx on public.subscriptions (granted_by);

-- Members who already joined with a code get that code's expiry as their
-- free-access end. Only rows not yet set, so a rerun changes nothing.
update public.user_profiles p
  set free_until = j.expires_at
  from public.join_codes j
  where p.join_code_id = j.id
    and p.free_until is null
    and j.expires_at is not null
    and p.role in ('mentee', 'mentor');
