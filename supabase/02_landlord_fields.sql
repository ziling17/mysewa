-- MySewa migration 02: fields used by the landlord dashboard.
-- Run once in Supabase SQL Editor (safe to re-run).
alter table public.properties add column if not exists total_units    int not null default 1 check (total_units >= 1);
alter table public.properties add column if not exists occupied_units int not null default 0 check (occupied_units >= 0);
alter table public.properties add column if not exists year_built     int check (year_built between 1900 and 2100);
