/**
 * Bookings ("rentals") and reviews.
 * The database fills in prices and checks every rule (see migration 10),
 * so the website only sends: which home, move-in date and number of months.
 */

import { supabase } from './supabase';

export type RentalState = 'Upcoming' | 'Active' | 'Completed' | 'Cancelled';
/** Booking fee: None = no fee; Held = MySewa holds it; Returned = back to the tenant; To landlord = tenant cancelled */
export type FeeState = 'None' | 'Held' | 'Returned' | 'To landlord';

export interface Rental {
  id: string;
  propertyId: string;
  propertyName: string;
  location: string;
  image: string;
  otherName: string; // landlord (for tenants) or tenant (for landlords)
  startDate: string;
  endDate: string;
  months: number;
  rent: number;
  deposit: number;
  utilityDeposit: number;
  total: number;
  state: RentalState;
  reviewed: boolean;
  bookingFee: number;
  feeStatus: FeeState;
}

function friendly(error: { code?: string; message: string }, fallback: string): string {
  if (error.code === 'P0001') return error.message;
  // Function or column missing: a SQL migration has not been run in Supabase yet
  if (['PGRST202', 'PGRST204', '42883', '42703'].includes(error.code ?? '') || /schema cache|does not exist/i.test(error.message)) {
    console.error(error);
    return 'The database is not up to date. Please run the latest SQL files (10 to 14) in Supabase, then try again.';
  }
  console.error(error);
  return fallback;
}

/** Status shown to people: worked out from the dates (only "Cancelled" is stored). */
export function rentalState(status: string, start: string, end: string): RentalState {
  if (status === 'Cancelled') return 'Cancelled';
  const today = new Date().toISOString().slice(0, 10);
  if (today < start) return 'Upcoming';
  if (today > end) return 'Completed';
  return 'Active';
}

const SELECT = `
  id, property_id, tenant_id, start_date, end_date, duration_months, rent, deposit_amount, utility_deposit, total_payment, status, booking_fee, fee_status,
  tenant:tenant_id ( name ),
  properties!inner ( name, address, city, landlord_id, property_images ( image_url, sort_order ), landlord:landlord_id ( name ) )
`;

function toRental(r: any, myReviews: Set<string>, side: 'tenant' | 'landlord'): Rental {
  const imgs = (r.properties?.property_images ?? []).slice().sort((a: any, b: any) => a.sort_order - b.sort_order);
  return {
    id: r.id,
    propertyId: r.property_id,
    propertyName: r.properties?.name ?? 'Home',
    location: [r.properties?.address, r.properties?.city].filter(Boolean).join(', '),
    image: imgs[0]?.image_url ?? '',
    otherName: side === 'tenant' ? r.properties?.landlord?.name ?? 'Landlord' : r.tenant?.name ?? 'Deleted user',
    startDate: r.start_date,
    endDate: r.end_date,
    months: r.duration_months ?? 0,
    rent: Number(r.rent),
    deposit: Number(r.deposit_amount),
    utilityDeposit: Number(r.utility_deposit),
    total: Number(r.total_payment ?? 0),
    state: rentalState(r.status, r.start_date, r.end_date),
    reviewed: myReviews.has(r.property_id),
    bookingFee: Number(r.booking_fee ?? 0),
    feeStatus: (r.fee_status ?? 'None') as FeeState,
  };
}

async function me(): Promise<string | null> {
  const { data } = await supabase.auth.getUser();
  return data.user?.id ?? null;
}

/** My bookings as a tenant, newest move-in first. */
export async function getMyRentals(): Promise<Rental[]> {
  const uid = await me();
  if (!uid) return [];
  await supabase.rpc('settle_booking_fees'); // return fees of tenants who have moved in
  const [{ data, error }, { data: reviews }] = await Promise.all([
    supabase.from('bookings').select(SELECT).eq('tenant_id', uid).order('start_date', { ascending: false }),
    supabase.from('reviews').select('property_id').eq('user_id', uid),
  ]);
  if (error) { console.error('Error loading rentals:', error); return []; }
  const reviewed = new Set((reviews ?? []).map((r: any) => r.property_id));
  return (data as any[]).map((r) => toRental(r, reviewed, 'tenant'));
}

/** Bookings on my listings (landlord), soonest first. */
export async function getBookingsOnMyListings(): Promise<Rental[]> {
  const uid = await me();
  if (!uid) return [];
  await supabase.rpc('settle_booking_fees');
  const { data, error } = await supabase
    .from('bookings').select(SELECT).eq('properties.landlord_id', uid).order('start_date', { ascending: true });
  if (error) { console.error('Error loading bookings:', error); return []; }
  return (data as any[]).filter((r) => r.properties?.landlord_id === uid).map((r) => toRental(r, new Set(), 'landlord'));
}

export async function bookHome(propertyId: string, startDate: string, months: number): Promise<{ ok: boolean; error: string | null; id?: string }> {
  // Only these three values are sent. The database fills in the prices, checks every rule
  // and records the (simulated) booking fee payment, which MySewa holds until move-in day.
  const { data, error } = await supabase.rpc('book_home', { p_property: propertyId, p_start: startDate, p_months: months });
  if (error) return { ok: false, error: friendly(error, 'Could not book this home. Please try again.') };
  return { ok: true, error: null, id: data as string };
}

