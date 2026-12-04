-- =====================================================================
-- MySewa migration 14: MySewa holds the security deposit (simulated escrow)
-- Run once in Supabase SQL Editor (safe to re-run). Needs migrations 10 and 13.
--
-- Money flow (demo, no real money):
--   book_home()      tenant books and pays the security deposit to MySewa -> 'Held'
--   at move-in       first month rent + utility deposit are paid to the landlord directly
--   cancel_booking() tenant cancels: 'Refunded' (refund rule) or 'Forfeited' (keep rule);
--                    landlord cancels: always 'Refunded'
--   release_deposit() after the stay ends: landlord returns it ('Released'),
--                    or the tenant can claim it if the landlord has not acted within 14 days
-- Escrow status meaning:
--   Held = MySewa holds it, Released/Refunded = back to the tenant, Forfeited = paid to the landlord
-- =====================================================================

alter table public.bookings add column if not exists deposit_paid_at timestamptz;
alter table public.bookings add column if not exists deposit_settled_at timestamptz;

-- Bookings are now made only through book_home() (which also takes the deposit)
revoke insert on public.bookings from authenticated, anon;

-- ---------- book and pay the deposit in one step ----------
create or replace function public.book_home(p_property uuid, p_start date, p_months int)
returns uuid
language plpgsql
security definer set search_path = public
as $$
declare new_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Please log in to book.' using errcode = 'P0001';
  end if;
  -- The booking trigger (migration 10/13) checks dates, overlap, own home and fills the prices
  insert into public.bookings (property_id, start_date, duration_months, end_date, rent)
  values (p_property, p_start, p_months, p_start, 0)
  returning id into new_id;

  -- Simulated payment of the security deposit: MySewa now holds it
  update public.bookings set escrow_status = 'Held', deposit_paid_at = now() where id = new_id;
  return new_id;
end;
$$;

revoke all on function public.book_home(uuid, date, int) from public, anon;
grant execute on function public.book_home(uuid, date, int) to authenticated;

-- ---------- cancel (same rules as migration 13, plus settled time) ----------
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

  if not is_owner and not b.deposit_refundable then
    update public.bookings set status = 'Cancelled', escrow_status = 'Forfeited', refund_date = null, deposit_settled_at = now() where id = p_booking;
    return 'cancelled_no_refund';
  end if;
  update public.bookings set status = 'Cancelled', escrow_status = 'Refunded', refund_date = current_date, deposit_settled_at = now() where id = p_booking;
  return 'cancelled';
end;
$$;

revoke all on function public.cancel_booking(uuid) from public, anon;
grant execute on function public.cancel_booking(uuid) to authenticated;

-- ---------- return the deposit after the stay ----------
create or replace function public.release_deposit(p_booking uuid)
returns text
language plpgsql
security definer set search_path = public
as $$
declare b record;
begin
  select bk.*, pr.landlord_id into b
    from public.bookings bk join public.properties pr on pr.id = bk.property_id
   where bk.id = p_booking;
  if not found then
    raise exception 'Booking not found.' using errcode = 'P0001';
  end if;
  if b.escrow_status <> 'Held' then
    raise exception 'This deposit is not held by MySewa.' using errcode = 'P0001';
  end if;
  if b.status = 'Cancelled' or b.end_date >= current_date then
    raise exception 'The deposit can be returned only after the stay has ended.' using errcode = 'P0001';
  end if;

  if b.landlord_id = auth.uid() then
    null; -- the landlord confirms the home is fine
  elsif b.tenant_id = auth.uid() then
    if b.end_date + 14 > current_date then
      raise exception 'You can claim your deposit 14 days after your stay ends if the landlord has not returned it.' using errcode = 'P0001';
    end if;
  else
    raise exception 'You cannot change this booking.' using errcode = 'P0001';
  end if;

  update public.bookings set escrow_status = 'Released', status = 'Completed', deposit_settled_at = now() where id = p_booking;
  return 'released';
end;
$$;

revoke all on function public.release_deposit(uuid) from public, anon;
grant execute on function public.release_deposit(uuid) to authenticated;

notify pgrst, 'reload schema';
