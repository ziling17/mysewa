/** "Location" section on a home's page: map with the pin + Google Maps links. */

import { MapPin, Navigation, ExternalLink } from 'lucide-react';
import MapView from './MapView';
import { directionsLink, googleMapsLink, googleSearchLink } from '../lib/location';

interface Props {
  lat: number | null;
  lng: number | null;
  address: string;
}

export default function HomeLocation({ lat, lng, address }: Props) {
  const pin = lat != null && lng != null ? { lat, lng } : null;
  const link = 'h-9 px-3 rounded-xl border border-slate-200 bg-white text-sm font-semibold hover:bg-slate-50 inline-flex items-center gap-1.5';
  return (
    <section id="location" className="space-y-3 scroll-mt-24">
      <h2 className="text-xl font-bold text-slate-900">Location</h2>
      <p className="text-slate-600 flex gap-1.5"><MapPin size={18} className="shrink-0 mt-0.5 text-blue-600" /> {address}</p>
      {pin ? (
        <>
          <MapView value={pin} className="h-72" />
          <div className="flex flex-wrap gap-2">
            <a href={directionsLink(pin)} target="_blank" rel="noopener noreferrer" className={link}><Navigation size={15} /> Directions</a>
            <a href={googleMapsLink(pin)} target="_blank" rel="noopener noreferrer" className={link}><ExternalLink size={15} /> Open in Google Maps</a>
          </div>
        </>
      ) : (
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 text-sm text-slate-600 flex flex-wrap items-center justify-between gap-3">
          <span>The landlord has not pinned this home on the map yet.</span>
          <a href={googleSearchLink(address)} target="_blank" rel="noopener noreferrer" className={link}><ExternalLink size={15} /> Search on Google Maps</a>
        </div>
      )}
    </section>
  );
}
