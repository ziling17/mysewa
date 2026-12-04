/**
 * Tenant home page (/home) — shown after login.
 * Search, AI Smart Match entry, latest listings and saved homes,
 * all loaded from the Supabase database.
 */

import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, Sparkles, Heart, MapPin, Bed, Bath, ShieldCheck, ArrowRight, CheckCircle, Info } from 'lucide-react';
import Header from '../components/Header';
import Footer from '../components/Footer';
import Sdg9Hub from '../components/SDG9Hub';
import { SupportChat } from '../components/SupportChat';
import { getProperties } from '../lib/properties';
import { getCurrentUserId } from '../lib/auth';
import { getSavedListings, toggleSavedListing } from '../lib/reviews';
import { DBPropertyFull } from '../lib/database.types';
import { validateSession } from '../utils/sessionUtils';
import { UserSession } from '../types';

interface HomeListing {
    id: string;
    name: string;
    location: string;
    city: string;
    rent: number;
    bedrooms: number;
    bathrooms: number;
    score: number;
    verified: boolean;
    image: string;
}

function toHomeListing(row: DBPropertyFull): HomeListing {
    const images = (row.property_images ?? []).slice().sort((a, b) => a.sort_order - b.sort_order);
    return {
        id: row.id,
        name: row.name,
        location: row.address ?? row.neighborhood ?? row.city,
        city: row.city,
        rent: Number(row.monthly_rent),
        bedrooms: row.bedrooms,
        bathrooms: row.bathrooms,
        score: row.stability_score ?? 0,
        verified: row.is_verified,
        image: images[0]?.image_url ?? '',
    };
}

const formatRM = (amount: number) =>
    new Intl.NumberFormat('en-MY', { style: 'currency', currency: 'MYR', maximumFractionDigits: 0 }).format(amount);

