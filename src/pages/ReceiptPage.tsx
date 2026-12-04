/**
 * Receipt (/receipt/:id): booking confirmation and what was paid.
 * Only the tenant (or the home's landlord) can load it: row-level security on bookings.
 */

import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { CheckCircle, Printer, CalendarCheck, Home, Loader2, MapPin } from 'lucide-react';
import Header from '../components/Header';
import Footer from '../components/Footer';
import { validateSession } from '../utils/sessionUtils';
import { UserSession } from '../types';
import { getReceipt, Receipt } from '../lib/rentals';
import { prettyDate } from '../components/CalendarGrid';

const formatRM = (n: number) => new Intl.NumberFormat('en-MY', { style: 'currency', currency: 'MYR', minimumFractionDigits: 2 }).format(n);
const FEE_NOTE: Record<string, string> = {
  Held: 'Held by MySewa. Returned to you on your move-in day.',
  Returned: 'Returned to you.',
  'To landlord': 'Paid to the landlord because the booking was cancelled.',
};

export default function ReceiptPage() {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const [session] = useState<UserSession | null>(() => {
    try {
      const saved = localStorage.getItem('mysewa_session');
      const parsed = saved ? (JSON.parse(saved) as UserSession) : null;
      return validateSession(parsed) ? parsed : null;
    } catch {
      return null;
    }
  });
  const [r, setR] = useState<Receipt | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'missing'>('loading');

  useEffect(() => {
    if (!session) { navigate('/login', { replace: true }); return; }
    if (!id) return setState('missing');
    getReceipt(id).then((data) => { setR(data); setState(data ? 'ready' : 'missing'); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  // Page title is also the default PDF file name when saving
  useEffect(() => {
    if (!r) return;
    const old = document.title;
    document.title = `MySewa Receipt ${r.number}`;
    return () => { document.title = old; };
  }, [r]);

  if (!session) return null;
  const method = (() => { try { return id ? localStorage.getItem(`mysewa_receipt_${id}`) : null; } catch { return null; } })();
  const row = (label: string, value: React.ReactNode, strong = false) => (
    <div className={`flex justify-between gap-4 py-1.5 ${strong ? 'font-bold text-slate-900' : 'text-slate-600'}`}><span>{label}</span><span className="text-right">{value}</span></div>
  );

  return (
    <div className="min-h-screen bg-surface font-sans text-on-surface flex flex-col">
      <div className="print:hidden">
        <Header onNavigate={() => navigate('/home')} activeSection="" userProfile={{ name: session.name, score: 0, role: session.role }} showRegister={false} />
      </div>

      {/* Print: A4 without the browser's own header/footer (date, page title, web address) */}
      <style>{`@page { size: A4; margin: 0; } @media print { body { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }`}</style>

      <main className="flex-grow w-full max-w-2xl mx-auto px-4 md:px-6 py-10 print:max-w-none print:px-14 print:py-12">
        {state === 'loading' && <p className="text-sm text-slate-500 flex items-center gap-2"><Loader2 size={16} className="animate-spin" /> Loading receipt...</p>}
        {state === 'missing' && (
          <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-3">
            <p className="font-semibold">Receipt not found</p>
            <button onClick={() => navigate('/rental-history')} className="h-10 px-5 rounded-xl bg-blue-600 text-white text-sm font-semibold cursor-pointer">Go to My Rentals</button>
          </div>
        )}

        {r && (
          <>
            <div className="hidden print:flex items-end justify-between border-b border-slate-200 pb-4 mb-6">
              <div><p className="text-2xl font-extrabold text-blue-700">MySewa</p><p className="text-xs text-slate-500">Safe home rentals in Malaysia</p></div>
              <p className="text-lg font-bold text-slate-700">Receipt</p>
            </div>

            <div className="text-center mb-6 print:mb-4">
              <CheckCircle size={48} className="text-green-600 mx-auto" />
              <h1 className="text-3xl font-extrabold tracking-tight mt-3">{r.status === 'Cancelled' ? 'Booking cancelled' : 'Booking confirmed'}</h1>
              <p className="text-slate-500 mt-1">{r.bookingFee > 0 ? 'Your payment was successful.' : 'Your dates are reserved.'}</p>
            </div>

            <article className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden print:shadow-none">
              <div className="px-6 py-4 border-b border-slate-100 flex flex-wrap justify-between gap-2 text-sm">
                <div><p className="text-slate-500">Receipt no.</p><p className="font-semibold">{r.number}</p></div>
                <div className="text-right"><p className="text-slate-500">Date</p><p className="font-semibold">{new Date(r.paidAt ?? r.createdAt).toLocaleString('en-MY', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</p></div>
                <div className="w-full flex flex-wrap justify-between gap-2 pt-3 mt-1 border-t border-slate-100">
                  <div><p className="text-slate-500">Billed to</p><p className="font-semibold">{session.name} · {session.email}</p></div>
                  <div className="text-right"><p className="text-slate-500">Booking status</p><p className={`font-semibold ${r.status === 'Cancelled' ? 'text-red-600' : 'text-green-700'}`}>{r.status === 'Cancelled' ? 'Cancelled' : r.status === 'Scheduled' ? 'Confirmed' : r.status}</p></div>
                </div>
              </div>

              <div className="px-6 py-4 border-b border-slate-100 flex gap-4">
                {r.image && <img src={r.image} alt="" className="w-20 h-16 rounded-lg object-cover shrink-0" />}
                <div className="min-w-0 text-sm">
                  <p className="font-bold text-base truncate">{r.propertyName}</p>
                  {r.location && <p className="text-slate-500 flex items-center gap-1 truncate"><MapPin size={13} className="shrink-0" /> {r.location}</p>}
                  <p className="text-slate-500">Landlord: {r.landlord}</p>
                </div>
              </div>

              <div className="px-6 py-4 border-b border-slate-100 text-sm">
                <p className="font-semibold flex items-center gap-2"><CalendarCheck size={16} className="text-blue-600" /> {prettyDate(r.startDate, true)} – {prettyDate(r.endDate)}</p>
                <p className="text-slate-500 ml-6">{r.months} month{r.months > 1 ? 's' : ''}</p>
              </div>

              <div className="px-6 py-4 border-b border-slate-100 text-sm">
                <p className="text-xs font-semibold text-slate-500 mb-1">Paid now</p>
                {r.bookingFee > 0 ? (
                  <>
                    {row('Booking fee', formatRM(r.bookingFee))}
                    {method && row('Payment method', method)}
                    {row('Total paid', formatRM(r.bookingFee), true)}
                    {FEE_NOTE[r.feeStatus] && <p className="text-xs text-slate-500 mt-1">{FEE_NOTE[r.feeStatus]}</p>}
                  </>
                ) : (
                  row('Total paid', formatRM(0), true)
                )}
              </div>

              <div className="px-6 py-4 text-sm">
                <p className="text-xs font-semibold text-slate-500 mb-1">Not paid yet · pay the landlord at move-in</p>
                {row('First month rent', formatRM(r.rent))}
                {row('Security deposit', formatRM(r.deposit))}
                {row('Utility deposit', formatRM(r.utilityDeposit))}
                {row('Total at move-in', formatRM(r.rent + r.deposit + r.utilityDeposit), true)}
                <p className="text-xs text-slate-500 mt-1">Then {formatRM(r.rent)} every month, paid to the landlord.</p>
              </div>

              <p className="px-6 py-3 bg-slate-50 text-xs text-slate-500 border-t border-slate-100">Demo receipt from MySewa, a student project. No real money was charged.</p>
            </article>

            <div className="flex flex-wrap justify-center gap-3 mt-6 print:hidden">
              <button onClick={() => window.print()} className="h-11 px-5 rounded-xl border border-slate-200 bg-white text-sm font-semibold hover:bg-slate-50 cursor-pointer flex items-center gap-2"><Printer size={16} /> Print / Save as PDF</button>
              <button onClick={() => navigate('/rental-history')} className="h-11 px-5 rounded-xl bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 cursor-pointer flex items-center gap-2"><CalendarCheck size={16} /> My Rentals</button>
              <button onClick={() => navigate('/home')} className="h-11 px-5 rounded-xl border border-slate-200 bg-white text-sm font-semibold hover:bg-slate-50 cursor-pointer flex items-center gap-2"><Home size={16} /> Back to Home</button>
            </div>
          </>
        )}
      </main>

      <div className="print:hidden"><Footer /></div>
    </div>
  );
}
