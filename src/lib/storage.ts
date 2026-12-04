/**
 * Property photo uploads to Supabase Storage (bucket "property-photos").
 * Files go into the landlord's own folder: <user id>/<random id>.<ext>.
 * The bucket itself also enforces type and size, and RLS limits the folder.
 */

import { supabase } from './supabase';

const BUCKET = 'property-photos';
export const MAX_PHOTO_MB = 5;
const ALLOWED: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

export interface UploadedPhoto {
  url: string;  // public https link shown on the listing
  path: string; // storage path, used to delete it again
}

/** Checks a file before uploading. Returns an error message, or null if it is fine. */
export function checkPhoto(file: File): string | null {
  if (!ALLOWED[file.type]) return `"${file.name}" is not a JPG, PNG or WebP image.`;
  if (file.size > MAX_PHOTO_MB * 1024 * 1024) return `"${file.name}" is larger than ${MAX_PHOTO_MB} MB.`;
  return null;
}

export async function uploadPropertyPhoto(file: File): Promise<{ photo?: UploadedPhoto; error?: string }> {
  const problem = checkPhoto(file);
  if (problem) return { error: problem };

  const { data: me } = await supabase.auth.getUser();
  if (!me.user) return { error: 'Please log in again.' };

  // The file name comes from us, not from the user's file, and the extension from the checked type
  const path = `${me.user.id}/${crypto.randomUUID()}.${ALLOWED[file.type]}`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, file, {
    contentType: file.type,
    cacheControl: '31536000',
    upsert: false,
  });
  if (error) {
    console.error('Photo upload failed:', error);
    return { error: `Could not upload "${file.name}". Please try again.` };
  }
  const { data } = supabase.storage.from(BUCKET).getPublicUrl(path);
  return { photo: { url: data.publicUrl, path } };
}

export async function deletePropertyPhoto(path: string): Promise<void> {
  const { error } = await supabase.storage.from(BUCKET).remove([path]);
  if (error) console.error('Photo delete failed:', error);
}
