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
