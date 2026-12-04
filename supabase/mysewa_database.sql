-- =====================================================================
-- MySewa database (Supabase / PostgreSQL)
-- Matches src/lib/database.types.ts column-for-column.
-- How to run: Supabase dashboard > SQL Editor > New query > paste all > Run.
-- Safe to re-run: tables use IF NOT EXISTS, policies are dropped first.
-- =====================================================================

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------
-- 1. TABLES
-- ---------------------------------------------------------------------

-- Profile for every account. id = the Supabase Auth user id.
create table if not exists public.users (
  id            uuid primary key references auth.users (id) on delete cascade,
  email         text not null unique,
  name          text not null check (char_length(name) between 1 and 100),
  role          text not null default 'tenant' check (role in ('tenant', 'landlord')),
  avatar_url    text,
  phone         text check (phone is null or phone ~ '^[0-9+\- ]{7,20}$'),
  joined_at     timestamptz not null default now(),
  is_superhost  boolean not null default false,
  description   text
);

create table if not exists public.properties (
  id                uuid primary key default gen_random_uuid(),
  landlord_id       uuid references public.users (id) on delete set null,
  name              text not null check (char_length(name) between 1 and 150),
  unit              text,
  description       text,
  about             text[],
  address           text,
  neighborhood      text,
  city              text not null,
  monthly_rent      numeric(10,2) not null check (monthly_rent >= 0),
  security_deposit  numeric(10,2) not null default 0 check (security_deposit >= 0),
  utility_deposit   numeric(10,2) not null default 0 check (utility_deposit >= 0),
  bedrooms          int not null default 0 check (bedrooms >= 0),
  bathrooms         int not null default 0 check (bathrooms >= 0),
  sqft              int check (sqft is null or sqft > 0),
  property_type     text check (property_type in ('Condominium','Landed House','Apartment','Studio','Townhouse','Duplex')),
  furnishing        text check (furnishing in ('Fully','Partially','Unfurnished')),
  status            text not null default 'Vacant' check (status in ('Vacant','Occupied','Maintenance')),
  is_verified       boolean not null default false,
  sdg_aligned       boolean not null default false,
  transit_friendly  boolean not null default false,
  stability_score   int check (stability_score between 0 and 100),
  rating            numeric(2,1) check (rating between 0 and 5),
  reviews_count     int not null default 0,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

create table if not exists public.property_images (
  id           uuid primary key default gen_random_uuid(),
  property_id  uuid not null references public.properties (id) on delete cascade,
  image_url    text not null,
  sort_order   int not null default 0
);

create table if not exists public.amenities (
  id         uuid primary key default gen_random_uuid(),
  name       text not null unique,
  icon_name  text,
  category   text
);

-- Many-to-many: properties <-> amenities
create table if not exists public.property_amenities (
  property_id  uuid not null references public.properties (id) on delete cascade,
  amenity_id   uuid not null references public.amenities (id) on delete cascade,
  primary key (property_id, amenity_id)
);

create table if not exists public.property_not_included (
  id           uuid primary key default gen_random_uuid(),
  property_id  uuid not null references public.properties (id) on delete cascade,
  name         text not null,
  icon_name    text
);

-- One-to-one with properties
create table if not exists public.property_stability_breakdown (
  property_id          uuid primary key references public.properties (id) on delete cascade,
  landlord_rating      int check (landlord_rating between 0 and 100),
  legal_compliance     int check (legal_compliance between 0 and 100),
  deposit_safety       int check (deposit_safety between 0 and 100),
  maintenance_score    int check (maintenance_score between 0 and 100),
  neighborhood_safety  int check (neighborhood_safety between 0 and 100)
);

-- One-to-one with properties
create table if not exists public.property_category_ratings (
  property_id    uuid primary key references public.properties (id) on delete cascade,
  cleanliness    numeric(2,1) check (cleanliness between 0 and 5),
  accuracy       numeric(2,1) check (accuracy between 0 and 5),
  communication  numeric(2,1) check (communication between 0 and 5),
  check_in       numeric(2,1) check (check_in between 0 and 5),
  location       numeric(2,1) check (location between 0 and 5),
  value          numeric(2,1) check (value between 0 and 5)
);

create table if not exists public.property_nearby_sites (
  id           uuid primary key default gen_random_uuid(),
  property_id  uuid not null references public.properties (id) on delete cascade,
  site_name    text not null
);

create table if not exists public.leases (
  id              uuid primary key default gen_random_uuid(),
  property_id     uuid not null references public.properties (id) on delete cascade,
  tenant_id       uuid references public.users (id) on delete set null,
  tenant_name     text,
  tenant_email    text,
  tenant_phone    text,
  start_date      date not null,
  end_date        date not null,
  deposit_amount  numeric(10,2) check (deposit_amount >= 0),
  auto_renew      boolean not null default false,
  status          text not null default 'Active' check (status in ('Active','Expired','Terminated')),
  check (end_date > start_date)
);

create table if not exists public.bookings (
  id                  uuid primary key default gen_random_uuid(),
  property_id         uuid not null references public.properties (id) on delete cascade,
  tenant_id           uuid references public.users (id) on delete set null,
  start_date          date not null,
  end_date            date not null,
  duration_months     int check (duration_months > 0),
  rent                numeric(10,2) not null check (rent >= 0),
  deposit_amount      numeric(10,2) not null default 0 check (deposit_amount >= 0),
  first_month_rent    numeric(10,2) check (first_month_rent >= 0),
  utility_deposit     numeric(10,2) not null default 0 check (utility_deposit >= 0),
  total_payment       numeric(10,2) check (total_payment >= 0),
  status              text not null default 'Scheduled' check (status in ('Active','Completed','Cancelled','Scheduled')),
  escrow_status       text not null default 'Pending' check (escrow_status in ('Held','Released','Refunded','Pending')),
  escrow_verified_id  text,
  refund_date         date,
  rating              int check (rating between 1 and 5),
  review_text         text,
  review_date         date,
  created_at          timestamptz not null default now(),
  check (end_date > start_date)
);

create table if not exists public.maintenance_issues (
  id           uuid primary key default gen_random_uuid(),
  property_id  uuid not null references public.properties (id) on delete cascade,
  title        text not null,
  status       text not null default 'Pending' check (status in ('Pending','In Progress','Resolved')),
  priority     text not null default 'Medium' check (priority in ('Low','Medium','High')),
  date         date not null default current_date
);

create table if not exists public.payments (
  id              uuid primary key default gen_random_uuid(),
  property_id     uuid not null references public.properties (id) on delete cascade,
  booking_id      uuid references public.bookings (id) on delete set null,
  tenant_id       uuid references public.users (id) on delete set null,
  amount          numeric(10,2) not null check (amount >= 0),
  due_date        date not null,
  paid_date       date,
  status          text not null default 'Pending' check (status in ('Paid','Pending','Overdue')),
  payment_method  text,
  invoice_no      text not null unique default ('INV-' || to_char(now(), 'YYYYMMDD') || '-' || substr(gen_random_uuid()::text, 1, 6))
);

create table if not exists public.reviews (
  id             uuid primary key default gen_random_uuid(),
  property_id    uuid not null references public.properties (id) on delete cascade,
  user_id        uuid references public.users (id) on delete set null,
  stars          int not null check (stars between 1 and 5),
  comment        text check (comment is null or char_length(comment) <= 2000),
  stay_duration  text,
  created_at     timestamptz not null default now()
);

create table if not exists public.saved_listings (
  user_id      uuid not null references public.users (id) on delete cascade,
  property_id  uuid not null references public.properties (id) on delete cascade,
  saved_at     timestamptz not null default now(),
  primary key (user_id, property_id)
);

-- Contact form on a listing; visitors do not need an account.
create table if not exists public.inquiries (
  id           uuid primary key default gen_random_uuid(),
  property_id  uuid not null references public.properties (id) on delete cascade,
  name         text not null check (char_length(name) between 1 and 100),
  email        text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  message      text check (message is null or char_length(message) <= 2000),
  created_at   timestamptz not null default now()
);

-- Landlord dashboard fields (also in 02_landlord_fields.sql)
alter table public.properties add column if not exists total_units    int not null default 1 check (total_units >= 1);
alter table public.properties add column if not exists occupied_units int not null default 0 check (occupied_units >= 0);
alter table public.properties add column if not exists year_built     int check (year_built between 1900 and 2100);

-- Indexes on foreign keys used in filters
create index if not exists idx_properties_landlord on public.properties (landlord_id);
create index if not exists idx_bookings_tenant     on public.bookings (tenant_id);
create index if not exists idx_bookings_property   on public.bookings (property_id);
create index if not exists idx_leases_property     on public.leases (property_id);
create index if not exists idx_payments_tenant     on public.payments (tenant_id);
create index if not exists idx_payments_property   on public.payments (property_id);
create index if not exists idx_reviews_property    on public.reviews (property_id);
create index if not exists idx_inquiries_property  on public.inquiries (property_id);
create index if not exists idx_images_property     on public.property_images (property_id);

-- ---------------------------------------------------------------------
-- 2. FUNCTIONS AND TRIGGERS
-- ---------------------------------------------------------------------

-- Creates the public.users profile when someone signs up.
-- auth.ts passes { name, role } in options.data.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.users (id, email, name, role)
  values (
    new.id,
    new.email,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'name'), ''), split_part(new.email, '@', 1)),
    case when new.raw_user_meta_data ->> 'role' = 'landlord' then 'landlord' else 'tenant' end
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Keeps properties.updated_at current
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_properties_updated on public.properties;
create trigger trg_properties_updated
  before update on public.properties
  for each row execute function public.touch_updated_at();

