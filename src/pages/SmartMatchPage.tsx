/**
 * AI Smart Match (/smartmatch) — signed-in users only.
 * Sends the tenant's preferences to our own backend (/api/match), which
 * filters listings from the database and asks Google Gemini to rank them.
 */

import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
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

    const [budget, setBudget] = useState(2500);
    const [city, setCity] = useState('');
    const [bedrooms, setBedrooms] = useState(0);
    const [bathrooms, setBathrooms] = useState(0);
    const [minSqft, setMinSqft] = useState(0);
    const [maxSqft, setMaxSqft] = useState(0);
    const [priorities, setPriorities] = useState<Priority[]>(['safety']);
    const [pets, setPets] = useState(false);
    const [notes, setNotes] = useState('');

    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [results, setResults] = useState<MatchItem[] | null>(null);
    const [source, setSource] = useState<'ai' | 'rules' | null>(null);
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
                body: JSON.stringify({ budget: budgetToSend(budget), city, bedrooms, bathrooms, minSqft, maxSqft, priorities, pets, notes }),
            });
            const json = await res.json().catch(() => ({}));
            if (!res.ok) {
                setError(json.error || 'Something went wrong. Please try again.');
            } else {
                setResults(json.matches ?? []);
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

            <main className="flex-grow w-full max-w-6xl mx-auto px-4 md:px-10 py-10 space-y-10">
                <section className="space-y-3">
                    <div className="inline-flex items-center gap-1.5 bg-primary/10 text-primary px-3 py-1 rounded-full text-xs font-bold">
                        <Sparkles size={14} /> AI Smart Match
                    </div>
                    <h1 className="text-3xl md:text-4xl font-extrabold tracking-tight">Find homes that fit you</h1>
                    <p className="text-on-surface-variant max-w-2xl">
                        Tell us what you need. Our AI looks at the homes on MySewa and picks the best ones for you, with a short reason for each.
                    </p>
                </section>

                <section className="grid grid-cols-1 lg:grid-cols-5 gap-8 items-start">
                    {/* Preferences form */}
                    <form onSubmit={handleSubmit} className="lg:col-span-2 bg-white border border-outline-variant/40 rounded-2xl p-6 space-y-5 shadow-sm">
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
                            <div className="flex justify-between text-[11px] text-slate-400">
                                <span>Below RM 200</span>
                                <span>RM 10,000+</span>
                            </div>
                        </div>

                        <div className="space-y-1.5">
                            <label htmlFor="sm-city" className="text-sm font-semibold">Area <span className="font-normal text-slate-400">(optional)</span></label>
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

                        <div className="grid grid-cols-2 gap-3">
                            <div className="space-y-1.5">
                                <label htmlFor="sm-beds" className="text-sm font-semibold">Bedrooms</label>
                                <select id="sm-beds" value={bedrooms} onChange={(e) => setBedrooms(Number(e.target.value))} className={inputClass}>
                                    <option value={0}>Any</option>
                                    <option value={1}>1</option>
                                    <option value={2}>2</option>
                                    <option value={3}>3</option>
                                    <option value={4}>4+</option>
                                </select>
                            </div>
                            <div className="space-y-1.5">
                                <label htmlFor="sm-baths" className="text-sm font-semibold">Bathrooms</label>
                                <select id="sm-baths" value={bathrooms} onChange={(e) => setBathrooms(Number(e.target.value))} className={inputClass}>
                                    <option value={0}>Any</option>
                                    <option value={1}>1</option>
                                    <option value={2}>2</option>
                                    <option value={3}>3+</option>
                                </select>
                            </div>
                        </div>

                        <div className="space-y-1.5">
                            <span className="text-sm font-semibold">Size (sqft) <span className="font-normal text-slate-400">(optional)</span></span>
                            <div className="flex items-center gap-2">
                                <select aria-label="Minimum size" value={minSqft} onChange={(e) => setMinSqft(Number(e.target.value))} className={inputClass}>
                                    {SIZE_FROM.map((v) => <option key={v} value={v}>{v ? `From ${v.toLocaleString()}` : 'Any min'}</option>)}
                                </select>
                                <span className="text-slate-400">–</span>
                                <select aria-label="Maximum size" value={maxSqft} onChange={(e) => setMaxSqft(Number(e.target.value))} className={inputClass}>
                                    {SIZE_TO.map((v) => <option key={v} value={v}>{v ? `To ${v.toLocaleString()}` : 'Any max'}</option>)}
                                </select>
                            </div>
                        </div>

                        <label className="flex items-start gap-3 p-3 rounded-xl border border-outline-variant/50 cursor-pointer hover:border-primary/40">
                            <input type="checkbox" checked={pets} onChange={(e) => setPets(e.target.checked)} className="mt-0.5 w-4 h-4 accent-blue-600" />
                            <span className="text-sm">
                                <span className="font-semibold flex items-center gap-1.5"><PawPrint size={15} /> I have a pet</span>
                                <span className="text-xs text-slate-500">Only show homes that allow pets.</span>
                            </span>
                        </label>

                        <div className="space-y-1.5">
                            <span className="text-sm font-semibold">What matters most? <span className="font-normal text-slate-400">(pick any)</span></span>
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
                            <label htmlFor="sm-notes" className="text-sm font-semibold">Anything else? <span className="font-normal text-slate-400">(optional)</span></label>
                            <textarea
                                id="sm-notes"
                                rows={3}
                                maxLength={300}
                                value={notes}
                                onChange={(e) => setNotes(e.target.value)}
                                placeholder="e.g. near LRT, has a pool, pet friendly"
                                className="w-full px-4 py-3 bg-white border border-outline-variant rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary resize-none"
                            />
                            <p className="text-[11px] text-slate-400 text-right">{notes.length}/300</p>
                        </div>

                        <button
                            type="submit"
                            disabled={loading}
                            className="w-full h-12 bg-primary text-on-primary rounded-xl font-semibold text-sm flex items-center justify-center gap-2 hover:brightness-110 disabled:opacity-60 cursor-pointer"
                        >
                            {loading ? <><Loader2 size={18} className="animate-spin" /> Finding your matches...</> : <><Sparkles size={18} /> Find my match</>}
                        </button>

                        <p className="text-[11px] text-slate-500 flex gap-1.5 leading-relaxed">
                            <Lock size={13} className="shrink-0 mt-0.5" />
                            Only your preferences above are sent to Google Gemini. Your name and email are never shared.
                        </p>
                    </form>

                    {/* Results */}
                    <div className="lg:col-span-3 space-y-4">
                        {error && (
                            <div className="p-4 bg-red-50 border border-red-200 text-red-700 rounded-xl text-sm flex gap-2">
                                <AlertCircle size={18} className="shrink-0" /> {error}
                            </div>
                        )}

                        {!results && !loading && !error && (
                            <div className="bg-white border border-dashed border-outline-variant rounded-2xl p-10 text-center text-sm text-slate-500">
                                Fill in the form and press <b>Find my match</b>. It takes a few seconds.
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

                                {results.length === 0 ? (
                                    <div className="bg-white border border-outline-variant/40 rounded-2xl p-8 text-center text-sm text-slate-500">
                                        No homes fit this budget yet. Try a higher budget or leave the area empty.
                                    </div>
                                ) : (
                                    results.map((m, i) => (
                                        <div
                                            key={m.id}
                                            onClick={() => navigate(`/property/${m.id}`)}
                                            className="bg-white border border-outline-variant/40 rounded-2xl overflow-hidden flex flex-col sm:flex-row shadow-sm hover:shadow-md transition-all cursor-pointer"
                                        >
                                            <div className="sm:w-48 h-40 sm:h-auto bg-slate-100 shrink-0 relative">
                                                {m.image && <img src={m.image} alt={m.name} className="w-full h-full object-cover" />}
                                                <span className="absolute top-2 left-2 bg-white/95 text-xs font-extrabold px-2 py-0.5 rounded-full shadow">#{i + 1}</span>
                                            </div>
                                            <div className="p-4 flex-1 space-y-2">
                                                <div className="flex items-start justify-between gap-3">
                                                    <div className="min-w-0">
                                                        <h3 className="font-bold flex items-center gap-1.5 truncate">
                                                            {m.name}
                                                            {m.verified && <ShieldCheck size={16} className="text-primary shrink-0" aria-label="Verified" />}
                                                        </h3>
                                                        <p className="text-xs text-slate-500 flex items-center gap-1 truncate"><MapPin size={12} /> {m.location}</p>
                                                    </div>
                                                    <span className="shrink-0 text-sm font-extrabold text-primary bg-primary/10 px-2.5 py-1 rounded-lg">{m.score}% match</span>
                                                </div>
                                                <p className="text-sm text-on-surface bg-surface-container-low rounded-lg px-3 py-2 flex gap-2">
                                                    <Sparkles size={14} className="text-primary shrink-0 mt-0.5" /> {m.reason}
                                                </p>
                                                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                                                    <span className="font-bold text-primary text-sm">{formatRM(m.rent)}<span className="font-normal text-slate-500"> /month</span></span>
                                                    <span className="flex items-center gap-1"><Bed size={13} /> {m.bedrooms}</span>
                                                    <span className="flex items-center gap-1"><Bath size={13} /> {m.bathrooms}</span>
                                                    <span>Stability {m.stabilityScore}</span>
                                                    <span className="ml-auto flex items-center gap-1 text-primary font-semibold">View <ArrowRight size={13} /></span>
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
