/**
 * Find homes (/properties): every home on MySewa with search, filters and sorting.
 * Open to everyone (logged out visitors come here from the landing page search).
 */

import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Search, MapPin, BedDouble, Bath, Maximize2, ShieldCheck, PawPrint, Train, Map as MapIcon, Loader2, X, Home } from 'lucide-react';
import Header from '../components/Header';
import Footer from '../components/Footer';
import Dropdown from '../components/Dropdown';
import { validateSession } from '../utils/sessionUtils';
import { UserSession } from '../types';
import { getListingHomes, ListingHome } from '../lib/properties';

const formatRM = (n: number) => new Intl.NumberFormat('en-MY', { style: 'currency', currency: 'MYR', maximumFractionDigits: 0 }).format(n);
const TYPES = ['Condominium', 'Apartment', 'Studio', 'Townhouse', 'Landed House', 'Duplex'];
const RENT = [0, 500, 1000, 1500, 2000, 3000, 5000];
const PAGE = 12;

export default function PropertyListingPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [session] = useState<UserSession | null>(() => {
    try {
      const saved = localStorage.getItem('mysewa_session');
      const parsed = saved ? (JSON.parse(saved) as UserSession) : null;
      return validateSession(parsed) ? parsed : null;
    } catch {
      return null;
    }
  });

  const [homes, setHomes] = useState<ListingHome[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState(params.get('search') ?? '');
  const [type, setType] = useState('');
  const [maxRent, setMaxRent] = useState('0');
  const [beds, setBeds] = useState('0');
  const [pets, setPets] = useState(false);
  const [transit, setTransit] = useState(false);
  const [verified, setVerified] = useState(false);
  const [sort, setSort] = useState('new');
  const [shownCount, setShownCount] = useState(PAGE);

  useEffect(() => { getListingHomes().then((h) => { setHomes(h); setLoading(false); }); }, []);
  useEffect(() => { setShownCount(PAGE); }, [query, type, maxRent, beds, pets, transit, verified, sort]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = homes.filter((h) =>
      (!q || h.name.toLowerCase().includes(q) || h.area.toLowerCase().includes(q)) &&
      (!type || h.type === type) &&
      (maxRent === '0' || h.rent <= Number(maxRent)) &&
      h.bedrooms >= Number(beds) &&
      (!pets || h.pets) && (!transit || h.transit) && (!verified || h.verified));
    const by: Record<string, (a: ListingHome, b: ListingHome) => number> = {
      new: (a, b) => b.createdAt.localeCompare(a.createdAt),
      cheap: (a, b) => a.rent - b.rent,
      expensive: (a, b) => b.rent - a.rent,
      safe: (a, b) => (b.score ?? 0) - (a.score ?? 0),
    };
    return list.sort(by[sort]);
  }, [homes, query, type, maxRent, beds, pets, transit, verified, sort]);

  const filtersOn = !!(type || maxRent !== '0' || beds !== '0' || pets || transit || verified);
  const clearAll = () => { setQuery(''); setType(''); setMaxRent('0'); setBeds('0'); setPets(false); setTransit(false); setVerified(false); };
  const field = 'h-11 w-full px-4 bg-white border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-600';
  const toggle = (on: boolean) => `h-9 px-3.5 rounded-full border text-sm cursor-pointer flex items-center gap-1.5 ${on ? 'border-blue-600 bg-blue-50 text-blue-700 font-semibold' : 'border-slate-200 bg-white hover:border-slate-300'}`;

  return (
    <div className="min-h-screen bg-surface font-sans text-on-surface flex flex-col">
      <Header onNavigate={() => navigate(session ? '/home' : '/')} activeSection="" userProfile={session ? { name: session.name, score: 0, role: session.role } : undefined} showRegister={!session} />

      <main className="flex-grow w-full max-w-7xl mx-auto px-4 md:px-6 py-10 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h1 className="text-3xl font-extrabold tracking-tight">Find homes</h1>
          <button onClick={() => navigate('/map')} className="text-sm font-semibold text-blue-700 hover:underline flex items-center gap-1.5 cursor-pointer"><MapIcon size={16} /> View on map</button>
        </div>

        {/* Search and filters */}
        <section className="bg-white border border-slate-200 rounded-2xl p-4 md:p-5 shadow-sm space-y-4" aria-label="Search and filters">
          <div className="grid grid-cols-1 md:grid-cols-[1fr_190px_170px_160px_170px] gap-3">
            <div className="relative">
              <Search size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" />
              <input value={query} onChange={(e) => setQuery(e.target.value)} maxLength={80} placeholder="Search name or area, e.g. Batu Pahat" aria-label="Search homes" className={`${field} pl-10`} />
            </div>
            <Dropdown id="f-type" value={type} onChange={setType} className={field} placeholder="Any type" options={[{ value: '', label: 'Any type' }, ...TYPES.map((t) => ({ value: t, label: t }))]} />
            <Dropdown id="f-rent" value={maxRent} onChange={setMaxRent} className={field} options={RENT.map((v) => ({ value: String(v), label: v ? `Up to ${formatRM(v)}` : 'Any rent' }))} />
            <Dropdown id="f-beds" value={beds} onChange={setBeds} className={field} options={[0, 1, 2, 3, 4].map((v) => ({ value: String(v), label: v ? `${v}+ bedrooms` : 'Any bedrooms' }))} />
            <Dropdown id="f-sort" value={sort} onChange={setSort} className={field} options={[
              { value: 'new', label: 'Newest first' }, { value: 'cheap', label: 'Lowest rent' }, { value: 'expensive', label: 'Highest rent' }, { value: 'safe', label: 'Highest Stability Score' },
            ]} />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" aria-pressed={pets} onClick={() => setPets((v) => !v)} className={toggle(pets)}><PawPrint size={15} /> Pets allowed</button>
            <button type="button" aria-pressed={transit} onClick={() => setTransit((v) => !v)} className={toggle(transit)}><Train size={15} /> Near transport</button>
            <button type="button" aria-pressed={verified} onClick={() => setVerified((v) => !v)} className={toggle(verified)}><ShieldCheck size={15} /> Verified only</button>
            {(filtersOn || query) && <button type="button" onClick={clearAll} className="ml-auto text-sm font-semibold text-slate-500 hover:text-slate-800 flex items-center gap-1 cursor-pointer"><X size={15} /> Clear all</button>}
          </div>
        </section>

        <p className="text-sm text-slate-500" aria-live="polite">{loading ? 'Loading homes...' : `${results.length} home${results.length === 1 ? '' : 's'} found`}</p>

        {loading ? (
          <div className="flex justify-center py-16"><Loader2 size={28} className="animate-spin text-blue-600" /></div>
        ) : results.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-3">
            <Home size={32} className="mx-auto text-slate-300" />
            <p className="font-semibold text-slate-700">No homes match your search</p>
            <button onClick={clearAll} className="h-10 px-5 rounded-xl bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 cursor-pointer">Clear filters</button>
          </div>
        ) : (
          <>
            <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {results.slice(0, shownCount).map((h) => (
                <li key={h.id}>
                  <button onClick={() => navigate(`/property/${h.id}`)} className="group w-full text-left bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm hover:shadow-md transition-shadow cursor-pointer">
                    <div className="relative h-48 bg-slate-100">
                      {h.image ? <img src={h.image} alt={h.name} className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500" loading="lazy" /> : <div className="w-full h-full flex items-center justify-center text-slate-300"><Home size={32} /></div>}
                      {h.score != null && <span className="absolute top-3 left-3 bg-amber-300 text-slate-900 text-xs font-bold px-2.5 py-1 rounded-full">{h.score} Score</span>}
                      {h.maintenance && <span className="absolute top-3 right-3 bg-white/95 text-amber-700 text-xs font-semibold px-2.5 py-1 rounded-full">Under maintenance</span>}
                    </div>
                    <div className="p-4 space-y-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <h2 className="font-bold text-slate-900 truncate">{h.name}</h2>
                        {h.verified && <ShieldCheck size={16} className="text-blue-600 shrink-0" aria-label="Verified" />}
                      </div>
                      <p className="text-sm text-slate-500 flex items-center gap-1 min-w-0"><MapPin size={14} className="shrink-0" /> <span className="truncate">{h.area}</span></p>
                      <p className="text-sm text-slate-600 flex flex-wrap items-center gap-x-3 gap-y-1">
                        {h.type && <span>{h.type}</span>}
                        <span className="flex items-center gap-1"><BedDouble size={14} /> {h.bedrooms}</span>
                        <span className="flex items-center gap-1"><Bath size={14} /> {h.bathrooms}</span>
                        {h.sqft && <span className="flex items-center gap-1"><Maximize2 size={13} /> {h.sqft} sqft</span>}
                      </p>
                      <p className="pt-2 border-t border-slate-100 text-lg font-extrabold text-blue-700">{formatRM(h.rent)}<span className="text-sm font-medium text-slate-500"> /month</span></p>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
            {shownCount < results.length && (
              <div className="text-center">
                <button onClick={() => setShownCount((c) => c + PAGE)} className="h-11 px-6 rounded-xl border border-slate-200 bg-white text-sm font-semibold hover:bg-slate-50 cursor-pointer">Show more homes</button>
              </div>
            )}
          </>
        )}
      </main>

      <Footer />
    </div>
  );
}
