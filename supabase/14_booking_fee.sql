-- =====================================================================
-- MySewa migration 14: optional booking fee (simulated payment)
-- Run once in Supabase SQL Editor (safe to re-run). Needs migrations 10 and 13.
--
--   * Each landlord chooses a booking fee for a home: RM 0 (no fee) up to one month rent.
--   * book_home(): the tenant books and pays the fee (demo payment). MySewa holds it.
--   * On the move-in day the fee goes back to the tenant automatically ('Returned').
--   * Tenant cancels -> the fee goes to the landlord ('To landlord'), so nobody books
--     homes for nothing. Landlord cancels -> always back to the tenant.
--   * MySewa does not handle the security deposit or rent: those are paid to the landlord.
-- =====================================================================

alter table public.properties add column if not exists booking_fee numeric(10,2) not null default 0;
alter table public.properties drop constraint if exists properties_booking_fee_check;
alter table public.properties add constraint properties_booking_fee_check
  check (booking_fee >= 0 and booking_fee <= greatest(monthly_rent, 0));

alter table public.bookings add column if not exists booking_fee numeric(10,2) not null default 0;
alter table public.bookings add column if not exists fee_status text not null default 'None';
alter table public.bookings add column if not exists fee_paid_at timestamptz;
alter table public.bookings add column if not exists fee_settled_at timestamptz;
alter table public.bookings drop constraint if exists bookings_fee_status_check;
alter table public.bookings add constraint bookings_fee_status_check
  check (fee_status in ('None', 'Held', 'Returned', 'To landlord'));

-- Landlords may set the fee on their own homes (row-level security limits rows to the owner)
do $$
begin
  if exists (select 1 from information_schema.column_privileges
              where table_schema = 'public' and table_name = 'properties' and grantee = 'authenticated' and privilege_type = 'UPDATE') then
    execute 'grant insert (booking_fee), update (booking_fee) on public.properties to authenticated';
  end if;
end $$;

-- Bookings are made only through book_home() (which also takes the fee)
revoke insert on public.bookings from authenticated, anon;

-- ---------- book (and pay the booking fee) ----------
create or replace function public.book_home(p_property uuid, p_start date, p_months int)
returns uuid
language plpgsql
security definer set search_path = public
as $$
declare new_id uuid; fee numeric;
begin
  if auth.uid() is null then
    raise exception 'Please log in to book.' using errcode = 'P0001';
  end if;
  -- The booking trigger checks dates, overlap and own home, and fills in the prices
  insert into public.bookings (property_id, start_date, duration_months, end_date, rent)
  values (p_property, p_start, p_months, p_start, 0)
  returning id into new_id;

  select coalesce(booking_fee, 0) into fee from public.properties where id = p_property;
  update public.bookings
     set booking_fee = fee,
         fee_status  = case when fee > 0 then 'Held' else 'None' end,  -- demo payment succeeded
         fee_paid_at = case when fee > 0 then now() end
   where id = new_id;
  return new_id;
end;
$$;

revoke all on function public.book_home(uuid, date, int) from public, anon;
grant execute on function public.book_home(uuid, date, int) to authenticated;

-- ---------- return fees of tenants who moved in as agreed ----------
-- Called when My Rentals or Manage properties opens (no scheduler needed).
create or replace function public.settle_booking_fees()
returns int
language sql
security definer set search_path = public
as $$
  with done as (
    update public.bookings
       set fee_status = 'Returned', fee_settled_at = now()
     where fee_status = 'Held' and status <> 'Cancelled' and start_date <= current_date
    returning 1
  )
  select count(*)::int from done;
$$;

revoke all on function public.settle_booking_fees() from public, anon;
grant execute on function public.settle_booking_fees() to authenticated;

-- ---------- cancel ----------
create or replace function public.cancel_booking(p_booking uuid)
returns text
language plpgsql
security definer set search_path = public
as $$
declare b record; is_owner boolean;
begin
  select bk.*, pr.landlord_id into b
    from public.bookings bk join public.properties pr on pr.id = bk.property_id
   where bk.id = p_booking;
  if not found then
    raise exception 'Booking not found.' using errcode = 'P0001';
  end if;
  is_owner := b.landlord_id = auth.uid();
  if not is_owner and b.tenant_id is distinct from auth.uid() then
    raise exception 'You cannot change this booking.' using errcode = 'P0001';
  end if;
  if b.status = 'Cancelled' then
    return 'already_cancelled';
  end if;
  if not is_owner and b.start_date <= current_date then
    raise exception 'You can only cancel before your move-in date. Please message the landlord.' using errcode = 'P0001';
  end if;
  if b.end_date < current_date then
    raise exception 'This stay has already ended.' using errcode = 'P0001';
  end if;

  update public.bookings
     set status = 'Cancelled',
         fee_status = case when fee_status <> 'Held' then fee_status
                           when is_owner then 'Returned'        -- landlord cancels: tenant gets it back
                           else 'To landlord' end,              -- tenant cancels: fee goes to the landlord
         fee_settled_at = case when fee_status = 'Held' then now() else fee_settled_at end
   where id = p_booking;
  return case when not is_owner and b.fee_status = 'Held' then 'cancelled_fee_to_landlord' else 'cancelled' end;
end;
$$;

revoke all on function public.cancel_booking(uuid) from public, anon;
grant execute on function public.cancel_booking(uuid) to authenticated;

notify pgrst, 'reload schema';