-- Recalculates properties.rating / reviews_count after any review change.
-- Runs as definer so tenants do not need update rights on properties.
create or replace function public.refresh_property_rating()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare pid uuid := coalesce(new.property_id, old.property_id);
begin
  update public.properties p
     set rating        = (select round(avg(stars)::numeric, 1) from public.reviews r where r.property_id = pid),
         reviews_count = (select count(*) from public.reviews r where r.property_id = pid)
   where p.id = pid;
  return null;
end;
$$;

drop trigger if exists trg_reviews_rating on public.reviews;
create trigger trg_reviews_rating
  after insert or update or delete on public.reviews
  for each row execute function public.refresh_property_rating();

-- Stops a user from changing their own role or superhost flag
create or replace function public.protect_user_fields()
returns trigger language plpgsql as $$
begin
  if auth.uid() is not null and auth.uid() = old.id then
    new.role := old.role;
    new.is_superhost := old.is_superhost;
    new.email := old.email;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_users_protect on public.users;
create trigger trg_users_protect
  before update on public.users
  for each row execute function public.protect_user_fields();

-- Helper: is the signed-in user the landlord of this property?
create or replace function public.is_property_owner(pid uuid)
returns boolean
language sql stable
security definer set search_path = public
as $$
  select exists (select 1 from public.properties where id = pid and landlord_id = auth.uid());
$$;

-- ---------------------------------------------------------------------
-- 3. ROW LEVEL SECURITY (who can read / write which rows)
-- ---------------------------------------------------------------------

alter table public.users                        enable row level security;
alter table public.properties                   enable row level security;
alter table public.property_images              enable row level security;
alter table public.amenities                    enable row level security;
alter table public.property_amenities           enable row level security;
alter table public.property_not_included        enable row level security;
alter table public.property_stability_breakdown enable row level security;
alter table public.property_category_ratings    enable row level security;
alter table public.property_nearby_sites        enable row level security;
alter table public.leases                       enable row level security;
alter table public.bookings                     enable row level security;
alter table public.maintenance_issues           enable row level security;
alter table public.payments                     enable row level security;
alter table public.reviews                      enable row level security;
alter table public.saved_listings               enable row level security;
alter table public.inquiries                    enable row level security;

-- users: public profiles readable (landlord card, review authors); edit own only
drop policy if exists users_read   on public.users;
drop policy if exists users_update on public.users;
create policy users_read   on public.users for select using (true);
create policy users_update on public.users for update using (auth.uid() = id) with check (auth.uid() = id);

-- properties: anyone can browse; only landlords manage their own
drop policy if exists properties_read   on public.properties;
drop policy if exists properties_insert on public.properties;
drop policy if exists properties_update on public.properties;
drop policy if exists properties_delete on public.properties;
create policy properties_read   on public.properties for select using (true);
create policy properties_insert on public.properties for insert to authenticated
  with check (landlord_id = auth.uid() and exists (select 1 from public.users where id = auth.uid() and role = 'landlord'));
