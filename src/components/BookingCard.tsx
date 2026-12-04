/**
 * Score card on a home's page (right side, above "Book this home").
 *  - Stability Score: from the database (worked out automatically).
 *  - Smart Match: the tenant's own AI Smart Match result for this home, if they
 *    ran one in this tab; otherwise a link to try it. No made-up numbers.
 */

import { useNavigate } from 'react-router-dom';
import { Sparkles, ArrowRight, ListChecks } from 'lucide-react';
import { DetailProperty as Property, MatchingInputs } from '../types';

interface BookingCardProps {
  property: Property;
  matchingInputs?: MatchingInputs; // kept for older callers, not used
  onBookNow?: () => void;
}

interface SavedMatch { id: string; score: number; reason: string; byAi: boolean }

function lastSmartMatch(id: string): SavedMatch | null {
  try {
    const saved = JSON.parse(sessionStorage.getItem('mysewa_smartmatch') || 'null');
    const hit = (saved?.results ?? []).find((m: any) => m?.id === id);
    return hit && typeof hit.score === 'number' ? { id, score: hit.score, reason: String(hit.reason ?? ''), byAi: saved?.source === 'ai' } : null;
  } catch {
    return null;
  }
}


function Ring({ value, color, label, sub }: { value: number | null; color: string; label: string; sub: string }) {
  const c = 2 * Math.PI * 34;
  return (
    <div className="flex flex-col items-center gap-1.5">
      <div className="relative w-20 h-20">
        <svg className="w-full h-full -rotate-90" aria-hidden>
          <circle cx="40" cy="40" r="34" fill="transparent" stroke="currentColor" strokeWidth="5" className="text-slate-100" />
          {value != null && (
            <circle cx="40" cy="40" r="34" fill="transparent" stroke="currentColor" strokeWidth="5" className={color}
              strokeDasharray={c} strokeDashoffset={c - (c * Math.max(0, Math.min(100, value))) / 100} strokeLinecap="round" />
          )}
        </svg>
        <div className="absolute inset-0 flex items-center justify-center">
          <span className={`text-lg font-bold ${value != null ? color : 'text-slate-300'}`}>{value != null ? value : '–'}</span>
        </div>
      </div>
      <span className="text-sm font-semibold text-slate-700">{label}</span>
      <span className="text-xs text-slate-500 -mt-1">{sub}</span>
    </div>
  );
}

export default function BookingCard({ property }: BookingCardProps) {
  const navigate = useNavigate();
  const p = property as any;
  const stability: number | null = p.metrics?.stability ?? p.stabilityScore ?? null;
  const match = lastSmartMatch(p.id);

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-5">
      <div className="grid grid-cols-2 gap-2">
        <Ring value={stability} color="text-blue-600" label="Stability Score" sub="How safe to rent" />
        <Ring value={match?.score ?? null} color="text-amber-500" label="Smart Match" sub={match ? 'Your AI result' : 'Not checked yet'} />
      </div>

      {match ? (
        <div className={`rounded-xl px-4 py-3 border ${match.byAi ? 'bg-amber-50 border-amber-100' : 'bg-slate-50 border-slate-200'}`}>
          <p className="text-xs font-semibold flex items-center gap-1.5 mb-1 text-slate-700">
            {match.byAi ? <><Sparkles size={14} className="text-amber-500" /> AI opinion</> : <><ListChecks size={14} className="text-slate-500" /> Quick check</>}
          </p>
          <p className="text-sm text-slate-700 leading-relaxed">{match.reason}</p>
          {!match.byAi && <p className="text-xs text-slate-500 mt-1.5">The AI was busy, so this is based on your budget, area and rooms. Run AI Smart Match again for an AI opinion.</p>}
        </div>
      ) : (
        <div className="rounded-xl px-4 py-3 border border-slate-200 bg-slate-50 text-center space-y-1.5">
          <p className="text-sm text-slate-600">Want to know if this home fits you?</p>
          <button onClick={() => navigate('/smartmatch')} className="text-sm font-semibold text-blue-700 hover:underline inline-flex items-center gap-1 cursor-pointer">
            <Sparkles size={15} /> Get an AI opinion <ArrowRight size={14} />
          </button>
        </div>
      )}
    </div>
  );
}
