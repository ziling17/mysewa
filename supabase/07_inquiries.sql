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
