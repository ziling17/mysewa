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
