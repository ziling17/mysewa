/**
 * Two-way messages between a tenant and a landlord.
 * A conversation = one inquiry (the tenant's first message) + its replies.
 * The database (RLS + triggers) makes sure only the two people in it can read or reply.
 */

import { supabase } from './supabase';

export interface ConversationSummary {
  id: string;
  propertyId: string;
  propertyName: string;
  myRole: 'tenant' | 'landlord'; // my side in this conversation
  otherName: string;
  lastText: string;
  lastAt: string;
  unread: boolean;
}

export interface ChatLine {
  id: string;
  body: string;
  at: string;
  mine: boolean;
}

export interface Thread {
  summary: ConversationSummary;
  lines: ChatLine[];
}

/** Tell other parts of the page (e.g. the header badge) that unread counts changed. */
export const notifyMessagesChanged = () => window.dispatchEvent(new Event('mysewa:messages-changed'));

const SELECT = `
  id, property_id, name, message, created_at, status, tenant_unread, last_message_at, sender_id,
  properties!inner ( name, landlord_id, users:landlord_id ( name ) ),
  inquiry_replies ( id, body, created_at, sender_id )
`;

function toSummary(row: any, uid: string): ConversationSummary {
  const myRole: 'tenant' | 'landlord' = row.properties?.landlord_id === uid ? 'landlord' : 'tenant';
  const replies = [...(row.inquiry_replies ?? [])].sort((a: any, b: any) => a.created_at.localeCompare(b.created_at));
  const last = replies[replies.length - 1];
  return {
    id: row.id,
    propertyId: row.property_id,
    propertyName: row.properties?.name ?? 'Property',
    myRole,
    otherName: myRole === 'landlord' ? row.name : row.properties?.users?.name ?? 'Landlord',
    lastText: last ? last.body : row.message ?? '',
    lastAt: last ? last.created_at : row.created_at,
    unread: myRole === 'landlord' ? row.status === 'unread' : !!row.tenant_unread,
  };
}

async function myId(): Promise<string | null> {
  const { data } = await supabase.auth.getUser();
  return data.user?.id ?? null;
}

/** All my conversations (as tenant and as landlord), newest first. */
export async function listConversations(): Promise<ConversationSummary[]> {
  const uid = await myId();
  if (!uid) return [];
  const { data, error } = await supabase.from('inquiries').select(SELECT).order('last_message_at', { ascending: false });
  if (error) {
    console.error('Error loading conversations:', error);
    return [];
  }
  return (data as any[]).map((r) => toSummary(r, uid));
}

/** One conversation with every message in order. */
export async function getThread(inquiryId: string): Promise<Thread | null> {
  const uid = await myId();
  if (!uid) return null;
  const { data, error } = await supabase.from('inquiries').select(SELECT).eq('id', inquiryId).maybeSingle();
  if (error || !data) {
    if (error) console.error('Error loading conversation:', error);
    return null;
  }
  const row: any = data;
  const replies = [...(row.inquiry_replies ?? [])].sort((a: any, b: any) => a.created_at.localeCompare(b.created_at));
  const lines: ChatLine[] = [
    { id: row.id, body: row.message ?? '', at: row.created_at, mine: row.sender_id === uid },
    ...replies.map((r: any) => ({ id: r.id, body: r.body, at: r.created_at, mine: r.sender_id === uid })),
  ];
  return { summary: toSummary(row, uid), lines };
}

/** Sends a reply. The database fills in who sent it. */
export async function sendReply(inquiryId: string, body: string): Promise<{ ok: boolean; error: string | null }> {
  const text = body.trim();
  if (!text) return { ok: false, error: 'Please write a message.' };
  if (text.length > 1000) return { ok: false, error: 'Message can be at most 1000 characters.' };
  const { error } = await supabase.from('inquiry_replies').insert({ inquiry_id: inquiryId, body: text });
  if (error) {
    if (error.code === 'P0001') return { ok: false, error: error.message };
    console.error('Error sending reply:', error);
    return { ok: false, error: 'Could not send your message. Please try again.' };
  }
  return { ok: true, error: null };
}

export async function markConversationRead(inquiryId: string): Promise<void> {
  const { error } = await supabase.rpc('mark_conversation_read', { p_inquiry: inquiryId });
  if (error) console.error('Error marking conversation read:', error);
  else notifyMessagesChanged();
}

export async function getUnreadCount(): Promise<number> {
  const { data, error } = await supabase.rpc('my_unread_count');
  if (error) return 0;
  return typeof data === 'number' ? data : 0;
}
