/**
 * AI Smart Match (/smartmatch) — signed-in users only.
 * Sends the tenant's preferences to our own backend (/api/match), which
 * filters listings from the database and asks Google Gemini to rank them.
 */

import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Dropdown from '../components/Dropdown';
import { Sparkles, MapPin, Bed, Bath, ShieldCheck, Loader2, AlertCircle, Lock, ArrowRight, PawPrint, Check } from 'lucide-react';
import Header from '../components/Header';
import Footer from '../components/Footer';
import Sdg9Hub from '../components/SDG9Hub';
import { supabase } from '../lib/supabase';
import { validateSession } from '../utils/sessionUtils';
import { UserSession } from '../types';

type Priority = 'safety' | 'price' | 'transit';

interface MatchItem {
    id: string;
    name: string;
    location: string;
    city: string;
    rent: number;
    bedrooms: number;
    bathrooms: number;
    score: number;
    stabilityScore: number;
    verified: boolean;
    image: string;
    type?: string | null;
    reason: string;
}

const PRIORITIES: { value: Priority; label: string; hint: string }[] = [
    { value: 'safety', label: 'Safety', hint: 'Verified, high score' },
    { value: 'price', label: 'Low price', hint: 'Cheaper homes first' },
    { value: 'transit', label: 'Near transport', hint: 'LRT, MRT or bus' },
];

const SIZE_FROM = [0, 500, 800, 1000, 1500, 2000];
const SIZE_TO = [0, 800, 1000, 1500, 2000, 3000];

const formatRM = (amount: number) =>
    new Intl.NumberFormat('en-MY', { style: 'currency', currency: 'MYR', maximumFractionDigits: 0 }).format(amount);

// Budget slider: the far left means "below RM 200", the far right means "RM 10,000 or more" (no limit)
const BUDGET_MIN = 150;
const BUDGET_MAX = 10050;
const NO_LIMIT = 100000; // sent to the server for "RM 10,000 or more"
const budgetLabel = (v: number) =>
    v <= BUDGET_MIN ? 'Below RM 200' : v >= BUDGET_MAX ? 'RM 10,000 or more' : `Up to ${formatRM(v)}`;
const budgetToSend = (v: number) => (v <= BUDGET_MIN ? 200 : v >= BUDGET_MAX ? NO_LIMIT : v);


const SAVE_KEY = 'mysewa_smartmatch';
const HOME_TYPES = ['Condominium', 'Apartment', 'Studio', 'Townhouse', 'Landed House', 'Duplex'];