export interface Receipt {
  id: string;
  number: string;          // short receipt number shown to people
  createdAt: string;
  paidAt: string | null;
  propertyId: string;
  propertyName: string;
  location: string;
  image: string;
  landlord: string;
  startDate: string;
  endDate: string;
  months: number;
  rent: number;
  deposit: number;
  utilityDeposit: number;
  bookingFee: number;
  feeStatus: FeeState;
  status: string;
}

/** One of my bookings, for the receipt page (RLS: only the tenant or the landlord can read it). */
export async function getReceipt(id: string): Promise<Receipt | null> {
  const { data, error } = await supabase
    .from('bookings')
    .select(`id, created_at, fee_paid_at, start_date, end_date, duration_months, rent, deposit_amount, utility_deposit, booking_fee, fee_status, status, property_id,
      properties ( name, address, city, property_images ( image_url, sort_order ), landlord:landlord_id ( name ) )`)
    .eq('id', id)
    .maybeSingle();
  if (error || !data) { if (error) console.error('Error loading receipt:', error); return null; }
  const r: any = data;
  const imgs = (r.properties?.property_images ?? []).slice().sort((a: any, b: any) => a.sort_order - b.sort_order);
  return {
    id: r.id,
    number: 'MS-' + String(r.id).replace(/-/g, '').slice(0, 8).toUpperCase(),
    createdAt: r.created_at,
    paidAt: r.fee_paid_at,
    propertyId: r.property_id,
    propertyName: r.properties?.name ?? 'Home',
    location: [r.properties?.address, r.properties?.city].filter(Boolean).join(', '),
    image: imgs[0]?.image_url ?? '',
    landlord: r.properties?.landlord?.name ?? 'Landlord',
    startDate: r.start_date,
    endDate: r.end_date,
    months: r.duration_months ?? 0,
    rent: Number(r.rent),
    deposit: Number(r.deposit_amount),
    utilityDeposit: Number(r.utility_deposit),
    bookingFee: Number(r.booking_fee ?? 0),
    feeStatus: (r.fee_status ?? 'None') as FeeState,
    status: r.status,
  };
}

export async function cancelRental(id: string): Promise<{ ok: boolean; error: string | null; feeToLandlord?: boolean }> {
  const { data, error } = await supabase.rpc('cancel_booking', { p_booking: id });
  if (error) return { ok: false, error: friendly(error, 'Could not cancel this booking. Please try again.') };
  return { ok: true, error: null, feeToLandlord: data === 'cancelled_fee_to_landlord' };
}

export async function reviewHome(propertyId: string, stars: number, comment: string): Promise<{ ok: boolean; error: string | null }> {
  if (!(stars >= 1 && stars <= 5)) return { ok: false, error: 'Please choose 1 to 5 stars.' };
  const { error } = await supabase.from('reviews').insert({ property_id: propertyId, stars, comment: comment.trim().slice(0, 2000) || null });
  if (error) return { ok: false, error: friendly(error, 'Could not save your review. Please try again.') };
  return { ok: true, error: null };
}

// ---------- calendar helpers ----------

/** Local date as YYYY-MM-DD (not UTC, so Malaysia mornings are not "yesterday"). */
export function isoDay(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Last day of a stay, the same rule as the database: start + months - 1 day. */
export function stayEnd(start: string, months: number): string {
  const [y, m, d] = start.split('-').map(Number);
  // Like PostgreSQL: Jan 31 + 1 month = Feb 28 (keep within the target month)
  const lastDay = new Date(y, m - 1 + months + 1, 0).getDate();
  const end = new Date(y, m - 1 + months, Math.min(d, lastDay));
  end.setDate(end.getDate() - 1);
  return isoDay(end);
}

/**
 * Days of a home that are fully booked (all units taken), as a Set of YYYY-MM-DD.
 * Only date ranges come from the database, never who booked.
 */
export async function getFullyBookedDays(propertyId: string): Promise<Set<string>> {
  const { data, error } = await supabase.rpc('get_booked_dates', { p_property: propertyId });
  const full = new Set<string>();
  if (error || !data) { if (error) console.error('Error loading booked dates:', error); return full; }
  const rows = data as { start_date: string; end_date: string; total_units: number }[];
  if (!rows.length) return full;
  const units = Math.max(1, rows[0].total_units ?? 1);
  const count = new Map<string, number>();
  const today = isoDay(new Date());
  for (const r of rows) {
    const d = new Date(r.start_date + 'T00:00:00');
    const last = r.end_date;
    for (let k = 0; k < 800; k++) { // at most ~2 years per booking
      const key = isoDay(d);
      if (key > last) break;
      if (key >= today) {
        const c = (count.get(key) ?? 0) + 1;
        count.set(key, c);
        if (c >= units) full.add(key);
      }
      d.setDate(d.getDate() + 1);
    }
  }
  return full;
}
