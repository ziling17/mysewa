/**
 * Pop-up calendar for the move-in date.
 * Greys out past days, days too far ahead and days that are fully booked,
 * and shades the whole stay once a date is chosen.
 */

import { useEffect, useRef, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { isoDay } from '../lib/rentals';

interface Props {
  value: string;              // YYYY-MM-DD
  onChange: (iso: string) => void;
  min: string;
  max: string;
  booked: Set<string>;        // fully booked days
  stayEndDate?: string;       // shade value..stayEndDate
}

const WEEK = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
const pretty = (iso: string) => new Date(iso + 'T00:00:00').toLocaleDateString('en-MY', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });

export default function MoveInCalendar({ value, onChange, min, max, booked, stayEndDate }: Props) {
  const [open, setOpen] = useState(false);
  const start = new Date((value || min) + 'T00:00:00');
  const [view, setView] = useState({ y: start.getFullYear(), m: start.getMonth() });
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!boxRef.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc); };
  }, [open]);

  const first = new Date(view.y, view.m, 1);
  const offset = (first.getDay() + 6) % 7; // Monday first
  const daysInMonth = new Date(view.y, view.m + 1, 0).getDate();
  const cells: (string | null)[] = [...Array(offset).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => isoDay(new Date(view.y, view.m, i + 1)))];

  const minD = new Date(min + 'T00:00:00'), maxD = new Date(max + 'T00:00:00');
  const canPrev = new Date(view.y, view.m, 1) > new Date(minD.getFullYear(), minD.getMonth(), 1);
  const canNext = new Date(view.y, view.m, 1) < new Date(maxD.getFullYear(), maxD.getMonth(), 1);
  const move = (d: number) => setView(({ y, m }) => { const t = new Date(y, m + d, 1); return { y: t.getFullYear(), m: t.getMonth() }; });

  return (
    <div ref={boxRef} className="relative">
      <button type="button" id="bk-start" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen((v) => !v)}
        className="w-full h-10 px-3 border border-slate-200 rounded-xl text-sm bg-white flex items-center justify-between gap-2 cursor-pointer focus:outline-none focus:ring-2 focus:ring-blue-600">
        <span className="truncate">{value ? pretty(value) : 'Choose a date'}</span>
        <CalendarDays size={16} className="text-slate-500 shrink-0" />
      </button>

      {open && (
        <div role="dialog" aria-label="Choose move-in date"
          className="absolute z-30 mt-2 left-0 w-72 bg-white border border-slate-200 rounded-2xl shadow-xl p-3">
          <div className="flex items-center justify-between mb-2">
            <button type="button" onClick={() => move(-1)} disabled={!canPrev} aria-label="Previous month" className="p-1.5 rounded-lg hover:bg-slate-100 disabled:opacity-30 cursor-pointer"><ChevronLeft size={18} /></button>
            <p className="text-sm font-semibold">{first.toLocaleDateString('en-MY', { month: 'long', year: 'numeric' })}</p>
            <button type="button" onClick={() => move(1)} disabled={!canNext} aria-label="Next month" className="p-1.5 rounded-lg hover:bg-slate-100 disabled:opacity-30 cursor-pointer"><ChevronRight size={18} /></button>
          </div>
          <div className="grid grid-cols-7 text-center text-[11px] font-semibold text-slate-400 mb-1">
            {WEEK.map((w) => <span key={w}>{w}</span>)}
          </div>
          <div className="grid grid-cols-7 gap-y-1">
            {cells.map((iso, i) => {
              if (!iso) return <span key={`e${i}`} />;
              const out = iso < min || iso > max;
              const full = booked.has(iso);
              const disabled = out || full;
              const chosen = iso === value;
              const inStay = !!value && !!stayEndDate && iso > value && iso <= stayEndDate;
              const day = Number(iso.slice(8));
              return (
                <button key={iso} type="button" disabled={disabled} onClick={() => { onChange(iso); setOpen(false); }}
                  aria-label={`${pretty(iso)}${full ? ', booked' : ''}`} aria-pressed={chosen}
                  className={`h-9 text-sm rounded-lg cursor-pointer disabled:cursor-not-allowed ${
                    chosen ? 'bg-blue-600 text-white font-semibold'
                      : full ? 'bg-red-50 text-red-300 line-through'
                      : out ? 'text-slate-300'
                      : inStay ? 'bg-blue-50 text-blue-800 hover:bg-blue-100'
                      : 'hover:bg-slate-100 text-slate-700'}`}>
                  {day}
                </button>
              );
            })}
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1 mt-3 pt-3 border-t border-slate-100 text-[11px] text-slate-500">
            <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-blue-600" /> Move-in</span>
            <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-blue-50 border border-blue-100" /> Your stay</span>
            <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-red-50 border border-red-100" /> Booked</span>
          </div>
        </div>
      )}
    </div>
  );
}