create policy properties_update on public.properties for update to authenticated
  using (landlord_id = auth.uid()) with check (landlord_id = auth.uid());
create policy properties_delete on public.properties for delete to authenticated
  using (landlord_id = auth.uid());

-- child tables of a property: readable by all, writable by the property owner
do $$
declare t text;
begin
  foreach t in array array['property_images','property_amenities','property_not_included',
                           'property_stability_breakdown','property_category_ratings','property_nearby_sites']
  loop
    execute format('drop policy if exists %1$s_read on public.%1$s', t);
    execute format('drop policy if exists %1$s_write on public.%1$s', t);
    execute format('create policy %1$s_read on public.%1$s for select using (true)', t);
    execute format('create policy %1$s_write on public.%1$s for all to authenticated
                      using (public.is_property_owner(property_id))
                      with check (public.is_property_owner(property_id))', t);
  end loop;
end $$;

-- amenities: lookup list, readable by all, signed-in users may add new ones
drop policy if exists amenities_read   on public.amenities;
drop policy if exists amenities_insert on public.amenities;
create policy amenities_read   on public.amenities for select using (true);
create policy amenities_insert on public.amenities for insert to authenticated with check (true);

-- bookings: tenant sees/creates own; landlord sees bookings on own properties
drop policy if exists bookings_read   on public.bookings;
drop policy if exists bookings_insert on public.bookings;
drop policy if exists bookings_update on public.bookings;
create policy bookings_read   on public.bookings for select to authenticated
  using (tenant_id = auth.uid() or public.is_property_owner(property_id));
create policy bookings_insert on public.bookings for insert to authenticated
  with check (tenant_id = auth.uid());
create policy bookings_update on public.bookings for update to authenticated
  using (tenant_id = auth.uid() or public.is_property_owner(property_id));

-- leases: landlord manages; tenant can read own
drop policy if exists leases_read  on public.leases;
drop policy if exists leases_write on public.leases;
create policy leases_read  on public.leases for select to authenticated
  using (tenant_id = auth.uid() or public.is_property_owner(property_id));
create policy leases_write on public.leases for all to authenticated
  using (public.is_property_owner(property_id)) with check (public.is_property_owner(property_id));

-- maintenance: landlord manages; tenants with a booking can report and read
drop policy if exists maint_read   on public.maintenance_issues;
drop policy if exists maint_insert on public.maintenance_issues;
drop policy if exists maint_owner  on public.maintenance_issues;
create policy maint_read on public.maintenance_issues for select to authenticated
  using (public.is_property_owner(property_id)
         or exists (select 1 from public.bookings b where b.property_id = maintenance_issues.property_id and b.tenant_id = auth.uid()));
create policy maint_insert on public.maintenance_issues for insert to authenticated
  with check (public.is_property_owner(property_id)
         or exists (select 1 from public.bookings b where b.property_id = maintenance_issues.property_id and b.tenant_id = auth.uid()));
create policy maint_owner on public.maintenance_issues for update to authenticated
  using (public.is_property_owner(property_id));

-- payments: tenant reads/pays own; landlord manages payments on own properties
drop policy if exists payments_read   on public.payments;
drop policy if exists payments_insert on public.payments;
drop policy if exists payments_update on public.payments;
create policy payments_read   on public.payments for select to authenticated
  using (tenant_id = auth.uid() or public.is_property_owner(property_id));
create policy payments_insert on public.payments for insert to authenticated
  with check (tenant_id = auth.uid() or public.is_property_owner(property_id));
create policy payments_update on public.payments for update to authenticated
  using (tenant_id = auth.uid() or public.is_property_owner(property_id));

-- reviews: public; author edits/deletes own
drop policy if exists reviews_read   on public.reviews;
drop policy if exists reviews_insert on public.reviews;
drop policy if exists reviews_update on public.reviews;
drop policy if exists reviews_delete on public.reviews;
create policy reviews_read   on public.reviews for select using (true);
create policy reviews_insert on public.reviews for insert to authenticated with check (user_id = auth.uid());
create policy reviews_update on public.reviews for update to authenticated using (user_id = auth.uid());
create policy reviews_delete on public.reviews for delete to authenticated using (user_id = auth.uid());

-- saved listings: private to each user
drop policy if exists saved_all on public.saved_listings;
create policy saved_all on public.saved_listings for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- inquiries: anyone can send; only the property's landlord can read
drop policy if exists inquiries_insert on public.inquiries;
drop policy if exists inquiries_read   on public.inquiries;
create policy inquiries_insert on public.inquiries for insert with check (true);
create policy inquiries_read   on public.inquiries for select to authenticated
  using (public.is_property_owner(property_id));

-- ---------------------------------------------------------------------
-- 4. SAMPLE DATA (the 6 properties from src/propertiesData.ts)
--    landlord_id is left empty: assign one after a landlord registers, e.g.
--    update public.properties set landlord_id = '<landlord uuid>';
-- ---------------------------------------------------------------------
insert into public.amenities (name) values
  ('24/7 Monitored Security'),
  ('24h Delivery Concierge Locker'),
  ('Built-in Smart Kitchen'),
  ('Clubhouse Cafe'),
  ('Co-working Sky Hub'),
  ('Direct Mall Connection'),
  ('EV Charging Bays'),
  ('EV Fast Charging Hub'),
  ('Eco-Garden Walkway'),
  ('Full Home IoT Integration'),
  ('Gymnasium'),
  ('High-Speed Fibre Ready'),
  ('High-tech Automated Parking'),
  ('Infinity Swimming Pool'),
  ('Integrated Vertical Gardens'),
  ('Jacuzzi Spa Rooms'),
  ('Olympic-size Pool'),
  ('Premium Wellness Gym'),
  ('Private Beach Access'),
  ('Private Concierge Service'),
  ('Private Elevator Access'),
  ('Rooftop Lounges'),
  ('Saltwater Lap Pool'),
  ('Seafront Gym'),
  ('Sky Dining Pavilion'),
  ('Smart Security Guard Network'),
  ('Solar Energy Offset Hot Water'),
  ('Tennis Courts'),
  ('Waterfront Deck & Cabanas')
on conflict (name) do nothing;

insert into public.properties (id, name, description, address, neighborhood, city, monthly_rent, security_deposit, utility_deposit,
  bedrooms, bathrooms, sqft, property_type, furnishing, status, is_verified, sdg_aligned, transit_friendly, stability_score)
values ('00000000-0000-0000-0000-000000000001', 'The Pavilion Residences', 'This luxurious modern apartment interior in Bangsar, Kuala Lumpur features large floor-to-ceiling windows showing a glimpse of lush greenery. Styled in warm neutral tones with designer furnishings, it provides a quiet escape with central city accessibility.', 'Bangsar, Kuala Lumpur', 'Bangsar', 'Kuala Lumpur', 4500, 9000, 2250,
  3, 2, 1200, 'Condominium', 'Fully', 'Vacant', true, true, true, 98)
on conflict (id) do nothing;
insert into public.property_images (property_id, image_url, sort_order)
  select '00000000-0000-0000-0000-000000000001', 'https://lh3.googleusercontent.com/aida-public/AB6AXuB8mpJRqVTGq3uqOwye_Lp-kFCYM7bbr8rQYU3_Gk05hVPvx98kD3dq2_M8B4gP93UraByR7eivHwylUzbC3vKlL6a5ng5nlP3KRS8qdeMQ23fWhNfZ898xYRvvZpsuT_vhQPyo9ERP2mBLm5INGY9PYNBhAEw2pjg_wnIs7eihtx7m5xAYPcXjEmu6gckmNxSimmH1CfWRM-EwfORe4nUhF5sOoIX6bxcQR_U4gK1ufErkXipgCbPbejtWhMi8GNfwaZCsM9nnpdo', 0
  where not exists (select 1 from public.property_images where property_id = '00000000-0000-0000-0000-000000000001');
insert into public.property_amenities (property_id, amenity_id)
  select '00000000-0000-0000-0000-000000000001', id from public.amenities where name in ('24/7 Monitored Security', 'Infinity Swimming Pool', 'Private Elevator Access', 'Built-in Smart Kitchen', 'EV Charging Bays', 'Gymnasium') on conflict do nothing;
insert into public.property_nearby_sites (property_id, site_name)
  select v.pid::uuid, v.site from (values ('00000000-0000-0000-0000-000000000001', 'MRT Bangsar (3 min walk)'), ('00000000-0000-0000-0000-000000000001', 'Bangsar Shopping Centre (BSC)'), ('00000000-0000-0000-0000-000000000001', 'Pantai Hospital Kuala Lumpur')) as v(pid, site)
  where not exists (select 1 from public.property_nearby_sites where property_id = '00000000-0000-0000-0000-000000000001');
insert into public.property_stability_breakdown (property_id, landlord_rating, legal_compliance, deposit_safety, maintenance_score, neighborhood_safety)
  values ('00000000-0000-0000-0000-000000000001', 98, 99, 96, 95, 97) on conflict do nothing;
insert into public.property_category_ratings (property_id) values ('00000000-0000-0000-0000-000000000001') on conflict do nothing;

insert into public.properties (id, name, description, address, neighborhood, city, monthly_rent, security_deposit, utility_deposit,
  bedrooms, bathrooms, sqft, property_type, furnishing, status, is_verified, sdg_aligned, transit_friendly, stability_score)
values ('00000000-0000-0000-0000-000000000002', 'Kiara Bay Suite', 'An elegant high-rise condominium in Mont Kiara designed with high architectural standards, featuring glass balconies and integrated vertical gardens. Perfect for professional couples looking for a stable and premium living experience.', 'Mont Kiara, KL', 'Mont Kiara', 'Kuala Lumpur', 3200, 6400, 1600,
  2, 2, 950, 'Apartment', 'Fully', 'Vacant', true, true, false, 95)
on conflict (id) do nothing;
insert into public.property_images (property_id, image_url, sort_order)
  select '00000000-0000-0000-0000-000000000002', 'https://lh3.googleusercontent.com/aida-public/AB6AXuAzS6HgegNVNSq-kNBCkV1unix07bXr0iC1InfnET0dzSlbvQoVLDg4Huir7p53rFp3vPO_9iuN8DdLndaX1bDpvzHxAZxlXGdhqhOL63NNgKvWjZy9xiKdIu3Ny23TiVkGd8QCNVH6Bm4egnGy9GkQocGCUhkXS2xRcCvTIobs_jKGZJZIWCkWFmwEh51rBAI1WxEQyjFPuIY0C4RjI3sQIAe2ahpGfiKn-vKGVyozrtge9p8eZOg0gebA8BjHd9RktTXFVNkd4YY', 0
  where not exists (select 1 from public.property_images where property_id = '00000000-0000-0000-0000-000000000002');
insert into public.property_amenities (property_id, amenity_id)
  select '00000000-0000-0000-0000-000000000002', id from public.amenities where name in ('High-tech Automated Parking', 'Integrated Vertical Gardens', 'Rooftop Lounges', 'Co-working Sky Hub', 'Olympic-size Pool') on conflict do nothing;
insert into public.property_nearby_sites (property_id, site_name)
  select v.pid::uuid, v.site from (values ('00000000-0000-0000-0000-000000000002', 'Mont Kiara International School'), ('00000000-0000-0000-0000-000000000002', '1 Mont Kiara Mall'), ('00000000-0000-0000-0000-000000000002', 'Bukit Kiara Federal Park')) as v(pid, site)
  where not exists (select 1 from public.property_nearby_sites where property_id = '00000000-0000-0000-0000-000000000002');
insert into public.property_stability_breakdown (property_id, landlord_rating, legal_compliance, deposit_safety, maintenance_score, neighborhood_safety)
  values ('00000000-0000-0000-0000-000000000002', 95, 96, 93, 92, 94) on conflict do nothing;
insert into public.property_category_ratings (property_id) values ('00000000-0000-0000-0000-000000000002') on conflict do nothing;

insert into public.properties (id, name, description, address, neighborhood, city, monthly_rent, security_deposit, utility_deposit,
  bedrooms, bathrooms, sqft, property_type, furnishing, status, is_verified, sdg_aligned, transit_friendly, stability_score)
values ('00000000-0000-0000-0000-000000000003', 'The Shorefront', 'A beautiful, bright beachfront low-density condominium in Penang. Airy design with white walls, light wood flooring, and expansive windows. Direct waterfront views and a serene ocean breeze provide a resort-like sanctuary.', 'George Town, Penang', 'George Town', 'Penang', 3800, 7600, 1900,
  2, 1, 1050, 'Condominium', 'Fully', 'Vacant', true, true, false, 92)
on conflict (id) do nothing;
insert into public.property_images (property_id, image_url, sort_order)
  select '00000000-0000-0000-0000-000000000003', 'https://lh3.googleusercontent.com/aida-public/AB6AXuAW631qobVrjeV64hVOcrINHYhfW8R_PmttVRj0f9aFu419IVTnDGlZWPxPmDTi-ghqghvv6WeWsSqXtoa39TNTjLKI35Tct42k8J59JBNILSpDd2dWcln7hP9pc-TPXmnyC1N5MrlTyHmIKs7wSjGkXkzT2ZeEFUi6OUZqEo-wHkFTrsErXPeG5AcQ38ZLVetdga-EXyCHvfuGhveAvKfbZkk3Y94E3RhX84uk-IgkgOgUR4zZZN3tAFS44-1PA66YrfNm25GZleY', 0
  where not exists (select 1 from public.property_images where property_id = '00000000-0000-0000-0000-000000000003');
insert into public.property_amenities (property_id, amenity_id)
  select '00000000-0000-0000-0000-000000000003', id from public.amenities where name in ('Waterfront Deck & Cabanas', 'Private Beach Access', 'Smart Security Guard Network', 'Saltwater Lap Pool', 'Clubhouse Cafe') on conflict do nothing;
insert into public.property_nearby_sites (property_id, site_name)
  select v.pid::uuid, v.site from (values ('00000000-0000-0000-0000-000000000003', 'UNESCO Heritage Core (5 min drive)'), ('00000000-0000-0000-0000-000000000003', 'Gurney Drive Promenade'), ('00000000-0000-0000-0000-000000000003', 'Penang Medical Centre')) as v(pid, site)
  where not exists (select 1 from public.property_nearby_sites where property_id = '00000000-0000-0000-0000-000000000003');
insert into public.property_stability_breakdown (property_id, landlord_rating, legal_compliance, deposit_safety, maintenance_score, neighborhood_safety)
  values ('00000000-0000-0000-0000-000000000003', 92, 93, 90, 89, 91) on conflict do nothing;
insert into public.property_category_ratings (property_id) values ('00000000-0000-0000-0000-000000000003') on conflict do nothing;

insert into public.properties (id, name, description, address, neighborhood, city, monthly_rent, security_deposit, utility_deposit,
  bedrooms, bathrooms, sqft, property_type, furnishing, status, is_verified, sdg_aligned, transit_friendly, stability_score)
values ('00000000-0000-0000-0000-000000000004', 'Gurney Paragon Landmark', 'Premier seafront skyscraper living with ultra-spacious layouts, direct shopping mall integration, and spectacular views of the Penang strait.', 'Gurney Drive, Penang', 'Gurney Drive', 'Penang', 5200, 10400, 2600,
  3, 3, 1650, 'Condominium', 'Fully', 'Vacant', true, true, false, 97)
on conflict (id) do nothing;
insert into public.property_images (property_id, image_url, sort_order)
  select '00000000-0000-0000-0000-000000000004', 'https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?auto=format&fit=crop&w=800&q=80', 0
  where not exists (select 1 from public.property_images where property_id = '00000000-0000-0000-0000-000000000004');
insert into public.property_amenities (property_id, amenity_id)
  select '00000000-0000-0000-0000-000000000004', id from public.amenities where name in ('Private Concierge Service', 'Direct Mall Connection', 'Seafront Gym', 'Tennis Courts', 'Jacuzzi Spa Rooms') on conflict do nothing;
insert into public.property_nearby_sites (property_id, site_name)
  select v.pid::uuid, v.site from (values ('00000000-0000-0000-0000-000000000004', 'Gurney Plaza Shopping Complex'), ('00000000-0000-0000-0000-000000000004', 'Gleneagles Hospital'), ('00000000-0000-0000-0000-000000000004', 'Pulau Tikus Wet Market')) as v(pid, site)
  where not exists (select 1 from public.property_nearby_sites where property_id = '00000000-0000-0000-0000-000000000004');
insert into public.property_stability_breakdown (property_id, landlord_rating, legal_compliance, deposit_safety, maintenance_score, neighborhood_safety)
  values ('00000000-0000-0000-0000-000000000004', 97, 98, 95, 94, 96) on conflict do nothing;
insert into public.property_category_ratings (property_id) values ('00000000-0000-0000-0000-000000000004') on conflict do nothing;

insert into public.properties (id, name, description, address, neighborhood, city, monthly_rent, security_deposit, utility_deposit,
  bedrooms, bathrooms, sqft, property_type, furnishing, status, is_verified, sdg_aligned, transit_friendly, stability_score)
values ('00000000-0000-0000-0000-000000000005', 'Bukit Bintang Urban Loft', 'Perfectly centered modern living designed for tech professionals, boasting state-of-the-art automation and direct link-bridge connectivity to the MRT/LRT network.', 'Bukit Bintang, Kuala Lumpur', 'Bukit Bintang', 'Kuala Lumpur', 2600, 5200, 1300,
  1, 1, 750, 'Apartment', 'Fully', 'Vacant', true, true, true, 94)
on conflict (id) do nothing;
insert into public.property_images (property_id, image_url, sort_order)
  select '00000000-0000-0000-0000-000000000005', 'https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?auto=format&fit=crop&w=800&q=80', 0
  where not exists (select 1 from public.property_images where property_id = '00000000-0000-0000-0000-000000000005');
insert into public.property_amenities (property_id, amenity_id)
  select '00000000-0000-0000-0000-000000000005', id from public.amenities where name in ('Full Home IoT Integration', '24h Delivery Concierge Locker', 'High-Speed Fibre Ready', 'Sky Dining Pavilion') on conflict do nothing;
insert into public.property_nearby_sites (property_id, site_name)
  select v.pid::uuid, v.site from (values ('00000000-0000-0000-0000-000000000005', 'Pavilion Kuala Lumpur (5 min walk)'), ('00000000-0000-0000-0000-000000000005', 'MRT Bukit Bintang Station'), ('00000000-0000-0000-0000-000000000005', 'Jalan Alor Street Food Heaven')) as v(pid, site)
  where not exists (select 1 from public.property_nearby_sites where property_id = '00000000-0000-0000-0000-000000000005');
insert into public.property_stability_breakdown (property_id, landlord_rating, legal_compliance, deposit_safety, maintenance_score, neighborhood_safety)
  values ('00000000-0000-0000-0000-000000000005', 94, 95, 92, 91, 93) on conflict do nothing;
insert into public.property_category_ratings (property_id) values ('00000000-0000-0000-0000-000000000005') on conflict do nothing;

insert into public.properties (id, name, description, address, neighborhood, city, monthly_rent, security_deposit, utility_deposit,
  bedrooms, bathrooms, sqft, property_type, furnishing, status, is_verified, sdg_aligned, transit_friendly, stability_score)
values ('00000000-0000-0000-0000-000000000006', 'Medini Harmony Suite', 'Eco-conscious design focusing on passive cooling technology, solar water heaters, and natural rainwater harvesting systems. Located in the high-growth zone of Medini.', 'Iskandar Puteri, Johor', 'Iskandar Puteri', 'Johor Bahru', 2100, 4200, 1050,
  2, 2, 900, 'Apartment', 'Fully', 'Vacant', true, true, false, 90)
on conflict (id) do nothing;
insert into public.property_images (property_id, image_url, sort_order)
  select '00000000-0000-0000-0000-000000000006', 'https://images.unsplash.com/photo-1512917774080-9991f1c4c750?auto=format&fit=crop&w=800&q=80', 0
  where not exists (select 1 from public.property_images where property_id = '00000000-0000-0000-0000-000000000006');
insert into public.property_amenities (property_id, amenity_id)
  select '00000000-0000-0000-0000-000000000006', id from public.amenities where name in ('Solar Energy Offset Hot Water', 'Premium Wellness Gym', 'Eco-Garden Walkway', 'EV Fast Charging Hub') on conflict do nothing;
insert into public.property_nearby_sites (property_id, site_name)
  select v.pid::uuid, v.site from (values ('00000000-0000-0000-0000-000000000006', 'LEGOLAND Malaysia (5 min drive)'), ('00000000-0000-0000-0000-000000000006', 'Gleneagles Medini Hospital'), ('00000000-0000-0000-0000-000000000006', 'Educity Education Hub')) as v(pid, site)
  where not exists (select 1 from public.property_nearby_sites where property_id = '00000000-0000-0000-0000-000000000006');
insert into public.property_stability_breakdown (property_id, landlord_rating, legal_compliance, deposit_safety, maintenance_score, neighborhood_safety)
  values ('00000000-0000-0000-0000-000000000006', 90, 91, 88, 87, 89) on conflict do nothing;
insert into public.property_category_ratings (property_id) values ('00000000-0000-0000-0000-000000000006') on conflict do nothing;


-- =====================================================================
-- MySewa migration 03: automatic Stability Score
-- Run once in Supabase SQL Editor (safe to re-run).
--
-- Score (0-100) = average of three checks, each 0-100:
--   1. Verified listing : 100 if verified by MySewa admin, else 50
--   2. Fair deposit     : deposit <= 2 x rent -> 100, <= 3 x rent -> 70, more -> 40
--   3. Tenant reviews   : average stars x 20 (no reviews yet -> 60)
-- The database recalculates it automatically; landlords cannot set it,
-- and only an admin (SQL Editor / service role) can mark a listing verified.
-- =====================================================================

create or replace function public.compute_stability_parts(
  p_id uuid, p_verified boolean, p_rent numeric, p_deposit numeric,
  out verified_score int, out deposit_score int, out review_score int, out total int)
language plpgsql stable
security definer set search_path = public
as $$
declare avg_stars numeric;
begin
  verified_score := case when p_verified then 100 else 50 end;

  deposit_score := case
    when coalesce(p_rent, 0) <= 0 then 50
    when coalesce(p_deposit, 0) <= p_rent * 2 then 100
    when p_deposit <= p_rent * 3 then 70
    else 40 end;

  select avg(stars) into avg_stars from public.reviews where property_id = p_id;
  review_score := case when avg_stars is null then 60 else round(avg_stars * 20) end;

  total := round((verified_score + deposit_score + review_score) / 3.0);
end;
$$;

-- BEFORE INSERT/UPDATE on properties: protect is_verified and set the score.
create or replace function public.properties_set_stability()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare parts record;
begin
  -- Requests from the website (a signed-in user) cannot verify their own listing
  -- or set their own rating. pg_trigger_depth() = 1 means the change came
  -- directly from the user, not from the review trigger.
  if auth.uid() is not null and pg_trigger_depth() = 1 then
    if tg_op = 'INSERT' then
      new.is_verified := false;
      new.rating := null;
      new.reviews_count := 0;
    else
      new.is_verified := old.is_verified;
      new.rating := old.rating;
      new.reviews_count := old.reviews_count;
    end if;
  end if;

  select * into parts from public.compute_stability_parts(new.id, new.is_verified, new.monthly_rent, new.security_deposit);
  new.stability_score := parts.total;
  return new;
end;
$$;

drop trigger if exists trg_properties_stability on public.properties;
create trigger trg_properties_stability
  before insert or update on public.properties
  for each row execute function public.properties_set_stability();

-- AFTER INSERT/UPDATE on properties: keep the breakdown table in step.
-- landlord_rating = tenant reviews, legal_compliance = verified, deposit_safety = deposit.
create or replace function public.properties_sync_breakdown()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare parts record;
begin
  select * into parts from public.compute_stability_parts(new.id, new.is_verified, new.monthly_rent, new.security_deposit);
  insert into public.property_stability_breakdown
    (property_id, landlord_rating, legal_compliance, deposit_safety, maintenance_score, neighborhood_safety)
  values (new.id, parts.review_score, parts.verified_score, parts.deposit_score, null, null)
  on conflict (property_id) do update
    set landlord_rating = excluded.landlord_rating,
        legal_compliance = excluded.legal_compliance,
        deposit_safety = excluded.deposit_safety,
        maintenance_score = null,
        neighborhood_safety = null;
  return null;
end;
$$;

drop trigger if exists trg_properties_breakdown on public.properties;
create trigger trg_properties_breakdown
  after insert or update on public.properties
  for each row execute function public.properties_sync_breakdown();

-- New / changed / deleted reviews already update properties.rating
-- (refresh_property_rating), which fires the triggers above and refreshes the score.

-- Recalculate every existing listing now.
update public.properties set updated_at = now();


-- MySewa migration 04: pets allowed (used by AI Smart Match and the landlord form)
-- Run once in Supabase SQL Editor (safe to re-run).
alter table public.properties add column if not exists pet_friendly boolean not null default false;

-- Demo data: two sample listings allow pets
update public.properties set pet_friendly = true
 where id in ('00000000-0000-0000-0000-000000000005', '00000000-0000-0000-0000-000000000006');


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


-- =====================================================================
-- MySewa migration 07: real tenant -> landlord inquiries
-- Run once in Supabase SQL Editor (safe to re-run). Needs migration 06.
--
--  * only signed-in users can send an inquiry, and not to their own listing
--  * the sender's name and email are filled in by the database from their
--    account, so nobody can send a message pretending to be someone else
--  * landlords can read, mark as read and delete inquiries on their own listings
--  * senders can read the inquiries they sent
-- =====================================================================

alter table public.inquiries add column if not exists sender_id uuid references public.users (id) on delete set null;
alter table public.inquiries add column if not exists status text not null default 'unread';
do $$ begin
  alter table public.inquiries add constraint inquiries_status_check check (status in ('unread', 'read'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.inquiries add constraint inquiries_message_required check (message is not null and char_length(trim(message)) between 1 and 1000);
exception when duplicate_object then null; end $$;
create index if not exists idx_inquiries_sender on public.inquiries (sender_id);

-- Fill sender details from the account; block messages to your own listing
create or replace function public.inquiries_fill_sender()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare u record;
begin
  if auth.uid() is null then
    raise exception 'Please log in to send a message.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.properties where id = new.property_id and landlord_id = auth.uid()) then
    raise exception 'You cannot send a message to your own listing.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.properties where id = new.property_id and landlord_id is not null) then
    raise exception 'This listing does not have a landlord account yet, so messages cannot be sent.' using errcode = 'P0001';
  end if;
  select name, email into u from public.users where id = auth.uid();
  new.sender_id := auth.uid();
  new.name := u.name;
  new.email := u.email;
  new.status := 'unread';
  new.message := trim(new.message);
  new.created_at := now();
  return new;
end;
$$;

drop trigger if exists trg_inquiries_fill_sender on public.inquiries;
create trigger trg_inquiries_fill_sender
  before insert on public.inquiries
  for each row execute function public.inquiries_fill_sender();

-- Row Level Security
drop policy if exists inquiries_insert on public.inquiries;
drop policy if exists inquiries_read   on public.inquiries;
drop policy if exists inquiries_update on public.inquiries;
drop policy if exists inquiries_delete on public.inquiries;

create policy inquiries_insert on public.inquiries for insert to authenticated
  with check (true);  -- sender, name and email are set by the trigger above
create policy inquiries_read on public.inquiries for select to authenticated
  using (public.is_property_owner(property_id) or sender_id = auth.uid());
create policy inquiries_update on public.inquiries for update to authenticated
  using (public.is_property_owner(property_id)) with check (public.is_property_owner(property_id));
create policy inquiries_delete on public.inquiries for delete to authenticated
  using (public.is_property_owner(property_id));

-- Visitors who are not logged in can no longer send inquiries
revoke insert on public.inquiries from anon;
-- Landlords may only change the read / unread status, not the message itself
revoke update on public.inquiries from authenticated;
grant update (status) on public.inquiries to authenticated;

-- When someone deletes their account, remove their name and email from inquiries they sent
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
  if exists (select 1 from public.bookings where tenant_id = uid and status in ('Active', 'Scheduled')) then
    raise exception 'You still have an active or upcoming booking. Please finish or cancel it first.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.leases where tenant_id = uid and status = 'Active') then
    raise exception 'You still have an active lease as a tenant.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.bookings b join public.properties p on p.id = b.property_id
             where p.landlord_id = uid and b.status in ('Active', 'Scheduled'))
     or exists (select 1 from public.leases l join public.properties p on p.id = l.property_id
             where p.landlord_id = uid and l.status = 'Active') then
    raise exception 'One of your listings has an active booking or lease. Please end it before deleting your account.' using errcode = 'P0001';
  end if;

  update public.leases set tenant_name = null, tenant_email = null, tenant_phone = null where tenant_id = uid;
  update public.inquiries set name = 'Deleted user', email = 'deleted-user@mysewa.invalid' where sender_id = uid;
  delete from public.properties where landlord_id = uid;
  delete from auth.users where id = uid;
  return 'deleted';
end;
$$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;


-- =====================================================================
-- MySewa migration 08: two-way messages between tenant and landlord
-- Run once in Supabase SQL Editor (safe to re-run). Needs migration 07.
--
-- A conversation = one inquiry (the tenant's first message) + its replies.
--   * only the two people in it (the tenant who started it and the
--     property's landlord) can read it or reply
--   * the sender of a reply is filled in by the database (cannot be faked)
--   * unread flags: inquiries.status = landlord side, tenant_unread = tenant side
-- =====================================================================

alter table public.inquiries add column if not exists tenant_unread boolean not null default false;
alter table public.inquiries add column if not exists last_message_at timestamptz not null default now();
update public.inquiries set last_message_at = created_at where last_message_at > created_at + interval '1 minute';

create table if not exists public.inquiry_replies (
  id          uuid primary key default gen_random_uuid(),
  inquiry_id  uuid not null references public.inquiries (id) on delete cascade,
  sender_id   uuid references public.users (id) on delete set null,
  body        text not null check (char_length(trim(body)) between 1 and 1000),
  created_at  timestamptz not null default now()
);
create index if not exists idx_replies_inquiry on public.inquiry_replies (inquiry_id, created_at);

-- Is the signed-in user one of the two people in this conversation?
create or replace function public.is_conversation_member(p_inquiry uuid)
returns boolean
language sql stable
security definer set search_path = public
as $$
  select exists (
    select 1 from public.inquiries i
    join public.properties p on p.id = i.property_id
    where i.id = p_inquiry and (i.sender_id = auth.uid() or p.landlord_id = auth.uid())
  );
$$;

-- Before a reply is saved: fill in the sender, check membership, tidy the text
create or replace function public.replies_before_insert()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  if auth.uid() is null or not public.is_conversation_member(new.inquiry_id) then
    raise exception 'You are not part of this conversation.' using errcode = 'P0001';
  end if;
  new.sender_id := auth.uid();
  new.body := trim(new.body);
  new.created_at := now();
  return new;
end;
$$;

-- After a reply: mark it unread for the other person and bump the conversation
create or replace function public.replies_after_insert()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare tenant uuid;
begin
  select sender_id into tenant from public.inquiries where id = new.inquiry_id;
  if new.sender_id = tenant then
    update public.inquiries set status = 'unread', last_message_at = new.created_at where id = new.inquiry_id;
  else
    update public.inquiries set tenant_unread = true, last_message_at = new.created_at where id = new.inquiry_id;
  end if;
  return null;
end;
$$;

drop trigger if exists trg_replies_before on public.inquiry_replies;
create trigger trg_replies_before before insert on public.inquiry_replies
  for each row execute function public.replies_before_insert();
drop trigger if exists trg_replies_after on public.inquiry_replies;
create trigger trg_replies_after after insert on public.inquiry_replies
  for each row execute function public.replies_after_insert();

alter table public.inquiry_replies enable row level security;
drop policy if exists replies_read   on public.inquiry_replies;
drop policy if exists replies_insert on public.inquiry_replies;
create policy replies_read on public.inquiry_replies for select to authenticated
  using (public.is_conversation_member(inquiry_id));
create policy replies_insert on public.inquiry_replies for insert to authenticated
  with check (public.is_conversation_member(inquiry_id));
-- no update / delete policies: messages cannot be edited after sending

grant select, insert on public.inquiry_replies to authenticated;
revoke all on public.inquiry_replies from anon;

-- Mark a conversation as read for whoever is asking
create or replace function public.mark_conversation_read(p_inquiry uuid)
returns void
language plpgsql
security definer set search_path = public
as $$
begin
  update public.inquiries i set status = 'read'
    from public.properties p
   where i.id = p_inquiry and p.id = i.property_id and p.landlord_id = auth.uid();
  update public.inquiries set tenant_unread = false
   where id = p_inquiry and sender_id = auth.uid();
end;
$$;

-- Number of conversations with something new for the signed-in user
create or replace function public.my_unread_count()
returns integer
language sql stable
security definer set search_path = public
as $$
  select count(*)::int from public.inquiries i
  join public.properties p on p.id = i.property_id
  where (p.landlord_id = auth.uid() and i.status = 'unread')
     or (i.sender_id = auth.uid() and i.tenant_unread);
$$;

revoke all on function public.is_conversation_member(uuid), public.mark_conversation_read(uuid), public.my_unread_count() from public, anon;
grant execute on function public.is_conversation_member(uuid), public.mark_conversation_read(uuid), public.my_unread_count() to authenticated;


-- =====================================================================
-- MySewa migration 09: property photo uploads (Supabase Storage)
-- Run once in Supabase SQL Editor (safe to re-run).
--
--  * bucket "property-photos": anyone can view photos (they are shown on listings)
--  * only images (JPEG / PNG / WebP), at most 5 MB each (checked by Supabase)
--  * only landlords can upload, and only into their own folder: <user id>/...
--  * a landlord can delete only their own photos; nobody can overwrite files
--  * listing photo links must start with https:// (blocks javascript: and other unsafe links)
-- =====================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('property-photos', 'property-photos', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "property photos: landlord uploads to own folder" on storage.objects;
drop policy if exists "property photos: owner can read" on storage.objects;
drop policy if exists "property photos: owner can delete" on storage.objects;

create policy "property photos: landlord uploads to own folder" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'property-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
    and exists (select 1 from public.users where id = auth.uid() and role = 'landlord')
  );

create policy "property photos: owner can read" on storage.objects
  for select to authenticated
  using (bucket_id = 'property-photos' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "property photos: owner can delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'property-photos' and (storage.foldername(name))[1] = auth.uid()::text);

-- Only safe https links can be saved as listing photos
do $$ begin
  alter table public.property_images
    add constraint property_images_https check (image_url ~* '^https://[^\s<>"]+$');
exception when duplicate_object then null; end $$;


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


-- =====================================================================
-- MySewa migration 13: landlord chooses if the deposit is refunded
-- when a tenant cancels. Run once in Supabase SQL Editor (safe to re-run).
--   * properties.deposit_refundable: the landlord's rule (default: refund)
--   * bookings.deposit_refundable: copied when the booking is made, so a
--     later change by the landlord does not affect existing bookings
--   * cancel_booking(): tenant cancels a no-refund booking -> deposit kept
--     ('Forfeited'); a landlord cancelling always refunds
-- =====================================================================

alter table public.properties add column if not exists deposit_refundable boolean not null default true;
alter table public.bookings   add column if not exists deposit_refundable boolean not null default true;

alter table public.bookings drop constraint if exists bookings_escrow_status_check;
alter table public.bookings add constraint bookings_escrow_status_check
  check (escrow_status in ('Held','Released','Refunded','Pending','Forfeited'));

-- Landlords may set it on their own homes (row-level security limits rows to the owner)
do $$
begin
  if exists (select 1 from information_schema.column_privileges
              where table_schema = 'public' and table_name = 'properties' and grantee = 'authenticated' and privilege_type = 'UPDATE') then
    execute 'grant insert (deposit_refundable), update (deposit_refundable) on public.properties to authenticated';
  end if;
end $$;

-- Booking trigger from migration 10, now also copying the deposit rule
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
  new.deposit_refundable := coalesce(p.deposit_refundable, true); -- the landlord's rule at booking time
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
    -- Tenant cancels a no-refund booking: the landlord keeps the deposit
    update public.bookings set status = 'Cancelled', escrow_status = 'Forfeited', refund_date = null where id = p_booking;
    return 'cancelled_no_refund';
  end if;
  update public.bookings set status = 'Cancelled', escrow_status = 'Refunded', refund_date = current_date where id = p_booking;
  return 'cancelled';
end;
$$;

revoke all on function public.cancel_booking(uuid) from public, anon;
grant execute on function public.cancel_booking(uuid) to authenticated;

notify pgrst, 'reload schema';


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
