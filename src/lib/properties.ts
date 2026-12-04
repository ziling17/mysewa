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

export async function createProperty(
  landlordId: string,
  input: PropertyInput,
  imageUrls: string[] = []
): Promise<string | null> {
  const { data, error } = await supabase
    .from('properties')
    .insert({ ...input, landlord_id: landlordId })
    .select('id')
    .single();

  if (error || !data) {
    console.error('Error creating property:', error);
    return null;
  }

  const id = data.id as string;
  const urls = imageUrls.filter(Boolean);
  if (urls.length) {
    const { error: imgError } = await supabase
      .from('property_images')
      .insert(urls.map((image_url, sort_order) => ({ property_id: id, image_url, sort_order })));
    if (imgError) console.error('Error saving property images:', imgError);
  }
  return id;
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
