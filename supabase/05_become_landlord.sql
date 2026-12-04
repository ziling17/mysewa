-- =====================================================================
-- MySewa migration 05: a tenant can upgrade their own account to landlord
-- Run once in Supabase SQL Editor (safe to re-run).
--
-- Rules (checked in the database, not only in the website):
--   * only the signed-in user can upgrade their own account
--   * only tenant -> landlord (never the other way, never to any other role)
--   * a phone number must be on the profile, so tenants can contact them
-- Users still cannot change their role with a normal UPDATE.
-- =====================================================================

-- 1. The role-protection trigger now lets become_landlord() through
create or replace function public.protect_user_fields()
returns trigger language plpgsql as $$
begin
  if auth.uid() is not null and auth.uid() = old.id then
    if coalesce(current_setting('mysewa.allow_role_upgrade', true), '') <> 'on' then
      new.role := old.role;
    end if;
    new.is_superhost := old.is_superhost;
    new.email := old.email;
  end if;
  return new;
end;
$$;

-- 2. The upgrade itself
create or replace function public.become_landlord()
returns text
language plpgsql
security definer set search_path = public
as $$
declare
  uid uuid := auth.uid();
  current_role_value text;
  current_phone text;
begin
  if uid is null then
    raise exception 'Please log in first.' using errcode = '28000';
  end if;

  select role, phone into current_role_value, current_phone from public.users where id = uid;
  if not found then
    raise exception 'Account not found.' using errcode = 'P0002';
  end if;
  if current_role_value = 'landlord' then
    return 'already_landlord';
  end if;
  if coalesce(trim(current_phone), '') = '' then
    raise exception 'Please add a phone number to your profile first.' using errcode = 'P0001';
  end if;

  perform set_config('mysewa.allow_role_upgrade', 'on', true);  -- only for this transaction
  update public.users set role = 'landlord' where id = uid and role = 'tenant';
  perform set_config('mysewa.allow_role_upgrade', 'off', true);
  return 'upgraded';
end;
$$;

revoke all on function public.become_landlord() from public, anon;
grant execute on function public.become_landlord() to authenticated;
