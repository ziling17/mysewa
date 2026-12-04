import { supabase } from './supabase';

export interface LandlordInquiry {
  id: string;
  propertyId: string;
  propertyName: string;
  senderName: string;
  senderEmail: string;
  message: string;
  createdAt: string;
  status: 'unread' | 'read';
}

// Messages we raise in the database (code P0001) are safe to show to the user.
function friendly(error: { code?: string; message: string }): string {
  if (error.code === 'P0001') return error.message;
  console.error('Inquiry error:', error);
  return 'Could not send your message. Please try again later.';
}

/**
 * Sends a message to the landlord of a property.
 * Only the property and message are sent; the database fills in the sender's
 * name and email from their account, so they cannot be faked.
 */
export async function sendInquiry(propertyId: string, message: string): Promise<{ ok: boolean; error: string | null; id?: string }> {
  const text = message.trim();
  if (!text) return { ok: false, error: 'Please write a message.' };
  if (text.length > 1000) return { ok: false, error: 'Message can be at most 1000 characters.' };

  // name / email placeholders are replaced by the database trigger
  const { data, error } = await supabase
    .from('inquiries')
    .insert({ property_id: propertyId, message: text, name: '-', email: 'placeholder@mysewa.invalid' })
    .select('id')
    .single();
  if (error) return { ok: false, error: friendly(error) };
  return { ok: true, error: null, id: data?.id };
}

/** Inquiries on the signed-in landlord's listings, newest first (RLS limits it to their own). */
export async function getMyLandlordInquiries(): Promise<LandlordInquiry[]> {
  const { data, error } = await supabase
    .from('inquiries')
    .select('id, property_id, name, email, message, created_at, status, properties!inner(name, landlord_id)')
    .order('created_at', { ascending: false });
  if (error) {
    console.error('Error loading inquiries:', error);
    return [];
  }
  const { data: me } = await supabase.auth.getUser();
  return (data as any[])
    .filter((r) => r.properties?.landlord_id === me.user?.id) // only my listings, not messages I sent
    .map((r) => ({
      id: r.id,
      propertyId: r.property_id,
      propertyName: r.properties?.name ?? 'Property',
      senderName: r.name,
      senderEmail: r.email,
      message: r.message ?? '',
      createdAt: r.created_at,
      status: r.status,
    }));
}

export async function setInquiryStatus(id: string, status: 'unread' | 'read'): Promise<boolean> {
  const { error } = await supabase.from('inquiries').update({ status }).eq('id', id);
  if (error) console.error('Error updating inquiry:', error);
  return !error;
}

export async function deleteInquiry(id: string): Promise<boolean> {
  const { error } = await supabase.from('inquiries').delete().eq('id', id);
  if (error) console.error('Error deleting inquiry:', error);
  return !error;
}

/** Has the signed-in user already messaged this property? */
export async function countMyInquiries(propertyId: string): Promise<number> {
  const { data: me } = await supabase.auth.getUser();
  if (!me.user) return 0;
  const { count } = await supabase
    .from('inquiries')
    .select('id', { count: 'exact', head: true })
    .eq('property_id', propertyId)
    .eq('sender_id', me.user.id);
  return count ?? 0;
}
