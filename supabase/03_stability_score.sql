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
