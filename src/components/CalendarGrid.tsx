/**
 * Month calendar used by the booking pop-up.
 * Greys out days outside [min, max] and fully booked days; shades the stay.
 */

import { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { isoDay } from '../lib/rentals';

interface Props {
  value: string;
  onChange: (iso: string) => void;
  min: string;
  max: string;
  booked: Set<string>;
  stayEndDate?: string;
}

const WEEK = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
export const prettyDate = (iso: string, withDay = false) =>
  new Date(iso + 'T00:00:00').toLocaleDateString('en-MY', { ...(withDay ? { weekday: 'short' as const } : {}), day: 'numeric', month: 'short', year: 'numeric' });

export default function CalendarGrid({ value, onChange, min, max, booked, stayEndDate }: Props) {
  const startView = new Date((value || min) + 'T00:00:00');
  const [view, setView] = useState({ y: startView.getFullYear(), m: startView.getMonth() });

  const first = new Date(view.y, view.m, 1);
  const offset = (first.getDay() + 6) % 7; // Monday first
  const daysInMonth = new Date(view.y, view.m + 1, 0).getDate();
  const cells: (string | null)[] = [...Array(offset).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => isoDay(new Date(view.y, view.m, i + 1)))];
  const minD = new Date(min + 'T00:00:00'), maxD = new Date(max + 'T00:00:00');
  const canPrev = first > new Date(minD.getFullYear(), minD.getMonth(), 1);
  const canNext = first < new Date(maxD.getFullYear(), maxD.getMonth(), 1);
  const move = (d: number) => setView(({ y, m }) => { const t = new Date(y, m + d, 1); return { y: t.getFullYear(), m: t.getMonth() }; });

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <button type="button" onClick={() => move(-1)} disabled={!canPrev} aria-label="Previous month" className="p-2 rounded-lg hover:bg-slate-100 disabled:opacity-30 cursor-pointer"><ChevronLeft size={18} /></button>
        <p className="font-semibold">{first.toLocaleDateString('en-MY', { month: 'long', year: 'numeric' })}</p>
        <button type="button" onClick={() => move(1)} disabled={!canNext} aria-label="Next month" className="p-2 rounded-lg hover:bg-slate-100 disabled:opacity-30 cursor-pointer"><ChevronRight size={18} /></button>
      </div>
      <div className="grid grid-cols-7 gap-2 text-center text-xs font-semibold text-slate-500 mb-2">
        {WEEK.map((w) => <span key={w}>{w}</span>)}
      </div>
      <div className="grid grid-cols-7 gap-2">
        {cells.map((iso, i) => {
          if (!iso) return <span key={`e${i}`} />;
          const out = iso < min || iso > max;
          const full = booked.has(iso);
          const chosen = iso === value;
          const inStay = !!value && !!stayEndDate && iso > value && iso <= stayEndDate;
          return (
            <button key={iso} type="button" disabled={out || full} onClick={() => onChange(iso)}
              aria-label={`${prettyDate(iso, true)}${full ? ', booked' : ''}`} aria-pressed={chosen}
              className={`h-11 text-sm rounded-lg cursor-pointer disabled:cursor-not-allowed ${
                chosen ? 'bg-blue-600 text-white font-semibold'
                  : full ? 'bg-red-50 text-red-300 line-through'
                  : out ? 'text-slate-300'
                  : inStay ? 'bg-blue-50 text-blue-800 hover:bg-blue-100'
                  : 'hover:bg-slate-100 text-slate-700'}`}>
              {Number(iso.slice(8))}
            </button>
          );
        })}
      </div>
      <div className="flex flex-wrap gap-x-5 gap-y-1 mt-5 pt-4 border-t border-slate-100 text-xs text-slate-500">
        <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-blue-600" /> Move-in</span>
        <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-blue-50 border border-blue-100" /> Your stay</span>
        <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-red-50 border border-red-100" /> Already booked</span>
      </div>
    </div>
  );
}