export default function SmartMatchPage() {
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

    // Remember the form and results while this tab is open (cleared on sign out)
    const [saved] = useState<any>(() => {
        try { return JSON.parse(sessionStorage.getItem(SAVE_KEY) || 'null') ?? {}; } catch { return {}; }
    });
    const [budget, setBudget] = useState<number>(saved.budget ?? 2500);
    const [city, setCity] = useState<string>(saved.city ?? '');
    const [bedrooms, setBedrooms] = useState<number>(saved.bedrooms ?? 0);
    const [bathrooms, setBathrooms] = useState<number>(saved.bathrooms ?? 0);
    const [minSqft, setMinSqft] = useState<number>(saved.minSqft ?? 0);
    const [maxSqft, setMaxSqft] = useState<number>(saved.maxSqft ?? 0);
    const [priorities, setPriorities] = useState<Priority[]>(saved.priorities ?? ['safety']);
    const [pets, setPets] = useState<boolean>(saved.pets ?? false);
    const [types, setTypes] = useState<string[]>(saved.types ?? []);
    const [notes, setNotes] = useState<string>(saved.notes ?? '');

    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [results, setResults] = useState<MatchItem[] | null>(saved.results ?? null);
    const [source, setSource] = useState<'ai' | 'rules' | null>(saved.source ?? null);

    useEffect(() => {
        try {
            sessionStorage.setItem(SAVE_KEY, JSON.stringify({ budget, city, bedrooms, bathrooms, minSqft, maxSqft, priorities, pets, types, notes, results, source }));
        } catch { /* storage full or blocked: just do not remember */ }
    }, [budget, city, bedrooms, bathrooms, minSqft, maxSqft, priorities, pets, types, notes, results, source]);

    const resetForm = () => {
        setBudget(2500); setCity(''); setBedrooms(0); setBathrooms(0); setMinSqft(0); setMaxSqft(0);
        setPriorities(['safety']); setPets(false); setTypes([]); setNotes(''); setResults(null); setSource(null); setError(null);
        try { sessionStorage.removeItem(SAVE_KEY); } catch { /* ignore */ }
    };
    const [showSdgHub, setShowSdgHub] = useState(false);

    // Smart Match is for signed-in users only
    useEffect(() => {
        if (!session) {
            sessionStorage.setItem('redirect_after_login', '/smartmatch');
            navigate('/login', { replace: true });
        }
    }, [session, navigate]);

    if (!session) return null;

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);
        setResults(null);
        if (window.innerWidth < 1024) setTimeout(() => document.getElementById('sm-results')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);

        if (minSqft > 0 && maxSqft > 0 && minSqft > maxSqft) {
            setError('The minimum size cannot be bigger than the maximum size.');
            return;
        }

        const { data } = await supabase.auth.getSession();
        const token = data.session?.access_token;
        if (!token) {
            sessionStorage.setItem('redirect_after_login', '/smartmatch');
            navigate('/login');
            return;
        }

        setLoading(true);
        try {
            const res = await fetch('/api/match', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
                body: JSON.stringify({ budget: budgetToSend(budget), city, types, bedrooms, bathrooms, minSqft, maxSqft, priorities, pets, notes }),
            });
            const json = await res.json().catch(() => ({}));
            if (!res.ok) {
                setError(json.error || 'Something went wrong. Please try again.');
            } else {
                setResults(json.matches ?? []);
                if (window.innerWidth < 1024) setTimeout(() => document.getElementById('sm-results')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 100);
                setSource(json.source ?? null);
            }
        } catch {
            setError('Could not reach the server. Please check your connection and try again.');
        } finally {
            setLoading(false);
        }
    };

    const inputClass =
        'w-full h-12 px-4 bg-white border border-outline-variant rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary';

    return (
        <div className="min-h-screen bg-surface font-sans text-on-surface flex flex-col">
            <Header
                onNavigate={() => navigate('/home')}
                activeSection=""
                userProfile={{ name: session.name, score: 0, role: session.role }}
                showRegister={false}
            />

            <main className="flex-grow w-full max-w-7xl mx-auto px-4 md:px-8 py-10 space-y-8">
                <section className="space-y-3">
                    <h1 className="text-3xl md:text-4xl font-extrabold tracking-tight">Find homes that fit you</h1>
                </section>

                <section className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-start">
                    {/* Preferences form */}
                    <form onSubmit={handleSubmit} className="bg-white border border-outline-variant/40 rounded-2xl p-6 md:p-8 shadow-sm space-y-8">
                        <div className="space-y-6">
                        <h2 className="text-lg font-bold">What you need</h2>
                        <div className="space-y-2">
                            <div className="flex items-baseline justify-between">
                                <label htmlFor="sm-budget" className="text-sm font-semibold">Monthly budget</label>
                                <span className="text-sm font-bold text-primary">{budgetLabel(budget)}</span>
                            </div>
                            <input
                                id="sm-budget"
                                type="range"
                                min={BUDGET_MIN}
                                max={BUDGET_MAX}
                                step={50}
                                value={budget}
                                onChange={(e) => setBudget(Number(e.target.value))}
                                className="w-full accent-[var(--color-primary,#0040a1)] cursor-pointer"
                            />
                            <div className="flex justify-between text-[11px] text-slate-500">
                                <span>Below RM 200</span>
                                <span>RM 10,000+</span>
                            </div>
                        </div>

                        <div className="space-y-1.5">
                            <label htmlFor="sm-city" className="text-sm font-semibold">Area <span className="font-normal text-slate-500">(optional)</span></label>
                            <input
                                id="sm-city"
                                type="text"
                                maxLength={60}
                                value={city}
                                onChange={(e) => setCity(e.target.value)}
                                placeholder="e.g. Kuala Lumpur, Bangsar, Penang"
                                className={inputClass}
                            />
                        </div>

                        <div className="space-y-1.5">
                            <span className="text-sm font-semibold">Home type <span className="font-normal text-slate-500">(pick any)</span></span>
                            <div className="flex flex-wrap gap-2" role="group" aria-label="Home type">
                                <button type="button" aria-pressed={types.length === 0} onClick={() => setTypes([])}
                                    className={`h-9 px-3.5 rounded-full border text-sm font-medium cursor-pointer transition-colors ${types.length === 0 ? 'border-primary bg-primary/5 text-primary' : 'border-outline-variant/50 hover:border-primary/40'}`}>
                                    Any type
                                </button>
                                {HOME_TYPES.map((t) => {
                                    const on = types.includes(t);
                                    return (
                                        <button key={t} type="button" aria-pressed={on}
                                            onClick={() => setTypes((prev) => (on ? prev.filter((x) => x !== t) : [...prev, t]))}
                                            className={`h-9 px-3.5 rounded-full border text-sm font-medium cursor-pointer transition-colors flex items-center gap-1 ${on ? 'border-primary bg-primary/5 text-primary' : 'border-outline-variant/50 hover:border-primary/40'}`}>
                                            {on && <Check size={13} />} {t}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                            <div className="space-y-1.5">
                                <label htmlFor="sm-beds" className="text-sm font-semibold block">Bedrooms</label>
                                <Dropdown id="sm-beds" value={String(bedrooms)} onChange={(v) => setBedrooms(Number(v))} className={`${inputClass} text-left`} options={[{ value: '0', label: 'Any' }, { value: '1', label: '1' }, { value: '2', label: '2' }, { value: '3', label: '3' }, { value: '4', label: '4+' }]} />
                            </div>
                            <div className="space-y-1.5">
                                <label htmlFor="sm-baths" className="text-sm font-semibold block">Bathrooms</label>
                                <Dropdown id="sm-baths" value={String(bathrooms)} onChange={(v) => setBathrooms(Number(v))} className={`${inputClass} text-left`} options={[{ value: '0', label: 'Any' }, { value: '1', label: '1' }, { value: '2', label: '2' }, { value: '3', label: '3+' }]} />
                            </div>
                        </div>

                        <div className="space-y-1.5">
                            <span className="text-sm font-semibold">Size (sqft) <span className="font-normal text-slate-500">(optional)</span></span>
                            <div className="flex items-center gap-2">
                                <div className="flex-1"><Dropdown id="sm-min-size" value={String(minSqft)} onChange={(v) => setMinSqft(Number(v))} className={inputClass} options={SIZE_FROM.map((v) => ({ value: String(v), label: v ? `From ${v.toLocaleString()}` : 'Any min' }))} /></div>
                                <span className="text-slate-500">–</span>
                                <div className="flex-1"><Dropdown id="sm-max-size" value={String(maxSqft)} onChange={(v) => setMaxSqft(Number(v))} className={inputClass} options={SIZE_TO.map((v) => ({ value: String(v), label: v ? `To ${v.toLocaleString()}` : 'Any max' }))} /></div>
                            </div>
                        </div>

                        </div>

                        <div className="space-y-6 pt-8 border-t border-slate-100">
                        <h2 className="text-lg font-bold">What you care about</h2>
                        <label className="flex items-start gap-3 p-3 rounded-xl border border-outline-variant/50 cursor-pointer hover:border-primary/40">
                            <input type="checkbox" checked={pets} onChange={(e) => setPets(e.target.checked)} className="mt-0.5 w-4 h-4 accent-blue-600" />
                            <span className="text-sm">
                                <span className="font-semibold flex items-center gap-1.5"><PawPrint size={15} /> I have a pet</span>
                                <span className="text-xs text-slate-500">Only show homes that allow pets.</span>
                            </span>
                        </label>

                        <div className="space-y-1.5">
                            <span className="text-sm font-semibold">What matters most? <span className="font-normal text-slate-500">(pick any)</span></span>
                            <div className="grid grid-cols-3 gap-2">
                                {PRIORITIES.map((p) => {
                                    const on = priorities.includes(p.value);
                                    return (
                                        <button
                                            key={p.value}
                                            type="button"
                                            aria-pressed={on}
                                            onClick={() => setPriorities((prev) => (on ? prev.filter((x) => x !== p.value) : [...prev, p.value]))}
                                            className={`relative text-left p-3 rounded-xl border text-sm transition-all cursor-pointer ${on ? 'border-primary bg-primary/5 text-primary' : 'border-outline-variant/50 hover:border-primary/40'}`}
                                        >
                                            {on && <Check size={14} className="absolute top-2 right-2" />}
                                            <span className="font-semibold block pr-4">{p.label}</span>
                                            <span className="text-[11px] text-slate-500">{p.hint}</span>
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        <div className="space-y-1.5">
                            <label htmlFor="sm-notes" className="text-sm font-semibold">Anything else? <span className="font-normal text-slate-500">(optional)</span></label>
                            <textarea
                                id="sm-notes"
                                rows={3}
                                maxLength={300}
                                value={notes}
                                onChange={(e) => setNotes(e.target.value)}
                                placeholder="e.g. near LRT, has a pool, pet friendly"
                                className="w-full px-4 py-3 bg-white border border-outline-variant rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary resize-none"
                            />
                            <p className="text-[11px] text-slate-500 text-right">{notes.length}/300</p>
                        </div>

                        <div className="flex gap-3">
                        <button
                            type="submit"
                            disabled={loading}
                            className="flex-1 h-12 bg-primary text-on-primary rounded-xl font-semibold text-sm flex items-center justify-center gap-2 hover:brightness-110 disabled:opacity-60 cursor-pointer"
                        >
                            {loading ? <><Loader2 size={18} className="animate-spin" /> Finding your matches...</> : <><Sparkles size={18} /> Find my match</>}
                        </button>
                            <button type="button" onClick={resetForm} disabled={loading}
                                className="h-12 px-5 border border-outline-variant rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50 cursor-pointer">
                                Clear
                            </button>
                        </div>

                        <p className="text-[11px] text-slate-500 flex gap-1.5 leading-relaxed">
                            <Lock size={13} className="shrink-0 mt-0.5" />
                            Only your preferences above are sent to Google Gemini. Your name and email are never shared.
                        </p>
                        </div>
                    </form>

                    {/* Results */}
                    <div id="sm-results" className="space-y-4 scroll-mt-24 lg:sticky lg:top-24">
                        {error && (
                            <div className="p-4 bg-red-50 border border-red-200 text-red-700 rounded-xl text-sm flex gap-2">
                                <AlertCircle size={18} className="shrink-0" /> {error}
                            </div>
                        )}


                        {!results && !loading && !error && (
                            <div className="bg-white border border-outline-variant/40 rounded-2xl p-6 md:p-8 shadow-sm space-y-5">
                                <h2 className="text-lg font-bold flex items-center gap-2"><Sparkles size={18} className="text-primary" /> How it works</h2>
                                <ol className="space-y-4 text-sm">
                                    {[
                                        ['Tell us what you need', 'Budget, area, home type, rooms and what matters most to you.'],
                                        ['We check real homes', 'Only homes on MySewa that fit your budget, type and pets are kept.'],
                                        ['AI picks your best 5', 'Gemini ranks them and explains in one line why each fits you.'],
                                    ].map(([t, d], i) => (
                                        <li key={t} className="flex gap-3">
                                            <span className="w-7 h-7 rounded-full bg-primary/10 text-primary font-bold flex items-center justify-center shrink-0">{i + 1}</span>
                                            <span><span className="font-semibold block">{t}</span><span className="text-slate-500">{d}</span></span>
                                        </li>
                                    ))}
                                </ol>
                                <p className="text-sm text-slate-500 border-t border-slate-100 pt-4">Your matches will show here after you press <b>Find my match</b>.</p>
                            </div>
                        )}

                        {loading && (
                            <div className="bg-white border border-outline-variant/40 rounded-2xl p-10 text-center text-sm text-slate-500 flex flex-col items-center gap-3">
                                <Loader2 size={28} className="animate-spin text-primary" />
                                Looking at the homes on MySewa for you...
                            </div>
                        )}

                        {results && (
                            <>
                                <div className="flex items-center justify-between">
                                    <h2 className="text-xl font-bold">Your matches ({results.length})</h2>
                                    {source === 'ai' ? (
                                        <span className="text-xs font-bold bg-primary/10 text-primary px-3 py-1 rounded-full flex items-center gap-1">
                                            <Sparkles size={12} /> Picked by AI
                                        </span>
                                    ) : (
                                        <span className="text-xs font-bold bg-slate-100 text-slate-600 px-3 py-1 rounded-full" title="The AI was not available, so a simple scoring rule was used.">
                                            Basic match
                                        </span>
                                    )}
                                </div>
                                {source !== 'ai' && (
                                    <p className="text-xs text-slate-500">The AI is busy right now, so these homes are ranked by your budget, area and rooms. Try again in a minute for AI picks.</p>
                                )}

                                {results.length === 0 ? (
                                    <div className="bg-white border border-outline-variant/40 rounded-2xl p-8 text-center text-sm text-slate-500">
                                        No homes fit yet. Try a higher budget, another home type, or leave the area empty.
                                    </div>
                                ) : (
                                    results.map((m, i) => (
                                        <div
                                            key={m.id}
                                            onClick={() => navigate(`/property/${m.id}`)}
                                            className="bg-white border border-outline-variant/40 rounded-2xl overflow-hidden flex flex-col sm:flex-row shadow-sm hover:shadow-md transition-all cursor-pointer"
                                        >
                                            <div className="sm:w-40 h-40 sm:h-auto bg-slate-100 shrink-0 relative">
                                                {m.image && <img src={m.image} alt={m.name} className="w-full h-full object-cover" />}
                                                <span className="absolute top-2 left-2 bg-white/95 text-xs font-extrabold px-2 py-0.5 rounded-full shadow">#{i + 1}</span>
                                            </div>
                                            <div className="p-4 flex-1 min-w-0 space-y-2">
                                                <div className="flex items-start justify-between gap-3">
                                                    <div className="min-w-0">
                                                        <h3 className="font-bold flex items-center gap-1.5 min-w-0">
                                                            <span className="truncate">{m.name}</span>
                                                            {m.verified && <ShieldCheck size={16} className="text-primary shrink-0" aria-label="Verified" />}
                                                        </h3>
                                                        <p className="text-xs text-slate-500 flex items-center gap-1 min-w-0"><MapPin size={12} className="shrink-0" /> <span className="truncate">{m.location}</span></p>
                                                    </div>
                                                    <span className="shrink-0 text-xs font-extrabold text-primary bg-primary/10 px-2 py-1 rounded-lg whitespace-nowrap">{m.score}% match</span>
                                                </div>
                                                <p className="text-sm text-on-surface bg-surface-container-low rounded-lg px-3 py-2 flex gap-2">
                                                    <Sparkles size={14} className="text-primary shrink-0 mt-0.5" /> {m.reason}
                                                </p>
                                                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                                                    <span className="font-bold text-primary text-sm">{formatRM(m.rent)}<span className="font-normal text-slate-500"> /month</span></span>
                                                    {m.type && <span className="font-medium text-slate-600">{m.type}</span>}
                                                    <span className="flex items-center gap-1"><Bed size={13} /> {m.bedrooms}</span>
                                                    <span className="flex items-center gap-1"><Bath size={13} /> {m.bathrooms}</span>
                                                    <span>Stability {m.stabilityScore}</span>
                                                    <span className="ml-auto flex items-center gap-1 text-primary font-semibold whitespace-nowrap">View <ArrowRight size={13} /></span>
                                                </div>
                                            </div>
                                        </div>
                                    ))
                                )}
                            </>
                        )}
                    </div>
                </section>
            </main>

            <Footer onSdgClick={() => setShowSdgHub(true)} onLinkClick={() => { }} />
            {showSdgHub && <Sdg9Hub onClose={() => setShowSdgHub(false)} />}
        </div>
    );
}
