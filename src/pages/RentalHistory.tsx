/**
 * My Rentals: the homes I have booked (real data from the bookings table).
 * Same layout as My Account and Messages: Header, max-width container, plain title.
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { CalendarCheck, MapPin, Loader2, AlertCircle, CheckCircle, Star, X, Home, MessageSquare, Receipt } from 'lucide-react';
import Header from '../components/Header';
import Footer from '../components/Footer';
import { validateSession } from '../utils/sessionUtils';
import { UserSession } from '../types';
import { getMyRentals, cancelRental, reviewHome, Rental, RentalState, FeeState } from '../lib/rentals';

type Filter = 'All' | RentalState;
const FILTERS: Filter[] = ['All', 'Upcoming', 'Active', 'Completed', 'Cancelled'];

const STATE_STYLE: Record<RentalState, string> = {
  Upcoming: 'bg-blue-50 text-blue-700 border-blue-200',
  Active: 'bg-green-50 text-green-700 border-green-200',
  Completed: 'bg-slate-100 text-slate-600 border-slate-200',
  Cancelled: 'bg-red-50 text-red-600 border-red-200',
};

/** Where the booking fee is now, in plain words */
function feeText(r: Rental): { text: string; tone: string } {
  const map: Record<FeeState, { text: string; tone: string }> = {
    None: { text: 'No booking fee', tone: '' },
    Held: { text: `${formatRM(r.bookingFee)} held by MySewa until move-in`, tone: 'text-blue-700' },
    Returned: { text: `${formatRM(r.bookingFee)} returned to you`, tone: 'text-green-700' },
    'To landlord': { text: `${formatRM(r.bookingFee)} went to the landlord`, tone: 'text-amber-700' },
  };
  return map[r.feeStatus] ?? map.None;
}

const formatRM = (n: number) => new Intl.NumberFormat('en-MY', { style: 'currency', currency: 'MYR', maximumFractionDigits: 0 }).format(n);
const formatDate = (d: string) => new Date(d).toLocaleDateString('en-MY', { day: 'numeric', month: 'short', year: 'numeric' });

