import { supabase } from './supabase';
import { DBProperty, DBPropertyFull } from './database.types';

// Everything a property card / detail page needs, joined in one request.
export const PROPERTY_FULL_SELECT = `
  *,
  property_images (id, property_id, image_url, sort_order),
  property_amenities ( property_id, amenity_id, amenities (id, name, icon_name, category) ),
  property_not_included (id, property_id, name, icon_name),
  property_stability_breakdown (*),
  property_category_ratings (*),
  property_nearby_sites (id, property_id, site_name),
  reviews (id, property_id, user_id, stars, comment, stay_duration, created_at, users:user_id (name, avatar_url)),
  users:landlord_id (id, name, email, phone, avatar_url, joined_at, is_superhost, description)
`;

// ----------------------------------------------------------------
// READ
// ----------------------------------------------------------------

/** All listings, newest first (public: anyone can browse). */
export async function getProperties(): Promise<DBPropertyFull[]> {
  const { data, error } = await supabase
    .from('properties')
    .select(PROPERTY_FULL_SELECT)
    .order('created_at', { ascending: false });

  if (error) {
    console.error('Error fetching properties:', error);
    return [];
  }
  return data as unknown as DBPropertyFull[];
}

export async function getPropertyById(id: string): Promise<DBPropertyFull | null> {
  const { data, error } = await supabase
    .from('properties')
    .select(PROPERTY_FULL_SELECT)
    .eq('id', id)
    .single();

  if (error) {
    console.error('Error fetching property:', error);
    return null;
  }
  return data as unknown as DBPropertyFull;
}

/** Listings owned by one landlord (landlord dashboard). */
export async function getPropertiesByLandlord(landlordId: string): Promise<DBPropertyFull[]> {
  const { data, error } = await supabase
    .from('properties')
    .select(PROPERTY_FULL_SELECT)
    .eq('landlord_id', landlordId)
    .order('created_at', { ascending: false });

  if (error) {
    console.error('Error fetching landlord properties:', error);
    return [];
  }
  return data as unknown as DBPropertyFull[];
}

// ----------------------------------------------------------------
// CREATE / UPDATE / DELETE  (Row Level Security allows these only
// for the landlord who owns the property)
// ----------------------------------------------------------------

export type PropertyInput = Partial<
  Omit<DBProperty, 'id' | 'landlord_id' | 'created_at' | 'updated_at' | 'rating' | 'reviews_count'>
> & { name: string; city: string; monthly_rent: number };

/** Turns a database error into a message a landlord can act on. */
export function publishErrorMessage(err: { code?: string; message?: string } | null): string {
  const code = err?.code ?? '';
  const msg = err?.message ?? '';
  if (code === 'PGRST204' || code === '42703' || /column .* does not exist|schema cache/i.test(msg)) {
    return 'The database is not up to date yet. Please run the latest SQL file (supabase/11_location.sql) in Supabase, then try again.';
  }
  if (code === '23514') {
    if (msg.includes('location')) return 'The map pin must be inside Malaysia. Please move the pin and try again.';
    if (msg.includes('postcode')) return 'The postcode must be 5 digits.';
    return 'Some details are not allowed. Please check the rent, rooms and size.';
  }
  if (code === '42501') return 'You are not allowed to add homes. Please make sure you are a landlord and logged in.';
  return 'Could not publish your home. Please check the details and try again.';
}

export async function createPropertyDetailed(
  landlordId: string,
  input: PropertyInput,
  imageUrls: string[] = []
): Promise<{ id: string | null; error: string | null }> {
  const { data, error } = await supabase
    .from('properties')
    .insert({ ...input, landlord_id: landlordId })
    .select('id')
    .single();

  if (error || !data) {
    console.error('Error creating property:', error);
    return { id: null, error: publishErrorMessage(error) };
  }

  const id = data.id as string;
  const urls = imageUrls.filter(Boolean);
  if (urls.length) {
    const { error: imgError } = await supabase
      .from('property_images')
      .insert(urls.map((image_url, sort_order) => ({ property_id: id, image_url, sort_order })));
    if (imgError) console.error('Error saving property images:', imgError);
  }
  return { id, error: null };
}

export async function createProperty(
  landlordId: string,
  input: PropertyInput,
  imageUrls: string[] = []
): Promise<string | null> {
  return (await createPropertyDetailed(landlordId, input, imageUrls)).id;
}

export async function updateProperty(id: string, updates: Partial<PropertyInput>): Promise<boolean> {
  const { error } = await supabase.from('properties').update(updates).eq('id', id);
  if (error) {
    console.error('Error updating property:', error);
    return false;
  }
  return true;
}

/** Replaces the main (first) image of a property. */
/** Saves the photo list of a home in this order (first = cover). */
export async function replacePropertyImages(id: string, urls: string[]): Promise<boolean> {
  const { error: delError } = await supabase.from('property_images').delete().eq('property_id', id);
  if (delError) { console.error('Error clearing images:', delError); return false; }
  const clean = urls.filter(Boolean);
  if (!clean.length) return true;
  const { error } = await supabase.from('property_images').insert(clean.map((image_url, sort_order) => ({ property_id: id, image_url, sort_order })));
  if (error) { console.error('Error saving images:', error); return false; }
  return true;
}

