-- =====================================================================
-- MySewa migration 10: safe bookings + reviews only from real tenants
-- Run once in Supabase SQL Editor (safe to re-run).
--
-- Bookings
--   * the tenant only chooses the home, the move-in date and how many months;
--     rent, deposits, end date and total are filled in by the database from
--     the listing, so nobody can change the price
--   * move-in date must be today or later (within one year), 1-24 months
--   * cannot book your own home, a home under maintenance, or dates that
--     overlap another booking when all units are taken
--   * nobody can edit a booking directly; cancel_booking() lets the tenant
--     (before move-in) or the landlord cancel it
-- Reviews
--   * only someone who has stayed (booking not cancelled, move-in date passed)
--     can review a home, once per home
-- =====================================================================

-- ---------- bookings: fill in and check on insert ----------
create or replace function public.bookings_before_insert()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare
  p record;
  overlapping int;
begin
  if auth.uid() is null then
    return new;  -- admin / SQL Editor (no website login): trusted, no checks
  end if;

  select * into p from public.properties where id = new.property_id;
  if not found then
    raise exception 'This home no longer exists.' using errcode = 'P0001';
  end if;
  if p.landlord_id is null then
    raise exception 'This sample listing cannot be booked.' using errcode = 'P0001';
  end if;
  if p.landlord_id = auth.uid() then
    raise exception 'You cannot book your own home.' using errcode = 'P0001';
  end if;
  if p.status = 'Maintenance' then
    raise exception 'This home is under maintenance and cannot be booked now.' using errcode = 'P0001';
  end if;

  if new.start_date is null or new.start_date < current_date or new.start_date > current_date + 365 then
    raise exception 'Move-in date must be between today and one year from now.' using errcode = 'P0001';
  end if;
  if new.duration_months is null or new.duration_months < 1 or new.duration_months > 24 then
    raise exception 'You can book from 1 to 24 months.' using errcode = 'P0001';
  end if;

  new.tenant_id        := auth.uid();
  new.end_date         := (new.start_date + make_interval(months => new.duration_months))::date - 1;
  new.rent             := p.monthly_rent;
  new.first_month_rent := p.monthly_rent;
  new.deposit_amount   := p.security_deposit;
  new.utility_deposit  := p.utility_deposit;
  new.total_payment    := p.monthly_rent + p.security_deposit + p.utility_deposit;
  new.status           := 'Scheduled';
  new.escrow_status    := 'Pending';
  new.rating           := null;
  new.review_text      := null;
  new.created_at       := now();

  -- Are all units already taken for any part of these dates?
  select count(*) into overlapping from public.bookings b
   where b.property_id = new.property_id
     and b.status <> 'Cancelled'
     and b.start_date <= new.end_date
     and b.end_date >= new.start_date;
  if overlapping >= greatest(p.total_units, 1) then
    raise exception 'This home is already booked for some of those dates. Please choose another move-in date.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.bookings b
              where b.property_id = new.property_id and b.tenant_id = auth.uid()
                and b.status <> 'Cancelled' and b.start_date <= new.end_date and b.end_date >= new.start_date) then
    raise exception 'You already have a booking for this home on those dates.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_bookings_before_insert on public.bookings;
create trigger trg_bookings_before_insert before insert on public.bookings
  for each row execute function public.bookings_before_insert();

-- Nobody edits bookings directly any more (only through cancel_booking)
drop policy if exists bookings_update on public.bookings;
revoke update, delete on public.bookings from authenticated, anon;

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
  update public.bookings set status = 'Cancelled', escrow_status = 'Refunded', refund_date = current_date where id = p_booking;
  return 'cancelled';
end;
$$;

revoke all on function public.cancel_booking(uuid) from public, anon;
grant execute on function public.cancel_booking(uuid) to authenticated;

-- ---------- reviews only from people who stayed ----------
create or replace function public.reviews_before_insert()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  if auth.uid() is null then
    return new;  -- admin / SQL Editor: trusted
  end if;
  new.user_id := auth.uid();
  if not exists (select 1 from public.bookings
                  where property_id = new.property_id and tenant_id = auth.uid()
                    and status <> 'Cancelled' and start_date <= current_date) then
    raise exception 'Only tenants who have stayed in this home can review it.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.reviews where property_id = new.property_id and user_id = auth.uid()) then
    raise exception 'You have already reviewed this home.' using errcode = 'P0001';
  end if;
  new.comment := nullif(trim(new.comment), '');
  new.created_at := now();
  return new;
end;
$$;

drop trigger if exists trg_reviews_before_insert on public.reviews;
create trigger trg_reviews_before_insert before insert on public.reviews
  for each row execute function public.reviews_before_insert();
