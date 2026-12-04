/**
 * Map of homes (/map): every home that has a map pin, with price markers.
 * Filters: search, max rent, bedrooms. "Near me" sorts by distance.
 * Landlord text (names, addresses) is only shown through React, never put
 * into map HTML, so it cannot inject code.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Search, LocateFixed, Loader2, MapPin, BedDouble, Bath, ShieldCheck, X, List, Map as MapIcon, ArrowRight } from 'lucide-react';
import Header from '../components/Header';
import Footer from '../components/Footer';
import Dropdown from '../components/Dropdown';
import { validateSession } from '../utils/sessionUtils';
import { UserSession } from '../types';
import { getMapHomes, MapHome } from '../lib/properties';
import { LatLng, MALAYSIA_CENTER, distanceKm, inMalaysia } from '../lib/location';

const formatRM = (n: number) => new Intl.NumberFormat('en-MY', { style: 'currency', currency: 'MYR', maximumFractionDigits: 0 }).format(n);
const shortRM = (n: number) => (n >= 1000 ? `RM ${(Math.round(n / 100) / 10).toString()}k` : `RM ${Math.round(n)}`);

const RENT_OPTIONS = [
  { value: '0', label: 'Any rent' },
  { value: '500', label: 'Up to RM 500' },
  { value: '1000', label: 'Up to RM 1,000' },
  { value: '1500', label: 'Up to RM 1,500' },
  { value: '2000', label: 'Up to RM 2,000' },
  { value: '3000', label: 'Up to RM 3,000' },
  { value: '5000', label: 'Up to RM 5,000' },
];
const BED_OPTIONS = [
  { value: '0', label: 'Any bedrooms' },
  { value: '1', label: '1+ bedrooms' },
  { value: '2', label: '2+ bedrooms' },
  { value: '3', label: '3+ bedrooms' },
  { value: '4', label: '4+ bedrooms' },
];

function priceIcon(rent: number, active: boolean) {
  // Only a number goes into this HTML (no landlord text).
  return L.divIcon({
    className: '',
    html: `<div style="transform:translate(-50%,-100%);display:inline-block;white-space:nowrap;padding:4px 10px;border-radius:999px;font:600 13px Inter,sans-serif;box-shadow:0 2px 6px rgba(0,0,0,.25);border:2px solid ${active ? '#1d4ed8' : '#fff'};background:${active ? '#2563eb' : '#fff'};color:${active ? '#fff' : '#0f172a'}">${shortRM(rent)}</div>`,
    iconSize: [0, 0],
  });
}

export default function MapPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const focusId = params.get('home'); // opened from a home's "View Map"
  const [session] = useState<UserSession | null>(() => {
    try {
      const saved = localStorage.getItem('mysewa_session');
      const parsed = saved ? (JSON.parse(saved) as UserSession) : null;
      return validateSession(parsed) ? parsed : null;
    } catch {
      return null;
    }
  });

  const [homes, setHomes] = useState<MapHome[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [maxRent, setMaxRent] = useState('0');
  const [minBeds, setMinBeds] = useState('0');
  const [selected, setSelected] = useState<string | null>(null);
  const [me, setMe] = useState<LatLng | null>(null);
  const [locating, setLocating] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [mobileView, setMobileView] = useState<'map' | 'list'>('map');

  const boxRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);
  const meRef = useRef<L.CircleMarker | null>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const fittedRef = useRef(false);

  useEffect(() => {
    getMapHomes().then((h) => { setHomes(h); setLoading(false); });
  }, []);

  const pinned = homes.filter((h) => h.lat != null && h.lng != null);
  const noPin = homes.length - pinned.length;

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = pinned
      .filter((h) => !q || h.name.toLowerCase().includes(q) || h.address.toLowerCase().includes(q))
      .filter((h) => maxRent === '0' || h.rent <= Number(maxRent))
      .filter((h) => h.bedrooms >= Number(minBeds))
      .map((h) => ({ ...h, km: me ? distanceKm(me, { lat: h.lat!, lng: h.lng! }) : null }));
    if (me) list.sort((a, b) => (a.km ?? 0) - (b.km ?? 0));
    return list;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [homes, query, maxRent, minBeds, me]);

  // Create the map once
  useEffect(() => {
    if (!boxRef.current || mapRef.current) return;
    const map = L.map(boxRef.current, { center: [MALAYSIA_CENTER.lat, MALAYSIA_CENTER.lng], zoom: 6 });
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
    }).addTo(map);
    layerRef.current = L.layerGroup().addTo(map);
    map.on('click', () => setSelected(null));
    mapRef.current = map;
    const t = setTimeout(() => map.invalidateSize(), 200);
    return () => { clearTimeout(t); map.remove(); mapRef.current = null; };
  }, []);

  // Redraw markers when the list or the selection changes
  useEffect(() => {
    const map = mapRef.current, layer = layerRef.current;
    if (!map || !layer) return;
    layer.clearLayers();
    shown.forEach((h) => {
      const m = L.marker([h.lat!, h.lng!], { icon: priceIcon(h.rent, h.id === selected), zIndexOffset: h.id === selected ? 1000 : 0, keyboard: true, title: h.name });
      m.on('click', (e) => { L.DomEvent.stopPropagation(e); setSelected(h.id); });
      m.addTo(layer);
    });
    // First load: zoom to the home we came from, or show all homes
    if (!fittedRef.current && shown.length) {
      fittedRef.current = true;
      const focus = focusId ? shown.find((h) => h.id === focusId) : null;
      if (focus) {
        map.setView([focus.lat!, focus.lng!], 15);
        setSelected(focus.id);
      } else {
        map.fitBounds(L.latLngBounds(shown.map((h) => [h.lat!, h.lng!] as [number, number])), { padding: [40, 40], maxZoom: 15 });
      }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown, selected]);

  // Keep the selected home in view (map + list)
  useEffect(() => {
    if (!selected) return;
    const h = shown.find((x) => x.id === selected);
    if (h && mapRef.current) mapRef.current.panTo([h.lat!, h.lng!]);
    listRef.current?.querySelector(`[data-id="${selected}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected]);

  useEffect(() => { mapRef.current?.invalidateSize(); }, [mobileView]);

  const nearMe = () => {
    setNotice(null);
    if (!navigator.geolocation) return setNotice('Your browser cannot share location.');
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        const p = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        if (!inMalaysia(p)) return setNotice('You seem to be outside Malaysia, so distances are not shown.');
        setMe(p);
        const map = mapRef.current;
        if (map) {
          meRef.current?.remove();
          meRef.current = L.circleMarker([p.lat, p.lng], { radius: 8, color: '#fff', weight: 3, fillColor: '#16a34a', fillOpacity: 1 }).addTo(map).bindTooltip('You are here');
          map.setView([p.lat, p.lng], 12);
        }
      },
      (err) => { setLocating(false); setNotice(err.code === err.PERMISSION_DENIED ? 'Location permission was blocked. Allow it in your browser to sort homes by distance.' : 'Could not get your location.'); },
      { enableHighAccuracy: false, timeout: 10000 },
    );
  };

  const sel = shown.find((h) => h.id === selected) ?? null;
  const field = 'h-11 w-full px-4 bg-white border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-600';

  return (
    <div className="min-h-screen bg-surface font-sans text-on-surface flex flex-col">
      <Header onNavigate={() => navigate(session ? '/home' : '/')} activeSection="" userProfile={session ? { name: session.name, score: 0, role: session.role } : undefined} showRegister={!session} />

      <main className="flex-grow w-full max-w-7xl mx-auto px-4 md:px-6 py-8 space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h1 className="text-3xl font-extrabold tracking-tight">Map</h1>
          <p className="text-sm text-slate-500">
            {loading ? 'Loading homes...' : `${shown.length} home${shown.length === 1 ? '' : 's'} on the map`}
            {!loading && noPin > 0 && <> · <button onClick={() => navigate('/properties')} className="text-blue-700 font-semibold hover:underline cursor-pointer">{noPin} more without a pin</button></>}
          </p>
        </div>

        {/* Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-[1fr_200px_200px_auto] gap-3">
          <div className="relative">
            <Search size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search name or area, e.g. Batu Pahat" aria-label="Search homes" className={`${field} pl-10`} />
          </div>
          <Dropdown id="map-rent" value={maxRent} onChange={setMaxRent} options={RENT_OPTIONS} className={field} />
          <Dropdown id="map-beds" value={minBeds} onChange={setMinBeds} options={BED_OPTIONS} className={field} />
          <button onClick={nearMe} disabled={locating} className="h-11 px-4 rounded-xl border border-slate-200 bg-white text-sm font-semibold hover:bg-slate-50 cursor-pointer flex items-center justify-center gap-2 disabled:opacity-50">
            {locating ? <Loader2 size={16} className="animate-spin" /> : <LocateFixed size={16} />} {me ? 'Sorted by distance' : 'Near me'}
          </button>
        </div>
        {notice && <p className="text-sm text-amber-700">{notice}</p>}
        {!loading && focusId && homes.some((h) => h.id === focusId) && !pinned.some((h) => h.id === focusId) && (
          <p className="text-sm text-amber-700">This home is not pinned on the map yet, so it is not shown here.</p>
        )}

        {/* Phone: switch between map and list */}
        <div className="flex lg:hidden bg-slate-100 rounded-xl p-1 w-fit text-sm">
          {(['map', 'list'] as const).map((v) => (
            <button key={v} onClick={() => setMobileView(v)} className={`h-9 px-4 rounded-lg font-semibold flex items-center gap-1.5 cursor-pointer ${mobileView === v ? 'bg-white shadow-sm' : 'text-slate-500'}`}>
              {v === 'map' ? <MapIcon size={15} /> : <List size={15} />} {v === 'map' ? 'Map' : 'List'}
            </button>
          ))}
        </div>

        <div className="grid lg:grid-cols-[380px_1fr] gap-4 lg:h-[70vh]">
          {/* List */}
          <ul ref={listRef} className={`${mobileView === 'list' ? 'block' : 'hidden'} lg:block overflow-y-auto space-y-3 pr-1 max-h-[70vh]`}>
            {!loading && shown.length === 0 && (
              <li className="bg-white border border-slate-200 rounded-2xl p-6 text-sm text-slate-500 text-center">
                {pinned.length === 0 ? 'No homes are pinned on the map yet.' : 'No homes match your filters.'}
              </li>
            )}
            {shown.map((h) => (
              <li key={h.id} data-id={h.id}>
                <button onClick={() => { setSelected(h.id); setMobileView('map'); }}
                  className={`w-full text-left bg-white border rounded-2xl overflow-hidden flex gap-3 p-2.5 cursor-pointer transition-colors ${h.id === selected ? 'border-blue-500 ring-2 ring-blue-100' : 'border-slate-200 hover:border-slate-300'}`}>
                  <div className="w-24 h-20 rounded-xl bg-slate-100 overflow-hidden shrink-0">
                    {h.image && <img src={h.image} alt="" className="w-full h-full object-cover" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-sm truncate">{h.name}</p>
                    <p className="text-xs text-slate-500 truncate flex items-center gap-1"><MapPin size={12} className="shrink-0" /> {h.address}</p>
                    <p className="text-sm font-bold text-blue-700 mt-1">{formatRM(h.rent)}<span className="text-xs font-normal text-slate-500"> /month</span></p>
                    <p className="text-xs text-slate-500 flex items-center gap-2">
                      <span className="flex items-center gap-0.5"><BedDouble size={12} /> {h.bedrooms}</span>
                      <span className="flex items-center gap-0.5"><Bath size={12} /> {h.bathrooms}</span>
                      {h.km != null && <span className="font-semibold text-green-700">{h.km < 1 ? `${Math.round(h.km * 1000)} m` : `${h.km.toFixed(1)} km`} away</span>}
                    </p>
                  </div>
                </button>
              </li>
            ))}
          </ul>

          {/* Map */}
          <div className={`${mobileView === 'map' ? 'block' : 'hidden'} lg:block relative h-[65vh] lg:h-full`}>
            <div ref={boxRef} className="w-full h-full rounded-2xl border border-slate-200 overflow-hidden isolate z-0" role="application" aria-label="Map of homes" />

            {sel && (
              <div className="absolute left-3 right-3 bottom-3 sm:left-auto sm:w-80 z-10 bg-white rounded-2xl shadow-xl border border-slate-200 overflow-hidden">
                <button onClick={() => setSelected(null)} aria-label="Close" className="absolute top-2 right-2 w-7 h-7 rounded-full bg-white/95 shadow flex items-center justify-center cursor-pointer z-10"><X size={15} /></button>
                {sel.image && <img src={sel.image} alt="" className="w-full h-32 object-cover" />}
                <div className="p-4 space-y-1.5">
                  <p className="font-bold truncate">{sel.name}</p>
                  <p className="text-xs text-slate-500 truncate">{sel.address}</p>
                  <div className="flex items-center justify-between">
                    <p className="font-bold text-blue-700">{formatRM(sel.rent)}<span className="text-xs font-normal text-slate-500"> /month</span></p>
                    {sel.score != null && <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">{sel.score} Score</span>}
                  </div>
                  <p className="text-xs text-slate-500 flex items-center gap-2">
                    {sel.bedrooms} bed · {sel.bathrooms} bath
                    {sel.verified && <span className="flex items-center gap-0.5 text-green-700"><ShieldCheck size={12} /> Verified</span>}
                    {sel.status === 'Maintenance' && <span className="text-amber-700">Under maintenance</span>}
                  </p>
                  <button onClick={() => navigate(`/property/${sel.id}`)} className="mt-1 w-full h-10 rounded-xl bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 cursor-pointer flex items-center justify-center gap-1.5">
                    View home <ArrowRight size={15} />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
