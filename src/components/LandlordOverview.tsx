/**
 * Landlord dashboard overview — all data comes from the database:
 * the landlord's own profile, stats from their listings, and tenant inquiries.
 */

import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Building2, Home, Wallet, ShieldCheck, Plus, Inbox, Loader2 } from 'lucide-react';
import { getCurrentUserId } from '../lib/auth';
import { getPropertiesByLandlord } from '../lib/properties';
import { getMyLandlordInquiries, LandlordInquiry } from '../lib/inquiries';
import { DBPropertyFull } from '../lib/database.types';

interface LandlordOverviewProps {
  refreshKey?: number;
  onAddProperty: () => void;
  onManageProperties: () => void;
}

const formatRM = (amount: number) =>
  new Intl.NumberFormat('en-MY', { style: 'currency', currency: 'MYR', maximumFractionDigits: 0 }).format(amount);

export default function LandlordOverview({ refreshKey = 0, onAddProperty, onManageProperties }: LandlordOverviewProps) {
  const navigate = useNavigate();
  const [listings, setListings] = useState<DBPropertyFull[]>([]);
  const [inquiries, setInquiries] = useState<LandlordInquiry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      const uid = await getCurrentUserId();
      if (!uid) { setLoading(false); return; }
      const [rows, inq] = await Promise.all([getPropertiesByLandlord(uid), getMyLandlordInquiries()]);
      setListings(rows);
      setInquiries(inq);
      setLoading(false);
    })();
  }, [refreshKey]);

  const stats = useMemo(() => {
    const verified = listings.filter((l) => l.is_verified).length;
    const occupied = listings.filter((l) => l.status === 'Occupied').length;
    const vacant = listings.filter((l) => l.status === 'Vacant').length;
    const maintenance = listings.filter((l) => l.status === 'Maintenance').length;
    const income = listings.reduce((sum, l) => sum + Number(l.monthly_rent) * (l.occupied_units ?? 0), 0);
    const rentedUnits = listings.reduce((sum, l) => sum + (l.occupied_units ?? 0), 0);
    const avgScore = listings.length
      ? Math.round(listings.reduce((sum, l) => sum + (l.stability_score ?? 0), 0) / listings.length)
      : 0;
    return { verified, occupied, vacant, maintenance, income, rentedUnits, avgScore };
  }, [listings]);

  const unreadCount = inquiries.filter((i) => i.status === 'unread').length;

  if (loading) {
    return <div className="flex items-center gap-2 text-sm text-slate-500 py-10"><Loader2 size={18} className="animate-spin" /> Loading your dashboard...</div>;
  }

  const statCards = [
    { icon: Building2, label: 'Listings', value: String(listings.length), sub: `${stats.verified} verified · ${listings.length - stats.verified} not verified` },
    { icon: Home, label: 'Occupied', value: `${stats.occupied}/${listings.length}`, sub: `${stats.vacant} vacant · ${stats.maintenance} maintenance` },
    { icon: Wallet, label: 'Monthly rent income', value: formatRM(stats.income), sub: `from ${stats.rentedUnits} rented unit${stats.rentedUnits === 1 ? '' : 's'}` },
    { icon: ShieldCheck, label: 'Avg. Stability Score', value: listings.length ? String(stats.avgScore) : '–', sub: 'verified listings score higher' },
  ];

  return (
    <div className="space-y-6">
      {/* Stats */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {statCards.map(({ icon: Icon, label, value, sub }, i) => {
          const body = (
            <>
              <p className="text-xs text-slate-500 flex items-center gap-1.5"><Icon size={15} className="text-brand-primary" /> {label}</p>
              <p className="text-2xl font-extrabold mt-1">{value}</p>
              <p className="text-[11px] text-slate-500 mt-0.5">{sub}</p>
            </>
          );
          // The "Listings" card opens My Properties
          return i === 0 ? (
            <button key={label} onClick={onManageProperties} className="text-left bg-white border border-slate-200 rounded-2xl p-5 hover:border-brand-primary/40 hover:shadow-md transition-all cursor-pointer">
              {body}
              <p className="text-xs font-semibold text-brand-primary mt-2">Manage listings →</p>
            </button>
          ) : (
            <div key={label} className="bg-white border border-slate-200 rounded-2xl p-5">{body}</div>
          );
        })}
      </section>

      {unreadCount > 0 && (
        <button
          onClick={() => navigate('/messages')}
          className="w-full flex items-center gap-3 text-left bg-brand-light-blue border border-brand-border rounded-xl px-4 py-3 hover:border-brand-primary/40 cursor-pointer"
        >
          <span className="w-8 h-8 rounded-full bg-brand-primary text-white flex items-center justify-center shrink-0"><Inbox size={16} /></span>
          <span className="text-sm text-slate-800 flex-1">
            You have <b>{unreadCount} new message{unreadCount > 1 ? 's' : ''}</b> from tenants.
          </span>
          <span className="text-sm font-semibold text-brand-primary">Open Messages →</span>
        </button>
      )}

      {listings.length > 0 && stats.verified < listings.length ? (
        <p className="text-xs text-slate-500 bg-amber-50 border border-amber-200 rounded-xl px-4 py-2.5">
          {listings.length - stats.verified} of your listings {listings.length - stats.verified === 1 ? 'is' : 'are'} not verified yet. Verified listings get a higher Stability Score and more trust from tenants.{' '}
          <button onClick={onManageProperties} className="underline font-semibold cursor-pointer">Manage listings</button>
        </p>
      ) : null}

    </div>
  );
}
