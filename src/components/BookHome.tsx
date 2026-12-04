/**
 * Booking card on a home's page, in 3 easy steps:
 *   1. "Choose move-in date" button
 *   2. pop-up calendar: move-in day + how long, then "Confirm dates"
 *   3. overview: dates, cost, tick box, "Book this home"
 * The database works out the real price and checks every rule (migration 10).
 */

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { CalendarCheck, CheckCircle, AlertCircle, Loader2, Lock, X, CalendarDays, ShieldCheck } from 'lucide-react';
import { bookHome, getFullyBookedDays, isoDay, stayEnd } from '../lib/rentals';
import CalendarGrid, { prettyDate } from './CalendarGrid';

interface BookHomeProps {
  propertyId: string;
  rent: number;
  deposit: number;
  utilityDeposit: number;
  isLoggedIn: boolean;
  isOwner: boolean;
  hasLandlord: boolean;
  underMaintenance: boolean;
  bookingFee?: number; // RM 0 = no fee
}

const formatRM = (n: number) => new Intl.NumberFormat('en-MY', { style: 'currency', currency: 'MYR', maximumFractionDigits: 0 }).format(n);
const LENGTHS = [1, 3, 6, 12];
const MIN_MONTHS = 1, MAX_MONTHS = 24;
const clampMonths = (n: number) => Math.max(MIN_MONTHS, Math.min(MAX_MONTHS, Math.round(n) || MIN_MONTHS));

/** First day in [start, end] that is already booked, or null. */
function firstClash(start: string, end: string, booked: Set<string>): string | null {
  const d = new Date(start + 'T00:00:00');
  for (let k = 0; k < 800; k++) {
    const key = isoDay(d);
    if (key > end) return null;
    if (booked.has(key)) return key;
    d.setDate(d.getDate() + 1);
  }
  return null;
}

