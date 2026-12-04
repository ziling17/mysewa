/**
 * Reviews on a home's page (real reviews from the database).
 * Reviews are written from My Rentals by tenants who stayed in the home.
 */

import { useState } from 'react';
import { Star } from 'lucide-react';

interface Review { id: string; name: string; avatar?: string; date: string; stars: number; comment: string; duration?: string }

interface ReviewsListProps {
  reviews: Review[];
  categoryRatings?: unknown; // kept for older callers, not shown
  onAddReview?: unknown;     // kept for older callers, reviews are written in My Rentals
}

const SHOW = 4;

function Stars({ value, size = 14 }: { value: number; size?: number }) {
  return (
    <span className="flex text-amber-400" aria-label={`${value} out of 5 stars`}>
      {Array.from({ length: 5 }).map((_, i) => (
        <Star key={i} size={size} className={i < Math.round(value) ? 'fill-amber-400' : 'text-slate-200'} />
      ))}
    </span>
  );
}

export default function ReviewsList({ reviews }: ReviewsListProps) {
  const [showAll, setShowAll] = useState(false);
  const n = reviews.length;
  const avg = n ? reviews.reduce((s, r) => s + (r.stars || 0), 0) / n : 0;
  const shown = showAll ? reviews : reviews.slice(0, SHOW);

  return (
    <section id="reviews-section" className="border-t border-slate-100 pt-10 space-y-6">
      <h2 className="text-xl font-bold text-slate-900">Reviews</h2>

      {n === 0 ? (
        <p className="text-sm text-slate-500">No reviews yet. Tenants who have stayed here can write one from My Rentals.</p>
      ) : (
        <>
          <div className="flex flex-col sm:flex-row gap-6 sm:items-center">
            <div className="flex items-center gap-4">
              <span className="text-4xl font-extrabold text-slate-900">{avg.toFixed(1)}</span>
              <div>
                <Stars value={avg} size={16} />
                <p className="text-sm text-slate-500 mt-0.5">{n} review{n === 1 ? '' : 's'}</p>
              </div>
            </div>
            <div className="flex-1 max-w-sm space-y-1">
              {[5, 4, 3, 2, 1].map((s) => {
                const count = reviews.filter((r) => Math.round(r.stars) === s).length;
                return (
                  <div key={s} className="flex items-center gap-2 text-xs text-slate-500">
                    <span className="w-3">{s}</span>
                    <div className="flex-1 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                      <div className="h-full bg-amber-400 rounded-full" style={{ width: `${(count / n) * 100}%` }} />
                    </div>
                    <span className="w-6 text-right">{count}</span>
                  </div>
                );
              })}
            </div>
          </div>

          <ul className="grid sm:grid-cols-2 gap-x-8 gap-y-6">
            {shown.map((r) => (
              <li key={r.id} className="space-y-2">
                <div className="flex items-center gap-3">
                  {r.avatar ? (
                    <img src={r.avatar} alt="" className="w-10 h-10 rounded-full object-cover" referrerPolicy="no-referrer" />
                  ) : (
                    <span className="w-10 h-10 rounded-full bg-blue-600 text-white font-bold flex items-center justify-center">{(r.name || '?').charAt(0).toUpperCase()}</span>
                  )}
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{r.name}</p>
                    <p className="text-xs text-slate-500">{new Date(r.date).toLocaleDateString('en-MY', { month: 'long', year: 'numeric' })}</p>
                  </div>
                </div>
                <Stars value={r.stars} />
                {r.comment && <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">{r.comment}</p>}
              </li>
            ))}
          </ul>

          {n > SHOW && (
            <button onClick={() => setShowAll((v) => !v)} className="h-10 px-5 bg-white border border-slate-200 hover:border-slate-300 rounded-xl text-sm font-semibold text-slate-800 cursor-pointer">
              {showAll ? 'Show fewer reviews' : `Show all ${n} reviews`}
            </button>
          )}
        </>
      )}
    </section>
  );
}
