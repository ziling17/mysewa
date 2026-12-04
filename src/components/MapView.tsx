/**
 * Small Leaflet map with one pin (OpenStreetMap tiles).
 * editable = the pin can be dragged, or moved by clicking the map.
 */

import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { LatLng, MALAYSIA_CENTER } from '../lib/location';

const pinIcon = L.divIcon({
  className: '',
  html: `<svg width="34" height="44" viewBox="0 0 24 32" xmlns="http://www.w3.org/2000/svg"><path d="M12 0C5.4 0 0 5.3 0 11.9 0 20.8 12 32 12 32s12-11.2 12-20.1C24 5.3 18.6 0 12 0z" fill="#2563eb"/><circle cx="12" cy="12" r="4.5" fill="#fff"/></svg>`,
  iconSize: [34, 44],
  iconAnchor: [17, 44],
});

interface MapViewProps {
  value: LatLng | null;
  onChange?: (p: LatLng) => void;
  editable?: boolean;
  className?: string;
}

export default function MapView({ value, onChange, editable = false, className = 'h-64' }: MapViewProps) {
  const boxRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  // Create the map once
  useEffect(() => {
    if (!boxRef.current) return;
    const map = L.map(boxRef.current, {
      center: value ? [value.lat, value.lng] : [MALAYSIA_CENTER.lat, MALAYSIA_CENTER.lng],
      zoom: value ? 16 : 6,
      scrollWheelZoom: false,
    });
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
    }).addTo(map);
    if (editable) {
      map.on('click', (e: L.LeafletMouseEvent) => onChangeRef.current?.({ lat: e.latlng.lat, lng: e.latlng.lng }));
    }
    mapRef.current = map;
    // Fix size when the map appears inside a container that was hidden
    const t = setTimeout(() => map.invalidateSize(), 200);
    return () => { clearTimeout(t); map.remove(); mapRef.current = null; markerRef.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editable]);

  // Keep the pin in step with the value
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (!value) {
      markerRef.current?.remove();
      markerRef.current = null;
      return;
    }
    if (!markerRef.current) {
      const m = L.marker([value.lat, value.lng], { icon: pinIcon, draggable: editable, keyboard: false }).addTo(map);
      if (editable) m.on('dragend', () => { const p = m.getLatLng(); onChangeRef.current?.({ lat: p.lat, lng: p.lng }); });
      markerRef.current = m;
    } else {
      markerRef.current.setLatLng([value.lat, value.lng]);
    }
    const target = L.latLng(value.lat, value.lng);
    if (!map.getBounds().pad(-0.2).contains(target) || map.getZoom() < 14) map.setView(target, Math.max(map.getZoom(), 16));
  }, [value, editable]);

  return <div ref={boxRef} className={`w-full rounded-xl border border-slate-200 overflow-hidden isolate z-0 ${className}`} role="application" aria-label="Map" />;
}