export default function BookHome({ propertyId, rent, deposit, utilityDeposit, isLoggedIn, isOwner, hasLandlord, underMaintenance, bookingFee = 0 }: BookHomeProps) {
  const hasFee = bookingFee > 0;
  const policy = hasFee
    ? `Booking fee ${formatRM(bookingFee)}: returned on move-in day, goes to the landlord if you cancel.`
    : 'No booking fee. Free cancelling before move-in.';
  const navigate = useNavigate();
  const minIso = isoDay(new Date());
  const maxIso = isoDay(new Date(Date.now() + 365 * 86400000));

  // Chosen dates (empty until the tenant confirms in the pop-up)
  const [start, setStart] = useState('');
  const [months, setMonths] = useState(12);
  // Pop-up draft
  const [picking, setPicking] = useState(false);
  const [draftStart, setDraftStart] = useState('');
  const [draftMonths, setDraftMonths] = useState(12);

  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [showCost, setShowCost] = useState(false);
  const [booked, setBooked] = useState<Set<string>>(new Set());

  useEffect(() => { setStart(''); setDone(false); setError(null); setAgree(false); }, [propertyId]);
  useEffect(() => {
    if (!hasLandlord) return;
    let alive = true;
    getFullyBookedDays(propertyId).then((b) => { if (alive) setBooked(b); });
    return () => { alive = false; };
  }, [propertyId, hasLandlord, done]);

  // Pop-up: lock page scroll and close on Esc
  useEffect(() => {
    if (!picking) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setPicking(false);
    window.addEventListener('keydown', onKey);
    return () => { document.body.style.overflow = prev; window.removeEventListener('keydown', onKey); };
  }, [picking]);

  const openPicker = () => { setDraftStart(start); setDraftMonths(months); setPicking(true); };
  const draftEnd = draftStart ? stayEnd(draftStart, draftMonths) : '';
  const draftClash = draftStart ? firstClash(draftStart, draftEnd, booked) : null;
  const confirmDates = () => { setStart(draftStart); setMonths(draftMonths); setPicking(false); setError(null); setAgree(false); };

  const end = start ? stayEnd(start, months) : '';
  const atMoveIn = rent + deposit + utilityDeposit; // paid to the landlord

  const handleBook = () => {
    setError(null);
    if (!start) return setError('Please choose your move-in date first.');
    if (firstClash(start, end, booked)) return setError('These dates were just booked by someone else. Please choose other dates.');
    navigate('/checkout', { state: { propertyId, start, months } }); // payment page, then receipt
  };


  const box = 'bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-5';
  const header = (
    <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2"><CalendarCheck size={18} className="text-blue-600" /> Book this home</h3>
  );
  const primary = 'w-full h-11 rounded-xl bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer flex items-center justify-center gap-2';

  if (isOwner) return <div id="book-home" className={box}>{header}<p className="text-sm text-slate-500">This is your listing. Bookings appear in Manage properties.</p></div>;
  if (!hasLandlord) return <div id="book-home" className={box}>{header}<p className="text-sm text-slate-500">This is a sample listing without a landlord account, so it cannot be booked.</p></div>;
  if (underMaintenance) return <div id="book-home" className={box}>{header}<p className="text-sm text-slate-500">This home is under maintenance and cannot be booked right now.</p></div>;
  if (!isLoggedIn) {
    return (
      <div id="book-home" className={box}>
        {header}
        <p className="text-sm text-slate-500 flex gap-1.5"><Lock size={15} className="shrink-0 mt-0.5" /> Log in to book this home.</p>
        <button onClick={() => { sessionStorage.setItem('redirect_after_login', `/property/${propertyId}`); navigate('/login'); }} className={primary}>Log in to book</button>
      </div>
    );
  }
  if (done) {
    return (
      <div id="book-home" className={box}>
        {header}
        <div className="p-3 rounded-xl text-sm flex gap-2 bg-green-50 text-green-800 border border-green-200">
          <CheckCircle size={16} className="shrink-0 mt-0.5" />
          <span>Booked! You move in on {prettyDate(start, true)}.{hasFee ? ` MySewa holds your ${formatRM(bookingFee)} booking fee until then.` : ''}</span>
        </div>
        <button onClick={() => navigate('/rental-history')} className="w-full h-10 rounded-xl border border-slate-200 text-sm font-semibold hover:bg-slate-50 cursor-pointer">See it in My Rentals</button>
      </div>
    );
  }

  return (
    <>
      <div id="book-home" className={box}>
        {header}

        {!start ? (
          // Step 1
          <>
            <p className="text-sm text-slate-500">{policy}</p>
            <button onClick={openPicker} className={primary}><CalendarDays size={16} /> Choose move-in date</button>
          </>
        ) : (
          // Step 3: overview
          <>
            <div className="divide-y divide-slate-100 border-y border-slate-100 text-sm">
              <div className="py-3 flex items-start justify-between gap-3">
                <div>
                  <p className="font-semibold text-slate-900">{prettyDate(start)} – {prettyDate(end)}</p>
                  <p className="text-slate-500">{months} month{months > 1 ? 's' : ''}</p>
                </div>
                <button onClick={openPicker} className="font-semibold text-blue-700 hover:underline cursor-pointer shrink-0">Change</button>
              </div>

              {hasFee && (
                <div className="py-3 flex justify-between gap-3">
                  <span className="text-slate-600">Booking fee, pay now <span className="block text-xs text-slate-500">Returned on move-in day</span></span>
                  <span className="font-semibold">{formatRM(bookingFee)}</span>
                </div>
              )}

              <div className="py-3">
                <div className="flex justify-between gap-3">
                  <span className="text-slate-600">Pay landlord at move-in</span>
                  <span className="font-bold text-slate-900">{formatRM(atMoveIn)}</span>
                </div>
                <button onClick={() => setShowCost((v) => !v)} aria-expanded={showCost} className="text-xs font-semibold text-blue-700 hover:underline cursor-pointer mt-1">
                  {showCost ? 'Hide details' : 'Details'}
                </button>
                {showCost && (
                  <div className="mt-2 space-y-1 text-slate-500">
                    <div className="flex justify-between"><span>First month rent</span><span>{formatRM(rent)}</span></div>
                    <div className="flex justify-between"><span>Security deposit</span><span>{formatRM(deposit)}</span></div>
                    <div className="flex justify-between"><span>Utility deposit</span><span>{formatRM(utilityDeposit)}</span></div>
                    <p className="text-xs pt-1">Then {formatRM(rent)} every month.</p>
                  </div>
                )}
              </div>
            </div>

            {hasFee && (
              <label className="flex gap-2 text-sm text-slate-600 cursor-pointer">
                <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-0.5 w-4 h-4 accent-blue-600" />
                I agree: if I cancel, the {formatRM(bookingFee)} booking fee goes to the landlord.
              </label>
            )}

            {error && (
              <div className="p-3 rounded-xl text-sm flex gap-2 bg-red-50 text-red-700 border border-red-200">
                <AlertCircle size={16} className="shrink-0 mt-0.5" /> {error}
              </div>
            )}

            <button onClick={handleBook} disabled={busy || (hasFee && !agree)} className={primary}>
              {busy ? <><Loader2 size={16} className="animate-spin" /> Booking...</> : hasFee ? `Continue to payment` : 'Book this home'}
            </button>
            {!hasFee && <p className="text-xs text-slate-500 text-center">Free cancelling before move-in.</p>}
          </>
        )}
      </div>

      {/* Step 2: pop-up calendar */}
      {picking && createPortal(
        <div className="fixed inset-0 z-[100] bg-slate-900/50 flex items-center justify-center p-4" onClick={() => setPicking(false)}>
          <div role="dialog" aria-modal="true" aria-labelledby="pick-title" onClick={(e) => e.stopPropagation()}
            className="w-full max-w-4xl bg-white rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
            <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between">
              <h2 id="pick-title" className="text-xl font-bold">Choose your dates</h2>
              <button onClick={() => setPicking(false)} aria-label="Close" className="p-2 rounded-full hover:bg-slate-100 cursor-pointer"><X size={18} /></button>
            </div>

            <div className="overflow-y-auto grid md:grid-cols-[minmax(0,420px)_1fr]">
              {/* Left: calendar */}
              <div className="px-8 py-7 md:border-r border-slate-100">
                <p className="font-semibold mb-4">1. Move-in day</p>
                <CalendarGrid value={draftStart} onChange={setDraftStart} min={minIso} max={maxIso} booked={booked} stayEndDate={draftEnd} />
              </div>

              {/* Right: how long + summary */}
              <div className="px-8 py-7 flex flex-col gap-8 border-t md:border-t-0 border-slate-100">
                <div>
                  <p className="font-semibold mb-3">2. How long</p>
                  <div className="grid grid-cols-2 gap-2.5">
                    {LENGTHS.map((m) => (
                      <button key={m} type="button" onClick={() => setDraftMonths(m)} aria-pressed={draftMonths === m}
                        className={`h-10 rounded-xl border text-sm font-medium cursor-pointer ${draftMonths === m ? 'border-blue-600 bg-blue-50 text-blue-700' : 'border-slate-200 hover:border-slate-300'}`}>
                        {m} month{m > 1 ? 's' : ''}
                      </button>
                    ))}
                  </div>
                  <p className="text-sm text-slate-600 mt-5 mb-2">Or choose your own</p>
                  <div className="flex items-center gap-3">
                    <div className={`flex items-center rounded-xl border ${LENGTHS.includes(draftMonths) ? 'border-slate-200' : 'border-blue-600 ring-2 ring-blue-100'}`}>
                      <button type="button" onClick={() => setDraftMonths((m) => clampMonths(m - 1))} disabled={draftMonths <= MIN_MONTHS} aria-label="One month less"
                        className="w-10 h-10 text-lg font-semibold text-slate-600 hover:bg-slate-50 rounded-l-xl disabled:opacity-30 cursor-pointer">−</button>
                      <input type="number" inputMode="numeric" min={MIN_MONTHS} max={MAX_MONTHS} value={draftMonths} aria-label="Number of months"
                        onChange={(e) => setDraftMonths(clampMonths(Number(e.target.value)))}
                        className="w-14 h-10 text-center text-sm font-semibold border-x border-slate-200 focus:outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none" />
                      <button type="button" onClick={() => setDraftMonths((m) => clampMonths(m + 1))} disabled={draftMonths >= MAX_MONTHS} aria-label="One month more"
                        className="w-10 h-10 text-lg font-semibold text-slate-600 hover:bg-slate-50 rounded-r-xl disabled:opacity-30 cursor-pointer">+</button>
                    </div>
                    <span className="text-sm text-slate-600">months</span>
                  </div>
                  <p className="text-xs text-slate-500 mt-2">From 1 to {MAX_MONTHS} months.</p>
                </div>

                <div className="mt-auto space-y-4">
                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 text-sm">
                    {draftStart ? (
                      draftClash ? (
                        <p className="text-red-700 flex gap-1.5"><AlertCircle size={15} className="shrink-0 mt-0.5" /> Your stay overlaps a booking from {prettyDate(draftClash)}. Choose another day or a shorter stay.</p>
                      ) : (
                        <>
                          <p className="text-xs font-semibold text-slate-500 mb-1">Your stay</p>
                          <p className="font-semibold text-slate-900">{prettyDate(draftStart, true)}</p>
                          <p className="text-slate-600">to {prettyDate(draftEnd)} · {draftMonths} month{draftMonths > 1 ? 's' : ''}</p>
                        </>
                      )
                    ) : (
                      <p className="text-slate-500">Pick a move-in day on the calendar.</p>
                    )}
                  </div>
                  <button onClick={confirmDates} disabled={!draftStart || !!draftClash} className={primary}>Confirm dates</button>
                </div>
              </div>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
