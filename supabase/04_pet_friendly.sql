-- MySewa migration 04: pets allowed (used by AI Smart Match and the landlord form)
-- Run once in Supabase SQL Editor (safe to re-run).
alter table public.properties add column if not exists pet_friendly boolean not null default false;

-- Demo data: two sample listings allow pets
update public.properties set pet_friendly = true
 where id in ('00000000-0000-0000-0000-000000000005', '00000000-0000-0000-0000-000000000006');