export default function HomeDashboard() {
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

    const [listings, setListings] = useState<HomeListing[]>([]);
    const [savedIds, setSavedIds] = useState<string[]>([]);
    const [userId, setUserId] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);
    const [searchQuery, setSearchQuery] = useState('');
    const [toast, setToast] = useState<{ message: string; type: 'success' | 'info' } | null>(null);
    const [showSdgHub, setShowSdgHub] = useState(false);

    // This page is for signed-in users; visitors are sent to the public listings page.
    useEffect(() => {
        if (!session) navigate('/properties', { replace: true });
    }, [session, navigate]);

    useEffect(() => {
        if (!session) return;
        (async () => {
            const [rows, uid] = await Promise.all([getProperties(), getCurrentUserId()]);
            setListings(rows.map(toHomeListing));
            if (uid) {
                setUserId(uid);
                const saved = await getSavedListings(uid);
                setSavedIds(saved.map((s) => s.propertyId));
            }
            setLoading(false);
        })();
    }, [session]);

    const showToast = (message: string, type: 'success' | 'info' = 'success') => {
        setToast({ message, type });
        setTimeout(() => setToast(null), 3500);
    };

    const latest = listings.slice(0, 6);
    const savedListings = useMemo(() => listings.filter((l) => savedIds.includes(l.id)), [listings, savedIds]);
    const popularCities = useMemo(
        () => Array.from(new Set(listings.map((l) => l.city).filter(Boolean))).slice(0, 5),
        [listings]
    );

    const search = (query: string) => {
        navigate(query.trim() ? `/properties?search=${encodeURIComponent(query.trim())}` : '/properties');
    };

    const handleToggleSaved = async (e: React.MouseEvent, listing: HomeListing) => {
        e.stopPropagation();
        if (!userId) return;
        const nowSaved = await toggleSavedListing(userId, listing.id);
        setSavedIds((prev) => (nowSaved ? [...prev, listing.id] : prev.filter((id) => id !== listing.id)));
        showToast(nowSaved ? `Saved "${listing.name}".` : `Removed "${listing.name}" from saved homes.`, nowSaved ? 'success' : 'info');
    };

    const handleChatSuggestion = (name: string) => {
        const found = listings.find((l) => l.name.toLowerCase().includes(name.toLowerCase()));
        if (found) navigate(`/property/${found.id}`);
    };

    if (!session) return null;

    const renderCard = (listing: HomeListing) => {
        const isSaved = savedIds.includes(listing.id);
        return (
            <div
                key={listing.id}
                onClick={() => navigate(`/property/${listing.id}`)}
                className="bg-white rounded-2xl border border-outline-variant/40 overflow-hidden shadow-sm hover:shadow-md transition-all cursor-pointer group"
            >
                <div className="relative h-44 bg-slate-100">
                    {listing.image && (
                        <img src={listing.image} alt={listing.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
                    )}
                    <span className="absolute top-3 left-3 bg-[#ffe083] text-[#231b00] px-2.5 py-1 rounded-full text-xs font-bold shadow">
                        {listing.score} Score
                    </span>
                    <button
                        onClick={(e) => handleToggleSaved(e, listing)}
                        aria-label={isSaved ? 'Remove from saved homes' : 'Save this home'}
                        className="absolute top-3 right-3 w-9 h-9 rounded-full bg-white/90 flex items-center justify-center shadow hover:scale-110 transition-transform cursor-pointer"
                    >
                        <Heart size={18} className={isSaved ? 'text-red-500 fill-red-500' : 'text-slate-500'} />
                    </button>
                </div>
                <div className="p-4 space-y-2">
                    <div className="flex items-center gap-1.5">
                        <h3 className="font-bold text-on-surface truncate">{listing.name}</h3>
                        {listing.verified && <ShieldCheck size={16} className="text-primary shrink-0" aria-label="Verified" />}
                    </div>
                    <p className="text-xs text-on-surface-variant flex items-center gap-1 truncate">
                        <MapPin size={12} /> {listing.location}
                    </p>
                    <div className="flex items-center justify-between pt-1">
                        <span className="text-primary font-extrabold">
                            {formatRM(listing.rent)}<span className="text-xs font-medium text-slate-500"> /month</span>
                        </span>
                        <span className="text-xs text-slate-500 flex items-center gap-3">
                            <span className="flex items-center gap-1"><Bed size={13} /> {listing.bedrooms}</span>
                            <span className="flex items-center gap-1"><Bath size={13} /> {listing.bathrooms}</span>
                        </span>
                    </div>
                </div>
            </div>
        );
    };

    return (
        <div className="min-h-screen bg-surface font-sans text-on-surface flex flex-col">
            {toast && (
                <div
                    className={`fixed top-20 right-6 z-[100] max-w-sm p-4 rounded-2xl shadow-xl flex gap-3 text-xs font-semibold border ${toast.type === 'success' ? 'bg-green-50 text-green-800 border-green-200' : 'bg-blue-50 text-blue-800 border-blue-200'}`}
                >
                    {toast.type === 'success' ? <CheckCircle size={16} className="text-green-600 shrink-0" /> : <Info size={16} className="text-blue-600 shrink-0" />}
                    <span>{toast.message}</span>
                </div>
            )}

            <Header
                onNavigate={() => { }}
                activeSection=""
                userProfile={{ name: session.name, score: 0, role: session.role }}
                showRegister={false}
            />

            <main className="flex-grow w-full max-w-7xl mx-auto px-4 md:px-16 py-8 space-y-14">

                {/* Greeting + search */}
                <section className="space-y-5 pt-6">
                    <h1 className="text-3xl md:text-4xl font-extrabold tracking-tight">
                        Hi {session.name.split(' ')[0]}, find your next home
                    </h1>
                    <form
                        onSubmit={(e) => { e.preventDefault(); search(searchQuery); }}
                        className="relative w-full max-w-2xl"
                    >
                        <Search size={20} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500" />
                        <input
                            type="text"
                            value={searchQuery}
                            maxLength={100}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder="Search by area or building, e.g. Bangsar"
                            className="w-full h-14 pl-12 pr-32 bg-white border border-outline-variant rounded-2xl text-sm md:text-base focus:outline-none focus:ring-2 focus:ring-primary shadow-sm"
                        />
                        <button
                            type="submit"
                            className="absolute right-2 top-2 h-10 bg-primary text-on-primary px-6 rounded-xl font-semibold text-sm hover:brightness-110 cursor-pointer"
                        >
                            Search
                        </button>
                    </form>
                    {popularCities.length > 0 && (
                        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                            <span className="text-slate-500 uppercase tracking-widest text-[10px]">Popular areas:</span>
                            {popularCities.map((city) => (
                                <button
                                    key={city}
                                    onClick={() => search(city)}
                                    className="bg-surface-container-low hover:bg-surface-container-high border border-outline-variant/30 px-3 py-1 rounded-full text-slate-700 cursor-pointer"
                                >
                                    {city}
                                </button>
                            ))}
                        </div>
                    )}
                </section>

                {/* Smart Match entry */}
                <section className="bg-brand-primary text-white rounded-3xl p-6 md:p-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 shadow-lg">
                    <div className="space-y-2 max-w-xl">
                        <div className="inline-flex items-center gap-1.5 bg-white/15 px-3 py-1 rounded-full text-xs font-bold">
                            <Sparkles size={14} /> AI Smart Match
                        </div>
                        <h2 className="text-2xl md:text-3xl font-extrabold">Not sure where to start?</h2>
                        <p className="text-white/85 text-sm md:text-base">
                            Tell us your budget, area and what matters to you. We will suggest the homes that fit you best and explain why.
                        </p>
                    </div>
                    <button
                        onClick={() => navigate('/smartmatch')}
                        className="bg-white text-brand-primary font-extrabold h-12 px-7 rounded-xl shadow-md flex items-center gap-2 shrink-0 cursor-pointer hover:scale-[1.02] transition-transform"
                    >
                        Find my match <ArrowRight size={18} />
                    </button>
                </section>

                {/* Latest listings */}
                <section className="space-y-5">
                    <div className="flex items-end justify-between">
                        <div>
                            <h2 className="text-2xl font-bold">Latest homes</h2>
                            <p className="text-sm text-on-surface-variant">Newly listed on MySewa</p>
                        </div>
                        <div className="flex items-center gap-4">
                            <button
                                onClick={() => navigate('/map')}
                                className="text-sm font-semibold text-primary hover:underline flex items-center gap-1 cursor-pointer"
                            >
                                <MapPin size={16} /> View on map
                            </button>
                            <button
                                onClick={() => navigate('/properties')}
                                className="text-sm font-semibold text-primary hover:underline flex items-center gap-1 cursor-pointer"
                            >
                                View all <ArrowRight size={16} />
                            </button>
                        </div>
                    </div>
                    {loading ? (
                        <p className="text-sm text-slate-500">Loading homes...</p>
                    ) : latest.length === 0 ? (
                        <p className="text-sm text-slate-500">No homes listed yet.</p>
                    ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                            {latest.map(renderCard)}
                        </div>
                    )}
                </section>

                {/* Saved homes */}
                <section className="space-y-5">
                    <div>
                        <h2 className="text-2xl font-bold flex items-center gap-2">
                            <Heart size={22} className="text-red-500 fill-red-500" /> My saved homes ({savedListings.length})
                        </h2>
                        <p className="text-sm text-on-surface-variant">Tap the heart on any home to save it here.</p>
                    </div>
                    {!loading && savedListings.length === 0 ? (
                        <div className="bg-white border border-dashed border-outline-variant rounded-2xl p-8 text-center text-sm text-slate-500">
                            You have not saved any homes yet.
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                            {savedListings.map(renderCard)}
                        </div>
                    )}
                </section>
            </main>

            <Footer onSdgClick={() => setShowSdgHub(true)} onLinkClick={() => { }} />
            {showSdgHub && <Sdg9Hub onClose={() => setShowSdgHub(false)} />}

            {/* SewaBot support chat */}
            <SupportChat onSuggestPropertyByName={handleChatSuggestion} />
        </div>
    );
}
