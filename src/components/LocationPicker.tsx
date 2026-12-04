/**
 * Pin the home on the map (Add property, step 1).
 * The landlord can: find the typed address, drag the pin or click the map,
 * or use their current location (only when they press the button).
 */

import { useState } from 'react';
import { Search, LocateFixed, Loader2, Trash2, AlertCircle, CheckCircle, Link as LinkIcon } from 'lucide-react';
import MapView from './MapView';
import { AddressParts, LatLng, MatchLevel, PlaceDetails, PlaceResult, inMalaysia, parseLocation, reversePlace, searchAddress } from '../lib/location';

interface Props {
  value: LatLng | null;
  onChange: (p: LatLng | null) => void;
  /** The address the landlord typed */
  address: AddressParts;
  /** Fills postcode / state when a search result has them */
  onDetails?: (d: PlaceDetails) => void;
}

export default function LocationPicker({ value, onChange, address, onDetails }: Props) {
  const [busy, setBusy] = useState<'search' | 'gps' | null>(null);
  const [results, setResults] = useState<PlaceResult[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [level, setLevel] = useState<MatchLevel>('exact');
  const [pasted, setPasted] = useState('');
  const [showPaste, setShowPaste] = useState(false);

  const set = (p: LatLng) => {
    if (!inMalaysia(p)) return setMsg('The pin must be in Malaysia.');
    setMsg(null);
    const rounded = { lat: Math.round(p.lat * 1e6) / 1e6, lng: Math.round(p.lng * 1e6) / 1e6 };
    onChange(rounded);
    return rounded;
  };

  /** Pin placed by hand or GPS: look up city, postcode and state for empty fields. */
  const setAndDescribe = (p: LatLng) => {
    const placed = set(p);
    if (placed && onDetails) reversePlace(placed).then(onDetails).catch(() => {});
  };

  const find = async () => {
    setMsg(null);
    setInfo(null);
    setResults([]);
    if (!address.city.trim() && !address.address.trim()) return setMsg('Type the address and city first.');
    setBusy('search');
    try {
      const found = await searchAddress(address);
      if (!found) return setMsg('Could not find this place on the map. Click the map or drag the pin to your home.');
      setLevel(found.level);
      if (found.results.length === 1 || found.level !== 'exact') choose(found.results[0], found.level);
      else setResults(found.results);
    } catch {
      setMsg('Map search is not available right now. You can still click the map to place the pin.');
    } finally {
      setBusy(null);
    }
  };

  const AREA: Record<MatchLevel, string | null> = {
    exact: null,
    street: 'Found the street or taman, not the house number.',
    postcode: 'Found the postcode area only.',
    city: 'Found the city only.',
  };
  const choose = (r: PlaceResult, lv: MatchLevel = level) => {
    setResults([]);
    set(r);
    const note = AREA[lv];
    setInfo(note ? `${note} Please drag the pin to your exact building.` : 'Found it. Check the pin is on the right building.');
    onDetails?.({ postcode: r.postcode, state: r.state });
  };

  const usePasted = () => {
    setMsg(null);
    const r = parseLocation(pasted);
    if (r === 'short-link') return setMsg('Short links cannot be read. In Google Maps, right-click (or long-press on phone) your home and copy the numbers like 4.2155, 100.6988.');
    if (!r) return setMsg('Could not read a location. Paste a Google Maps link or numbers like 4.2155, 100.6988.');
    if (!inMalaysia(r)) return setMsg('That location is outside Malaysia.');
    setAndDescribe(r);
    setInfo('Pin placed from Google Maps. Check it is on your building.');
    setPasted('');
    setShowPaste(false);
  };

  const useMyLocation = () => {
    setMsg(null);
    if (!navigator.geolocation) return setMsg('Your browser cannot share location.');
    setBusy('gps');
    navigator.geolocation.getCurrentPosition(
      (pos) => { setBusy(null); setAndDescribe({ lat: pos.coords.latitude, lng: pos.coords.longitude }); },
      (err) => { setBusy(null); setMsg(err.code === err.PERMISSION_DENIED ? 'Location permission was blocked. Allow it in your browser, or search the address instead.' : 'Could not get your location. Please search the address instead.'); },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 },
    );
  };

  const btn = 'h-9 px-3 rounded-xl border border-slate-200 bg-white text-sm font-semibold hover:bg-slate-50 cursor-pointer flex items-center gap-1.5 disabled:opacity-50';

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={find} disabled={!!busy} className={btn}>
          {busy === 'search' ? <Loader2 size={15} className="animate-spin" /> : <Search size={15} />} Find address on map
        </button>
        <button type="button" onClick={useMyLocation} disabled={!!busy} className={btn}>
          {busy === 'gps' ? <Loader2 size={15} className="animate-spin" /> : <LocateFixed size={15} />} I am at the home now
        </button>
        <button type="button" onClick={() => { setShowPaste((v) => !v); setMsg(null); }} className={btn}>
          <LinkIcon size={15} /> Paste from Google Maps
        </button>
        {value && (
          <button type="button" onClick={() => onChange(null)} className={`${btn} text-red-600 border-red-200 hover:bg-red-50`}>
            <Trash2 size={15} /> Remove pin
          </button>
        )}
      </div>

      {showPaste && (
        <div className="border border-slate-200 rounded-xl p-3 bg-slate-50 space-y-2">
          <p className="text-xs text-slate-600">
            1) Open Google Maps and find your home. 2) Right-click it (on phone: long-press) and tap the numbers to copy them, or copy the page link. 3) Paste here.
          </p>
          <div className="flex gap-2">
            <input value={pasted} onChange={(e) => setPasted(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); usePasted(); } }}
              maxLength={2000} placeholder="e.g. 4.2155, 100.6988 or a Google Maps link" aria-label="Google Maps link or coordinates"
              className="flex-1 h-10 px-3 bg-white border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-600" />
            <button type="button" onClick={usePasted} disabled={!pasted.trim()} className="h-10 px-4 rounded-xl bg-blue-600 text-white text-sm font-semibold disabled:opacity-40 cursor-pointer">Place pin</button>
          </div>
        </div>
      )}

      {results.length > 0 && (
        <ul className="border border-slate-200 rounded-xl divide-y divide-slate-100 bg-white text-sm">
          <li className="px-3 py-2 text-xs font-semibold text-slate-500">Which one is it?</li>
          {results.map((r, i) => (
            <li key={i}>
              <button type="button" onClick={() => choose(r, 'exact')} className="w-full text-left px-3 py-2 hover:bg-blue-50 cursor-pointer">{r.label}</button>
            </li>
          ))}
        </ul>
      )}

      {info && !msg && <p className="text-sm text-blue-700 flex gap-1.5"><CheckCircle size={15} className="shrink-0 mt-0.5" /> {info}</p>}
      {msg && <p className="text-sm text-amber-700 flex gap-1.5"><AlertCircle size={15} className="shrink-0 mt-0.5" /> {msg}</p>}

      <MapView value={value} onChange={setAndDescribe} editable className="h-72" />

      <p className="text-xs text-slate-500 flex gap-1.5">
        {value
          ? <><CheckCircle size={14} className="text-green-600 shrink-0 mt-0.5" /> Pin placed. Drag it or click the map to move it to the exact building. Tenants will see this pin.</>
          : 'Click the map to place the pin, or use the buttons above. Optional, but homes with a pin are easier to find.'}
      </p>
    </div>
  );
}