export default function RentalHistory() {
  const navigate = useNavigate();
  const [session] = useState<UserSession | null>(() => {
    try {
      const saved = localStorage.getItem('mysewa_session');
      const parsed = saved ? (JSON.parse(saved) as UserSession) : null;
      return validateSession(parsed) ? parsed : null;
    } catch {
      return null;
    }
  });

  const [rentals, setRentals] = useState<Rental[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<Filter>('All');
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [cancelling, setCancelling] = useState<Rental | null>(null);
  const [reviewing, setReviewing] = useState<Rental | null>(null);

  useEffect(() => {
    if (!session) {
      sessionStorage.setItem('redirect_after_login', '/rental-history');
      navigate('/login', { replace: true });
    }
  }, [session, navigate]);

  const load = useCallback(async () => {
    setLoading(true);
    setRentals(await getMyRentals());
    setLoading(false);
  }, []);
  useEffect(() => { if (session) load(); }, [session, load]);

  const counts = useMemo(() => {
    const c: Record<Filter, number> = { All: rentals.length, Upcoming: 0, Active: 0, Completed: 0, Cancelled: 0 };
    rentals.forEach((r) => c[r.state]++);
    return c;
  }, [rentals]);
  const shown = filter === 'All' ? rentals : rentals.filter((r) => r.state === filter);

  if (!session) return null;

  return (
    <div className="min-h-screen bg-surface font-sans text-on-surface flex flex-col">
      <Header onNavigate={() => navigate('/home')} activeSection="" userProfile={{ name: session.name, score: 0, role: session.role }} showRegister={false} />

      <main className="flex-grow w-full max-w-3xl mx-auto px-4 md:px-6 py-10 space-y-6">
        <h1 className="text-3xl font-extrabold tracking-tight">My Rentals</h1>

        {notice && (
          <div className={`p-3 rounded-xl text-sm flex gap-2 border ${notice.ok ? 'bg-green-50 text-green-800 border-green-200' : 'bg-red-50 text-red-700 border-red-200'}`}>
            {notice.ok ? <CheckCircle size={16} className="shrink-0 mt-0.5" /> : <AlertCircle size={16} className="shrink-0 mt-0.5" />}
            <span className="flex-1">{notice.text}</span>
            <button onClick={() => setNotice(null)} aria-label="Close" className="cursor-pointer"><X size={16} /></button>
          </div>
        )}

        {/* Filters */}
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filter rentals">
          {FILTERS.map((f) => (
            <button key={f} role="tab" aria-selected={filter === f} onClick={() => setFilter(f)}
              className={`h-9 px-4 rounded-full text-sm font-semibold border cursor-pointer transition-colors ${filter === f ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'}`}>
              {f} <span className={filter === f ? 'text-blue-100' : 'text-slate-500'}>{counts[f]}</span>
            </button>
          ))}
        </div>

        {loading ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-8 text-sm text-slate-500 flex items-center gap-2"><Loader2 size={16} className="animate-spin" /> Loading your rentals...</div>
        ) : shown.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-3">
            <CalendarCheck size={32} className="mx-auto text-slate-300" />
            <p className="font-semibold text-slate-700">{rentals.length === 0 ? 'You have not booked a home yet' : `No ${filter.toLowerCase()} rentals`}</p>
            {rentals.length === 0 && (
              <button onClick={() => navigate('/properties')} className="h-10 px-5 rounded-xl bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 cursor-pointer">Find a home</button>
            )}
          </div>
        ) : (
          <ul className="space-y-4">
            {shown.map((r) => {
              const today = new Date(new Date().toDateString());
              const days = (iso: string) => Math.round((new Date(iso + 'T00:00:00').getTime() - today.getTime()) / 86400000);
              const total = days(r.endDate) - days(r.startDate) + 1;
              const progress = r.state === 'Upcoming'
                ? (days(r.startDate) === 1 ? 'Moving in tomorrow' : `Moving in ${days(r.startDate)} days from now`)
                : r.state === 'Active' ? `Day ${1 - days(r.startDate)} of ${total}`
                : r.state === 'Completed' ? 'Stay finished' : 'Booking cancelled';
              return (
              <li key={r.id} className={`bg-white border border-slate-200 rounded-2xl shadow-sm p-4 sm:p-5 flex flex-col sm:flex-row gap-4 sm:gap-5 ${r.state === 'Cancelled' ? 'opacity-75' : ''}`}>
                <button onClick={() => navigate(`/property/${r.propertyId}`)} aria-label={`View ${r.propertyName}`}
                  className="sm:w-36 h-36 sm:h-28 rounded-xl bg-slate-100 overflow-hidden shrink-0 cursor-pointer">
                  {r.image ? <img src={r.image} alt="" className="w-full h-full object-cover" /> : <div className="w-full h-full flex items-center justify-center text-slate-300"><Home size={28} /></div>}
                </button>

                <div className="flex-1 min-w-0 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="font-bold text-slate-900 truncate">{r.propertyName}</h2>
                      {r.location && <p className="text-sm text-slate-500 flex items-center gap-1 min-w-0"><MapPin size={14} className="shrink-0" /> <span className="truncate">{r.location}</span></p>}
                    </div>
                    <span className={`shrink-0 text-xs font-semibold px-2.5 py-1 rounded-full border whitespace-nowrap ${STATE_STYLE[r.state]}`}>{r.state}</span>
                  </div>

                  <div className="rounded-xl bg-slate-50 px-4 py-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                    <p className="font-semibold text-slate-900 flex items-center gap-2">
                      <CalendarCheck size={16} className="text-blue-600 shrink-0" />
                      {formatDate(r.startDate)} <span className="text-slate-500">→</span> {formatDate(r.endDate)}
                      <span className="font-normal text-slate-500">· {r.months} month{r.months > 1 ? 's' : ''}</span>
                    </p>
                    <p className={`text-sm font-medium ${r.state === 'Upcoming' ? 'text-blue-700' : r.state === 'Active' ? 'text-green-700' : 'text-slate-500'}`}>{progress}</p>
                  </div>

                  <p className="text-sm text-slate-600">
                    {formatRM(r.rent)} / month · Landlord {r.otherName}
                    {r.feeStatus !== 'None' && <> · <span className={feeText(r).tone}>Booking fee {feeText(r).text.replace(`${formatRM(r.bookingFee)} `, `${formatRM(r.bookingFee)}, `)}</span></>}
                  </p>

                  <div className="flex flex-wrap items-center gap-2">
                    <button onClick={() => navigate(`/property/${r.propertyId}`)} className="h-9 px-4 rounded-xl border border-slate-200 text-sm font-semibold hover:bg-slate-50 cursor-pointer flex items-center gap-1.5"><Home size={15} /> View home</button>
                    <button onClick={() => navigate(`/receipt/${r.id}`)} className="h-9 px-4 rounded-xl border border-slate-200 text-sm font-semibold hover:bg-slate-50 cursor-pointer flex items-center gap-1.5"><Receipt size={15} /> Receipt</button>
                    {(r.state === 'Upcoming' || r.state === 'Active') && (
                      <button onClick={() => navigate('/messages')} className="h-9 px-4 rounded-xl border border-slate-200 text-sm font-semibold hover:bg-slate-50 cursor-pointer flex items-center gap-1.5"><MessageSquare size={15} /> Message landlord</button>
                    )}
                    {(r.state === 'Active' || r.state === 'Completed') && !r.reviewed && (
                      <button onClick={() => setReviewing(r)} className="h-9 px-4 rounded-xl bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 cursor-pointer flex items-center gap-1.5"><Star size={15} /> Write a review</button>
                    )}
                    {r.reviewed && <span className="h-9 px-1 text-sm text-slate-500 flex items-center gap-1.5"><CheckCircle size={15} className="text-green-600" /> Reviewed</span>}
                    {r.state === 'Upcoming' && (
                      <button onClick={() => setCancelling(r)} className="ml-auto h-9 px-2 text-sm font-semibold text-red-600 hover:underline cursor-pointer">Cancel booking</button>
                    )}
                  </div>
                </div>
              </li>
              );
            })}
          </ul>
        )}
      </main>

      <Footer />

      {cancelling && (
        <CancelDialog
          rental={cancelling}
          onClose={() => setCancelling(null)}
          onDone={async (msg, ok) => { setCancelling(null); setNotice({ ok, text: msg }); if (ok) await load(); }}
        />
      )}
      {reviewing && (
        <ReviewDialog
          rental={reviewing}
          onClose={() => setReviewing(null)}
          onDone={async () => { setReviewing(null); setNotice({ ok: true, text: 'Thanks! Your review is posted.' }); await load(); }}
        />
      )}
    </div>
  );
}

