-- =====================================================================
-- MySewa migration 12: show booked dates on the booking calendar
-- Run once in Supabase SQL Editor (safe to re-run).
--   * get_booked_dates(home) returns only date ranges of active bookings
--     (no tenant names or prices), plus how many units the home has,
--     so the calendar can grey out days that are fully booked.
-- =====================================================================

create or replace function public.get_booked_dates(p_property uuid)
returns table (start_date date, end_date date, total_units int)
language sql
stable
security definer set search_path = public
as $$
  select b.start_date, b.end_date, greatest(p.total_units, 1)
    from public.bookings b
    join public.properties p on p.id = b.property_id
   where b.property_id = p_property
     and b.status <> 'Cancelled'
     and b.end_date >= current_date
   order by b.start_date
   limit 500;
$$;

revoke all on function public.get_booked_dates(uuid) from public;
grant execute on function public.get_booked_dates(uuid) to anon, authenticated;

notify pgrst, 'reload schema';