/** Update with a message the landlord can act on. */
export async function updatePropertyDetailed(id: string, updates: Partial<PropertyInput>): Promise<string | null> {
  const { data, error } = await supabase.from('properties').update(updates).eq('id', id).select('id');
  if (error) { console.error('Error updating property:', error); return publishErrorMessage(error); }
  if (!data || data.length === 0) return 'You can only edit your own homes.';
  return null;
}

export async function setPropertyMainImage(id: string, imageUrl: string): Promise<boolean> {
  await supabase.from('property_images').delete().eq('property_id', id).eq('sort_order', 0);
  const { error } = await supabase
    .from('property_images')
    .insert({ property_id: id, image_url: imageUrl, sort_order: 0 });
  if (error) {
    console.error('Error saving property image:', error);
    return false;
  }
  return true;
}

export async function deleteProperty(id: string): Promise<boolean> {
  // Child rows (images, amenities, bookings...) are removed by ON DELETE CASCADE.
  const { error } = await supabase.from('properties').delete().eq('id', id);
  if (error) {
    console.error('Error deleting property:', error);
    return false;
  }
  return true;
}

/** Replaces a property's amenity list (creates new amenity names when needed). */
export async function setPropertyAmenities(propertyId: string, names: string[]): Promise<boolean> {
  const clean = Array.from(new Set(names.map((n) => n.trim()).filter(Boolean))).slice(0, 30);

  await supabase.from('property_amenities').delete().eq('property_id', propertyId);
  if (!clean.length) return true;

  const { error: upsertError } = await supabase
    .from('amenities')
    .upsert(clean.map((name) => ({ name })), { onConflict: 'name', ignoreDuplicates: true });
  if (upsertError) console.error('Error saving amenities:', upsertError);

  const { data: rows, error: selectError } = await supabase
    .from('amenities')
    .select('id, name')
    .in('name', clean);
  if (selectError || !rows) {
    console.error('Error loading amenities:', selectError);
    return false;
  }

  const { error } = await supabase
    .from('property_amenities')
    .insert(rows.map((a) => ({ property_id: propertyId, amenity_id: a.id })));
  if (error) {
    console.error('Error linking amenities:', error);
    return false;
  }
  return true;
}

export interface MapHome {
  id: string;
  name: string;
  address: string;
  city: string;
  rent: number;
  bedrooms: number;
  bathrooms: number;
  score: number | null;
  verified: boolean;
  status: string;
  image: string;
  lat: number | null;
  lng: number | null;
}

/** Light list of homes for the map page (only the fields the map needs). */
export async function getMapHomes(): Promise<MapHome[]> {
  const { data, error } = await supabase
    .from('properties')
    .select('id, name, address, city, state, monthly_rent, bedrooms, bathrooms, stability_score, is_verified, status, latitude, longitude, property_images (image_url, sort_order)')
    .order('created_at', { ascending: false });
  if (error) { console.error('Error loading map homes:', error); return []; }
  return (data as any[]).map((r) => {
    const imgs = (r.property_images ?? []).slice().sort((a: any, b: any) => a.sort_order - b.sort_order);
    return {
      id: r.id,
      name: r.name,
      address: [r.address, r.city, r.state].filter(Boolean).join(', '),
      city: r.city ?? '',
      rent: Number(r.monthly_rent),
      bedrooms: r.bedrooms ?? 0,
      bathrooms: r.bathrooms ?? 0,
      score: r.stability_score,
      verified: !!r.is_verified,
      status: r.status ?? 'Vacant',
      image: imgs[0]?.image_url ?? '',
      lat: r.latitude,
      lng: r.longitude,
    };
  });
}

export interface ListingHome {
  id: string;
  name: string;
  area: string;       // address, city, state
  city: string;
  rent: number;
  bedrooms: number;
  bathrooms: number;
  sqft: number | null;
  type: string | null;
  score: number | null;
  verified: boolean;
  pets: boolean;
  transit: boolean;
  maintenance: boolean;
  image: string;
  createdAt: string;
}

/** All homes for the Find homes page (only the fields the cards need). */
export async function getListingHomes(): Promise<ListingHome[]> {
  const { data, error } = await supabase
    .from('properties')
    .select('id, name, address, city, state, monthly_rent, bedrooms, bathrooms, sqft, property_type, stability_score, is_verified, pet_friendly, transit_friendly, status, created_at, property_images (image_url, sort_order)')
    .order('created_at', { ascending: false });
  if (error) { console.error('Error loading homes:', error); return []; }
  return (data as any[]).map((r) => {
    const imgs = (r.property_images ?? []).slice().sort((a: any, b: any) => a.sort_order - b.sort_order);
    return {
      id: r.id,
      name: r.name,
      area: [r.address, r.city, r.state].filter(Boolean).join(', '),
      city: r.city ?? '',
      rent: Number(r.monthly_rent),
      bedrooms: r.bedrooms ?? 0,
      bathrooms: r.bathrooms ?? 0,
      sqft: r.sqft,
      type: r.property_type,
      score: r.stability_score,
      verified: !!r.is_verified,
      pets: !!r.pet_friendly,
      transit: !!r.transit_friendly,
      maintenance: r.status === 'Maintenance',
      image: imgs[0]?.image_url ?? '',
      createdAt: r.created_at,
    };
  });
}