function Modal({ children, onClose, labelId }: { children: React.ReactNode; onClose: () => void; labelId: string }) {
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => { document.body.style.overflow = prev; window.removeEventListener('keydown', onKey); };
  }, [onClose]);
  return createPortal(
    <div className="fixed inset-0 z-[100] bg-slate-900/50 flex items-center justify-center p-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby={labelId} className="w-full max-w-md bg-white rounded-2xl shadow-2xl overflow-hidden" onClick={(e) => e.stopPropagation()}>
        {children}
      </div>
    </div>,
    document.body,
  );
}

function CancelDialog({ rental, onClose, onDone }: { rental: Rental; onClose: () => void; onDone: (msg: string, ok: boolean) => void }) {
  const [busy, setBusy] = useState(false);
  const confirm = async () => {
    setBusy(true);
    const { ok, error, feeToLandlord } = await cancelRental(rental.id);
    setBusy(false);
    onDone(ok ? `Your booking for ${rental.propertyName} is cancelled.${feeToLandlord ? ` The ${formatRM(rental.bookingFee)} booking fee went to the landlord.` : ''}` : error ?? 'Could not cancel.', ok);
  };
  return (
    <Modal onClose={onClose} labelId="cancel-title">
      <div className="p-6 space-y-3">
        <h2 id="cancel-title" className="text-lg font-bold">Cancel this booking?</h2>
        <p className="text-sm text-slate-600">
          {rental.propertyName}, moving in {formatDate(rental.startDate)}. The dates will be free for other tenants again. This cannot be undone.
        </p>
        {rental.feeStatus === 'Held' ? (
          <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">If you cancel, your {formatRM(rental.bookingFee)} booking fee goes to the landlord.</p>
        ) : (
          <p className="text-sm text-green-700 bg-green-50 border border-green-200 rounded-xl px-3 py-2">This booking has no booking fee, so cancelling is free.</p>
        )}
      </div>
      <div className="px-6 py-4 bg-slate-50 flex justify-end gap-2">
        <button onClick={onClose} className="h-10 px-4 rounded-xl text-sm font-semibold hover:bg-slate-100 cursor-pointer">Keep booking</button>
        <button onClick={confirm} disabled={busy} className="h-10 px-4 rounded-xl bg-red-600 text-white text-sm font-semibold hover:bg-red-700 disabled:opacity-50 cursor-pointer flex items-center gap-2">
          {busy && <Loader2 size={15} className="animate-spin" />} Cancel booking
        </button>
      </div>
    </Modal>
  );
}

