-- =====================================================================
-- MySewa migration 06: delete my account / stop being a landlord
-- Run once in Supabase SQL Editor (safe to re-run). Needs migration 05.
-- =====================================================================

-- ---------------------------------------------------------------------
-- delete_my_account(): the signed-in user deletes their own account.
--   * refused while they have an active or upcoming booking / lease
--     (as a tenant, or on one of their own listings as a landlord)
--   * their listings are deleted
--   * their name / email / phone are removed from lease records
--   * reviews and booking records stay for the other party, but no longer
--     point to the person (user_id / tenant_id become NULL)
--   * deleting the login (auth.users) also deletes the profile and saved homes
-- The website checks the password again before calling this.
-- ---------------------------------------------------------------------
create or replace function public.delete_my_account()
returns text
language plpgsql
security definer set search_path = public
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'Please log in first.' using errcode = '28000';
  end if;

  if exists (select 1 from public.bookings
             where tenant_id = uid and status in ('Active', 'Scheduled')) then
    raise exception 'You still have an active or upcoming booking. Please finish or cancel it first.' using errcode = 'P0001';
  end if;

  if exists (select 1 from public.leases
             where tenant_id = uid and status = 'Active') then
    raise exception 'You still have an active lease as a tenant.' using errcode = 'P0001';
  end if;

  if exists (select 1 from public.bookings b join public.properties p on p.id = b.property_id
             where p.landlord_id = uid and b.status in ('Active', 'Scheduled'))
     or exists (select 1 from public.leases l join public.properties p on p.id = l.property_id
             where p.landlord_id = uid and l.status = 'Active') then
    raise exception 'One of your listings has an active booking or lease. Please end it before deleting your account.' using errcode = 'P0001';
  end if;

  -- Remove personal contact details the landlord side kept about this tenant
  update public.leases
     set tenant_name = null, tenant_email = null, tenant_phone = null
   where tenant_id = uid;

  -- A deleted landlord's listings should not stay online
  delete from public.properties where landlord_id = uid;

  -- Deleting the login cascades to public.users and saved_listings;
  -- reviews.user_id, bookings.tenant_id, leases.tenant_id, payments.tenant_id become NULL.
  delete from auth.users where id = uid;
  return 'deleted';
end;
$$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- ---------------------------------------------------------------------
-- stop_being_landlord(): landlord -> tenant, only when they have no listings.
-- ---------------------------------------------------------------------
create or replace function public.stop_being_landlord()
returns text
language plpgsql
security definer set search_path = public
as $$
declare
  uid uuid := auth.uid();
  current_role_value text;
begin
  if uid is null then
    raise exception 'Please log in first.' using errcode = '28000';
  end if;

  select role into current_role_value from public.users where id = uid;
  if current_role_value is distinct from 'landlord' then
    return 'already_tenant';
  end if;

  if exists (select 1 from public.properties where landlord_id = uid) then
    raise exception 'Please delete all your listings first.' using errcode = 'P0001';
  end if;

  perform set_config('mysewa.allow_role_upgrade', 'on', true);
  update public.users set role = 'tenant' where id = uid and role = 'landlord';
  perform set_config('mysewa.allow_role_upgrade', 'off', true);
  return 'downgraded';
end;
$$;

revoke all on function public.stop_being_landlord() from public, anon;
grant execute on function public.stop_being_landlord() to authenticated;
