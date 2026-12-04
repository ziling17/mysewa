/**
 * Map helpers: OpenStreetMap (free, no API key).
 * Address search uses Nominatim. Its rules: at most 1 request per second and
 * only when the user asks, so we search on button press, never on every key.
 */

export interface LatLng { lat: number; lng: number }

export interface PlaceResult {
  lat: number;
  lng: number;
  label: string;
  postcode?: string;
  state?: string;
}

/** Same box as the database check: the pin must be in Malaysia. */
export function inMalaysia(p: LatLng): boolean {
  return p.lat >= 0.5 && p.lat <= 7.8 && p.lng >= 99 && p.lng <= 119.8;
}

export const MALAYSIA_CENTER: LatLng = { lat: 4.2, lng: 102.0 };

export const MALAYSIA_STATES = [
  'Johor', 'Kedah', 'Kelantan', 'Melaka', 'Negeri Sembilan', 'Pahang', 'Perak', 'Perlis', 'Pulau Pinang',
  'Sabah', 'Sarawak', 'Selangor', 'Terengganu', 'Kuala Lumpur', 'Labuan', 'Putrajaya',
];

let lastSearch = 0;

export interface AddressParts { address: string; postcode: string; city: string; state: string }
export type MatchLevel = 'exact' | 'street' | 'postcode' | 'city';

/** Removes the house / lot / unit number, e.g. "No. 23, Jalan Mawar" -> "Jalan Mawar". */
export function withoutHouseNumber(address: string): string {
  return address
    .replace(/^\s*(no\.?|lot|unit|blok|block)?\s*[a-z]?-?\d+[a-z]?(-\d+)*[a-z]?\s*,?\s*/i, '')
    .replace(/^\s*,\s*/, '')
    .trim();
}

/**
 * Finds the address, trying wider searches when the exact one is not known to the map:
 * full address -> without house number -> postcode + city -> city + state.
 */
export async function searchAddress(p: AddressParts): Promise<{ results: PlaceResult[]; level: MatchLevel } | null> {
  const join = (...xs: string[]) => xs.map((x) => x.trim()).filter(Boolean).join(', ');
  const tidy = (x: string) => x.replace(/([a-z])(\d)/gi, '$1 $2').replace(/\s+/g, ' ').trim(); // "Mutiara2" -> "Mutiara 2"
  const street = tidy(withoutHouseNumber(p.address));
  // Each part of the address on its own, e.g. "Lorong Mutiara 2", "Taman Mutiara", "Kampung Cina"
  const parts = street.split(',').map((x) => x.trim()).filter((x) => x.length >= 4 && !/^\d+$/.test(x));
  const tries: [MatchLevel, string][] = [
    ['exact', join(tidy(p.address), p.postcode, p.city, p.state)],
    ['street', join(street, p.city, p.state)],
    ...parts.map((part): [MatchLevel, string] => ['street', join(part, p.city, p.state)]),
    ...parts.map((part): [MatchLevel, string] => ['street', join(part, p.postcode)]),
    ['postcode', join(p.postcode, p.city, p.state)],
    ['city', join(p.city, p.state)],
  ];
  const seen = new Set<string>();
  for (const [level, q] of tries) {
    if (q.length < 3 || seen.has(q)) continue;
    seen.add(q);
    const results = await searchPlace(q);
    if (results.length) return { results, level };
  }
  return null;
}

export async function searchPlace(query: string): Promise<PlaceResult[]> {
  const q = query.trim().slice(0, 200);
  if (q.length < 3) return [];
  const wait = 1100 - (Date.now() - lastSearch);
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  lastSearch = Date.now();
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&countrycodes=my&limit=5&q=${encodeURIComponent(q)}`;
  const res = await fetch(url, { headers: { Accept: 'application/json', 'Accept-Language': 'en' } });
  if (!res.ok) throw new Error('Map search is not available right now.');
  const data = (await res.json()) as any[];
  return data
    .map((d) => ({
      lat: Number(d.lat),
      lng: Number(d.lon),
      label: String(d.display_name ?? '').slice(0, 200),
      postcode: /^\d{5}$/.test(d.address?.postcode ?? '') ? d.address.postcode : undefined,
      state: d.address?.state,
    }))
    .filter((r) => Number.isFinite(r.lat) && Number.isFinite(r.lng) && inMalaysia(r));
}

export const googleMapsLink = (p: LatLng) => `https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lng}`;
export const directionsLink = (p: LatLng) => `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}`;
export const googleSearchLink = (address: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;

export interface PlaceDetails { city?: string; postcode?: string; state?: string }

/** Turn a pin into city / postcode / state (OpenStreetMap reverse search). */
export async function reversePlace(p: LatLng): Promise<PlaceDetails> {
  const wait = 1100 - (Date.now() - lastSearch);
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  lastSearch = Date.now();
  const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=16&lat=${p.lat}&lon=${p.lng}`;
  const res = await fetch(url, { headers: { Accept: 'application/json', 'Accept-Language': 'en' } });
  if (!res.ok) return {};
  const a = (await res.json())?.address ?? {};
  const city = a.city || a.town || a.municipality || a.village || a.suburb || a.county;
  return {
    city: typeof city === 'string' ? city.slice(0, 60) : undefined,
    postcode: /^\d{5}$/.test(a.postcode ?? '') ? a.postcode : undefined,
    state: typeof a.state === 'string' ? a.state : undefined,
  };
}