function ReviewDialog({ rental, onClose, onDone }: { rental: Rental; onClose: () => void; onDone: () => void }) {
  const [stars, setStars] = useState(0);
  const [hover, setHover] = useState(0);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async () => {
    setError(null);
    setBusy(true);
    const { ok, error } = await reviewHome(rental.propertyId, stars, comment);
    setBusy(false);
    if (!ok) return setError(error);
    onDone();
  };
  return (
    <Modal onClose={onClose} labelId="review-title">
      <div className="p-6 space-y-4">
        <h2 id="review-title" className="text-lg font-bold">Review {rental.propertyName}</h2>
        <div className="flex gap-1" role="radiogroup" aria-label="Stars">
          {[1, 2, 3, 4, 5].map((n) => (
            <button key={n} role="radio" aria-checked={stars === n} aria-label={`${n} star${n > 1 ? 's' : ''}`}
              onMouseEnter={() => setHover(n)} onMouseLeave={() => setHover(0)} onClick={() => setStars(n)} className="cursor-pointer p-0.5">
              <Star size={28} className={(hover || stars) >= n ? 'fill-amber-400 text-amber-400' : 'text-slate-300'} />
            </button>
          ))}
        </div>
        <div>
          <label htmlFor="review-text" className="block text-xs font-semibold text-slate-500 mb-1">What was it like? (optional)</label>
          <textarea id="review-text" value={comment} onChange={(e) => setComment(e.target.value)} maxLength={2000} rows={4}
            className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-600" />
        </div>
        {error && <div className="p-3 rounded-xl text-sm flex gap-2 bg-red-50 text-red-700 border border-red-200"><AlertCircle size={16} className="shrink-0 mt-0.5" /> {error}</div>}
      </div>
      <div className="px-6 py-4 bg-slate-50 flex justify-end gap-2">
        <button onClick={onClose} className="h-10 px-4 rounded-xl text-sm font-semibold hover:bg-slate-100 cursor-pointer">Not now</button>
        <button onClick={submit} disabled={busy || stars === 0} className="h-10 px-4 rounded-xl bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 disabled:opacity-40 cursor-pointer flex items-center gap-2">
          {busy && <Loader2 size={15} className="animate-spin" />} Post review
        </button>
      </div>
    </Modal>
  );
}
