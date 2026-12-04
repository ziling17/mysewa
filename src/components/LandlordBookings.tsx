/**
 * Bookings on my listings (landlord side of My Rentals).
 * Shows upcoming and current tenants first; the landlord can cancel a booking.
 */

import { useCallback, useEffect, useState } from 'react';
import { CalendarCheck, Loader2, AlertCircle, CheckCircle, X } from 'lucide-react';
import { getBookingsOnMyListings, cancelRental, Rental, RentalState, FeeState } from '../lib/rentals';

const STATE_STYLE: Record<RentalState, string> = {
  Upcoming: 'bg-blue-50 text-blue-700 border-blue-200',
  Active: 'bg-green-50 text-green-700 border-green-200',
  Completed: 'bg-slate-100 text-slate-600 border-slate-200',
  Cancelled: 'bg-red-50 text-red-600 border-red-200',
};
const formatRM = (n: number) => new Intl.NumberFormat('en-MY', { style: 'currency', currency: 'MYR', maximumFractionDigits: 0 }).format(n);
const FEE: Record<FeeState, string> = {
  None: 'No fee', Held: 'Held by MySewa', Returned: 'Returned to tenant', 'To landlord': 'Paid to you',
};
const formatDate = (d: string) => new Date(d).toLocaleDateString('en-MY', { day: 'numeric', month: 'short', year: 'numeric' });

export default function LandlordBookings({ refreshKey = 0 }: { refreshKey?: number }) {
  const [rows, setRows] = useState<Rental[]>([]);
  const [loading, setLoading] = useState(true);
  const [showPast, setShowPast] = useState(false);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setRows(await getBookingsOnMyListings());
    setLoading(false);
  }, []);
  useEffect(() => { load(); }, [load, refreshKey]);

  const current = rows.filter((r) => r.state === 'Upcoming' || r.state === 'Active');
  const past = rows.filter((r) => r.state === 'Completed' || r.state === 'Cancelled').reverse();
  const shown = showPast ? past : current;

  const cancel = async (id: string) => {
    setBusy(true);
    const { ok, error } = await cancelRental(id);
    setBusy(false);
    setConfirmId(null);
    setNotice({ ok, text: ok ? 'Booking cancelled. The dates are free again.' : error ?? 'Could not cancel.' });
    if (ok) load();
  };

  return (
    <section id="bookings" className="mt-8 scroll-mt-24 bg-white border border-slate-200 rounded-2xl shadow-sm">
      <div className="p-5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold flex items-center gap-2"><CalendarCheck size={18} className="text-blue-600" /> Bookings</h2>
        <div className="flex gap-1 bg-slate-100 rounded-xl p-1 text-sm">
          {[{ k: false, label: `Upcoming & current (${current.length})` }, { k: true, label: `Past (${past.length})` }].map((t) => (
            <button key={String(t.k)} onClick={() => setShowPast(t.k)}
              className={`h-8 px-3 rounded-lg font-semibold cursor-pointer ${showPast === t.k ? 'bg-white shadow-sm text-slate-900' : 'text-slate-500'}`}>{t.label}</button>
          ))}
        </div>
      </div>

      {notice && (
        <div className={`m-5 mb-0 p-3 rounded-xl text-sm flex gap-2 border ${notice.ok ? 'bg-green-50 text-green-800 border-green-200' : 'bg-red-50 text-red-700 border-red-200'}`}>
          {notice.ok ? <CheckCircle size={16} className="shrink-0 mt-0.5" /> : <AlertCircle size={16} className="shrink-0 mt-0.5" />}
          <span className="flex-1">{notice.text}</span>
          <button onClick={() => setNotice(null)} aria-label="Close" className="cursor-pointer"><X size={16} /></button>
        </div>
      )}

      {loading ? (
        <div className="p-6 text-sm text-slate-500 flex items-center gap-2"><Loader2 size={16} className="animate-spin" /> Loading bookings...</div>
      ) : shown.length === 0 ? (
        <p className="p-6 text-sm text-slate-500">{showPast ? 'No past bookings yet.' : 'No upcoming bookings. When a tenant books one of your homes, it shows here.'}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-slate-500">
              <tr>
                <th className="px-5 py-3 font-semibold">Home</th>
                <th className="px-5 py-3 font-semibold">Tenant</th>
                <th className="px-5 py-3 font-semibold">Dates</th>
                <th className="px-5 py-3 font-semibold">Rent</th>
                <th className="px-5 py-3 font-semibold">Status</th>
                <th className="px-5 py-3 font-semibold">Booking fee</th>
                <th className="px-5 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {shown.map((r) => (
                <tr key={r.id}>
                  <td className="px-5 py-3 font-medium max-w-[200px] truncate">{r.propertyName}</td>
                  <td className="px-5 py-3">{r.otherName}</td>
                  <td className="px-5 py-3 whitespace-nowrap">{formatDate(r.startDate)} – {formatDate(r.endDate)}</td>
                  <td className="px-5 py-3 whitespace-nowrap">{formatRM(r.rent)}</td>
                  <td className="px-5 py-3"><span className={`text-xs font-semibold px-2.5 py-1 rounded-full border ${STATE_STYLE[r.state]}`}>{r.state}</span></td>
                  <td className="px-5 py-3 whitespace-nowrap text-xs">{r.feeStatus === 'None' ? 'No fee' : `${formatRM(r.bookingFee)} · ${FEE[r.feeStatus]}`}</td>
                  <td className="px-5 py-3 text-right whitespace-nowrap">
                    {(r.state === 'Upcoming' || r.state === 'Active') && (confirmId === r.id ? (
                      <span className="inline-flex gap-2 items-center">
                        <span className="text-xs text-slate-500">Cancel it?</span>
                        <button onClick={() => cancel(r.id)} disabled={busy} className="h-8 px-3 rounded-lg bg-red-600 text-white text-xs font-semibold cursor-pointer disabled:opacity-50">Yes, cancel</button>
                        <button onClick={() => setConfirmId(null)} className="h-8 px-3 rounded-lg text-xs font-semibold hover:bg-slate-100 cursor-pointer">No</button>
                      </span>
                    ) : (
                      <button onClick={() => setConfirmId(r.id)} className="h-8 px-3 rounded-lg border border-red-200 text-red-600 text-xs font-semibold hover:bg-red-50 cursor-pointer">Cancel</button>
                    ))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