/** Match an OpenStreetMap state name to our list ("Penang" -> "Pulau Pinang"). */
export function matchState(name?: string): string | undefined {
  if (!name) return undefined;
  const n = name.toLowerCase();
  if (n.includes('penang') || n.includes('pinang')) return 'Pulau Pinang';
  if (n.includes('malacca')) return 'Melaka';
  return MALAYSIA_STATES.find((s) => n.includes(s.toLowerCase()));
}

/** Main cities and towns, with their state (used to keep city and state in step). */
export const CITY_STATE: Record<string, string> = {
  'Johor Bahru': 'Johor', 'Iskandar Puteri': 'Johor', 'Skudai': 'Johor', 'Batu Pahat': 'Johor', 'Parit Raja': 'Johor', 'Muar': 'Johor', 'Kluang': 'Johor', 'Segamat': 'Johor', 'Pontian': 'Johor', 'Kulai': 'Johor', 'Pasir Gudang': 'Johor',
  'Alor Setar': 'Kedah', 'Sungai Petani': 'Kedah', 'Kulim': 'Kedah', 'Langkawi': 'Kedah',
  'Kota Bharu': 'Kelantan',
  'Melaka': 'Melaka', 'Ayer Keroh': 'Melaka', 'Alor Gajah': 'Melaka',
  'Seremban': 'Negeri Sembilan', 'Nilai': 'Negeri Sembilan', 'Port Dickson': 'Negeri Sembilan',
  'Kuantan': 'Pahang', 'Bentong': 'Pahang', 'Temerloh': 'Pahang',
  'Ipoh': 'Perak', 'Taiping': 'Perak', 'Teluk Intan': 'Perak', 'Sitiawan': 'Perak', 'Kampar': 'Perak',
  'Kangar': 'Perlis',
  'George Town': 'Pulau Pinang', 'Bayan Lepas': 'Pulau Pinang', 'Butterworth': 'Pulau Pinang', 'Bukit Mertajam': 'Pulau Pinang',
  'Kota Kinabalu': 'Sabah', 'Sandakan': 'Sabah', 'Tawau': 'Sabah',
  'Kuching': 'Sarawak', 'Miri': 'Sarawak', 'Sibu': 'Sarawak', 'Bintulu': 'Sarawak',
  'Shah Alam': 'Selangor', 'Petaling Jaya': 'Selangor', 'Subang Jaya': 'Selangor', 'Cyberjaya': 'Selangor', 'Klang': 'Selangor', 'Kajang': 'Selangor', 'Puchong': 'Selangor', 'Bangi': 'Selangor', 'Seri Kembangan': 'Selangor', 'Rawang': 'Selangor', 'Sepang': 'Selangor',
  'Kuala Terengganu': 'Terengganu',
  'Kuala Lumpur': 'Kuala Lumpur', 'Labuan': 'Labuan', 'Putrajaya': 'Putrajaya',
};

export const FEDERAL_TERRITORIES = ['Kuala Lumpur', 'Labuan', 'Putrajaya'];

/** State of a known city, or undefined for a city not in our list. */
export function stateForCity(city: string): string | undefined {
  const c = city.trim().toLowerCase();
  const key = Object.keys(CITY_STATE).find((k) => k.toLowerCase() === c);
  return key ? CITY_STATE[key] : undefined;
}

/**
 * Which state(s) a Malaysian postcode belongs to (from its first two digits).
 * Some ranges are shared (e.g. 68xxx is in both Kuala Lumpur and Selangor).
 */
export function statesForPostcode(postcode: string): string[] {
  if (!/^\d{5}$/.test(postcode)) return [];
  const n = Number(postcode.slice(0, 2));
  const ranges: [number, number, string[]][] = [
    [1, 2, ['Perlis']], [5, 9, ['Kedah']], [10, 14, ['Pulau Pinang']], [15, 18, ['Kelantan']],
    [20, 24, ['Terengganu']], [25, 28, ['Pahang']], [30, 36, ['Perak']], [39, 39, ['Pahang']],
    [40, 48, ['Selangor']], [49, 49, ['Pahang']], [50, 61, ['Kuala Lumpur']], [62, 62, ['Putrajaya']],
    [63, 64, ['Selangor']], [68, 68, ['Kuala Lumpur', 'Selangor']], [69, 69, ['Pahang']], [70, 73, ['Negeri Sembilan']],
    [75, 78, ['Melaka']], [79, 86, ['Johor']], [87, 87, ['Labuan']], [88, 91, ['Sabah']], [93, 98, ['Sarawak']],
  ];
  const hit = ranges.find(([a, b]) => n >= a && n <= b);
  return hit ? hit[2] : [];
}

/**
 * Reads a location from what the landlord pasted from Google Maps:
 *   "4.2155, 100.6988"   (coordinates: right-click / long-press on Google Maps)
 *   https://www.google.com/maps/place/.../@4.2155,100.6988,17z/...!3d4.2155!4d100.6988
 *   https://maps.google.com/?q=4.2155,100.6988
 * Short links (maps.app.goo.gl) cannot be read in the browser.
 */
export function parseLocation(text: string): LatLng | 'short-link' | null {
  const t = text.trim();
  if (/goo\.gl|maps\.app/i.test(t)) return 'short-link';
  const patterns = [
    /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/, // exact place in a Google Maps link
    /[?&](?:q|query|ll|destination)=(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/,
    /@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/,
    /^\(?\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*\)?$/,
  ];
  for (const re of patterns) {
    const m = t.match(re);
    if (m) {
      const p = { lat: Number(m[1]), lng: Number(m[2]) };
      if (Number.isFinite(p.lat) && Number.isFinite(p.lng)) return p;
    }
  }
  return null;
}

/** Straight-line distance in km between two points. */
export function distanceKm(a: LatLng, b: LatLng): number {
  const R = 6371, toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat), dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
