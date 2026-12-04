-- =====================================================================
-- MySewa migration 11: map location (pin) for each home
-- Run once in Supabase SQL Editor (safe to re-run).
--   * latitude / longitude are optional (older listings may have none)
--   * both must be given together, and the pin must be inside Malaysia
--   * postcode and state make the address clearer
-- =====================================================================

alter table public.properties
  add column if not exists latitude  double precision,
  add column if not exists longitude double precision,
  add column if not exists postcode  text,
  add column if not exists state     text;

alter table public.properties drop constraint if exists properties_location_check;
alter table public.properties add constraint properties_location_check check (
  (latitude is null and longitude is null)
  or (latitude is not null and longitude is not null
      and latitude between 0.5 and 7.8 and longitude between 99.0 and 119.8)
);

alter table public.properties drop constraint if exists properties_postcode_check;
alter table public.properties add constraint properties_postcode_check check (postcode is null or postcode ~ '^[0-9]{5}$');

alter table public.properties drop constraint if exists properties_state_check;
alter table public.properties add constraint properties_state_check check (state is null or char_length(state) <= 40);

-- Landlords may set these when adding or editing their own homes
-- (row-level security already limits updates to the owner).
do $$
begin
  if exists (select 1 from information_schema.column_privileges
              where table_schema = 'public' and table_name = 'properties' and grantee = 'authenticated' and privilege_type = 'UPDATE') then
    execute 'grant insert (latitude, longitude, postcode, state), update (latitude, longitude, postcode, state) on public.properties to authenticated';
  end if;
end $$;

notify pgrst, 'reload schema';
