import { useNavigate } from "react-router-dom";
import { clearSession } from '../utils/sessionUtils';
import Header from "../components/Header";
import Footer from "../components/Footer";
import Gallery from "../components/Gallery";
import AmenitiesModal from "../components/AmenitiesModal";
import AmenityIcon from "../components/AmenityIcon";
import ReviewsList from "../components/ReviewsList";
import BookingCard from "../components/BookingCard";
import LucideIcon from "../components/LucideIcon";
import { getProperties } from "../lib/properties";
import { mapDBPropertyToDetailProperty } from "../lib/mappers";
import ContactLandlord from "../components/ContactLandlord";
import BookHome from "../components/BookHome";
import HomeLocation from "../components/HomeLocation";
import { getCurrentUserId } from "../lib/auth";
import React, { useState, useMemo, useEffect } from "react";
import { useParams } from 'react-router-dom';
import { DetailProperty, MatchingInputs, CategoryRatings, DetailReview } from "../types";

export default function PropertyDetailPage() {
    const navigate = useNavigate();
    const { id } = useParams();
    const [activePropertyId, setActivePropertyId] = useState<string>(id || "");
    useEffect(() => {
        if (id) {
            localStorage.setItem('last_property_id', id);
        }
    }, [id]);
    const [properties, setProperties] = useState<DetailProperty[]>([]);
    const [loading, setLoading] = useState(true);
    const [ownerIds, setOwnerIds] = useState<Record<string, string | null>>({});
    const [rowInfo, setRowInfo] = useState<Record<string, { utility: number; status: string; lat: number | null; lng: number | null; address: string; baths: number; fee: number }>>({});
    const [myUserId, setMyUserId] = useState<string | null>(null);

    // Load listings from the Supabase database
    useEffect(() => {
        getCurrentUserId().then(setMyUserId);
        getProperties().then((rows) => {
            setOwnerIds(Object.fromEntries(rows.map((r) => [r.id, r.landlord_id])));
            setRowInfo(Object.fromEntries(rows.map((r) => [r.id, { utility: Number(r.utility_deposit), status: r.status, lat: r.latitude ?? null, lng: r.longitude ?? null, address: [r.address, r.postcode, r.city, r.state].filter(Boolean).join(', '), baths: r.bathrooms ?? 0, fee: Number((r as any).booking_fee ?? 0) }])));
            setProperties(rows.map(mapDBPropertyToDetailProperty));
            setLoading(false);
        });
    }, []);
    useEffect(() => {
        if (id) setActivePropertyId(id);
    }, [id]);
    const [savedIds, setSavedIds] = useState<Set<string>>(new Set());
    const [matchingInputs, setMatchingInputs] = useState<MatchingInputs>({
        klccCommuteMins: 12,
        prefersLeed: true,
        monthlyIncome: 44643,
        techIndustry: true,
    });
    const [showAmenitiesModal, setShowAmenitiesModal] = useState(false);
    const [showMapModal, setShowMapModal] = useState(false);
    const [showSuccessToast, setShowSuccessToast] = useState<string | null>(null);

    const activeProperty = useMemo(() => {
        return properties.find((p) => p.id === activePropertyId) || properties[0];
    }, [properties, activePropertyId]);

    if (!activeProperty) {
        return (
            <div className="min-h-screen flex items-center justify-center text-sm text-slate-500">
                {loading ? 'Loading property...' : 'Property not found.'}
            </div>
        );
    }

    const isSaved = savedIds.has(activeProperty.id);

    const handleToggleSave = () => {
        const updated = new Set(savedIds);
        if (updated.has(activeProperty.id)) {
            updated.delete(activeProperty.id);
            triggerToast("Removed from saved collection.");
        } else {
            updated.add(activeProperty.id);
            triggerToast("Added to your saved collection!");
        }
        setSavedIds(updated);
    };

    const triggerToast = (message: string) => {
        setShowSuccessToast(message);
        setTimeout(() => setShowSuccessToast(null), 3000);
    };

    const updateMatchingInputs = (updated: Partial<MatchingInputs>) => {
        setMatchingInputs((prev) => ({ ...prev, ...updated }));
    };

    const handleBookNow = () => {
        sessionStorage.setItem('redirect_after_login', `/property/${activeProperty.id}`);
        navigate('/login');
    };

    const handleAddReview = (newReview: DetailReview, updatedRatings: CategoryRatings) => {
        setProperties((prevProps) => {
            return prevProps.map((p) => {
                if (p.id === activePropertyId) {
                    const updatedReviews = [newReview, ...p.reviews];
                    return {
                        ...p,
                        reviews: updatedReviews,
                        categoryRatings: updatedRatings,
                    };
                }
                return p;
            });
        });
        triggerToast("Your verified tenant review was submitted safely!");
    };

    const formatCurrency = (amt: number) => {
        return new Intl.NumberFormat("en-MY", {
            style: "currency",
            currency: "MYR",
            maximumFractionDigits: 0,
        }).format(amt);
    };

    const session = localStorage.getItem('mysewa_session');
    const userProfile = session ? JSON.parse(session) : null;

    return (
        <div className="min-h-screen bg-gray-50/20 flex flex-col justify-between">
            {showSuccessToast && (
                <div className="fixed bottom-6 right-6 bg-slate-900 text-white rounded-xl shadow-xl px-5 py-3 border border-slate-800 z-[120] text-xs font-bold tracking-wide flex items-center gap-2">
                    <LucideIcon name="ShieldCheck" className="text-blue-400" size={16} />
                    <span>{showSuccessToast}</span>
                </div>
            )}

            <Header
                mode="auth"
                onNavigate={() => navigate('/home')}
                activeSection=""
                userProfile={userProfile}
                onOpenAuth={() => navigate('/login')}
                onLogout={() => {
                    clearSession();
                    navigate('/');
                }}
            />

            <main className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-8 flex-1">
                <button
                    onClick={() => navigate('/properties')}
                    className="flex items-center gap-2 text-sm font-semibold text-gray-500 hover:text-brand-primary transition-colors mb-6 cursor-pointer"
                >
                    <LucideIcon name="ArrowLeft" size={16} />
                    <span>Back to Properties</span>
                </button>
                <div className="flex flex-col md:flex-row justify-between items-start gap-4 mb-6">
                    <div className="space-y-1.5 flex-1">
                        <h1 className="text-3xl font-extrabold tracking-tight text-slate-900">
                            {activeProperty.name}
                        </h1>
                        <div className="flex flex-wrap items-center text-sm text-gray-500 gap-4">
                            <div className="flex items-center gap-1">
                                <LucideIcon name="MapPin" size={16} className="text-slate-500" />
                                <span className="font-medium text-gray-600">{activeProperty.location}</span>
                            </div>
                            <button
                                id="btn-trigger-map"
                                onClick={() => navigate(`/map?home=${activeProperty.id}`)}
                                className="flex items-center gap-1 text-blue-600 font-bold hover:underline"
                            >
                                <LucideIcon name="Map" size={14} />
                                <span>View Map</span>
                            </button>
                        </div>
                    </div>
                    <button
                        onClick={handleToggleSave}
                        className={`flex items-center gap-2 px-5 py-2.5 rounded-xl border text-sm font-bold shadow-xs transition-all ${isSaved ? "border-rose-200 text-rose-600 bg-rose-50/30" : "border-gray-200 text-gray-700 bg-white"
                            }`}
                    >
                        <LucideIcon name="Heart" size={16} className={isSaved ? "fill-rose-600 text-rose-600" : ""} />
                        <span>{isSaved ? "Saved" : "Save"}</span>
                    </button>
                </div>

                <Gallery images={activeProperty.images} name={activeProperty.name} />

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                    <div className="lg:col-span-8 space-y-10">
                        <section className="flex items-center gap-4">
                            {activeProperty.host.avatar && !activeProperty.host.avatar.includes('placeholder') ? (
                                <img alt={activeProperty.host.name} className="w-16 h-16 rounded-full object-cover border-2 border-blue-100 shadow-sm" src={activeProperty.host.avatar}
                                    onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; (e.currentTarget.nextElementSibling as HTMLElement | null)?.classList.replace('hidden', 'flex'); }} />
                            ) : null}
                            <span className={`w-16 h-16 rounded-full bg-blue-600 text-white text-2xl font-bold items-center justify-center shrink-0 ${activeProperty.host.avatar && !activeProperty.host.avatar.includes('placeholder') ? 'hidden' : 'flex'}`}>
                                {(activeProperty.host.name || '?').trim().charAt(0).toUpperCase()}
                            </span>
                            <div className="flex-1 min-w-0">
                                <h2 className="text-xl font-bold text-slate-900 truncate">Hosted by {activeProperty.host.name}</h2>
                                {activeProperty.host.description && <p className="text-sm text-gray-500 leading-relaxed line-clamp-2">{activeProperty.host.description}</p>}
                            </div>
                            <div className="text-right shrink-0">
                                <p className="text-2xl font-extrabold text-blue-600">{formatCurrency(activeProperty.monthlyRent)}</p>
                                <p className="text-sm text-slate-500">per month</p>
                            </div>
                        </section>

                        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 py-6 border-y border-gray-100">
                            <div className="flex flex-col pl-1">
                                <span className="text-xs font-semibold text-slate-500">Bedrooms</span>
                                <span className="text-xl font-extrabold text-gray-900">{activeProperty.bedrooms}</span>
                            </div>
                            <div className="flex flex-col pl-1">
                                <span className="text-xs font-semibold text-slate-500">Bathrooms</span>
                                <span className="text-xl font-extrabold text-gray-900">{activeProperty.bathrooms ?? rowInfo[activeProperty.id]?.baths ?? '-'}</span>
                            </div>
                            <div className="flex flex-col pl-1">
                                <span className="text-xs font-semibold text-slate-500">Unit Size</span>
                                <span className="text-xl font-extrabold text-gray-900">{activeProperty.size || '-'}</span>
                            </div>
                            <div className="flex flex-col pl-1">
                                <span className="text-xs font-semibold text-slate-500">Deposits</span>
                                <span className="text-xl font-extrabold text-gray-900">{formatCurrency(activeProperty.deposit + (rowInfo[activeProperty.id]?.utility ?? 0))}</span>
                                <span className="text-xs text-slate-500">{formatCurrency(activeProperty.deposit)} security + {formatCurrency(rowInfo[activeProperty.id]?.utility ?? 0)} utility</span>
                            </div>
                        </div>


                        <section className="space-y-4">
                            <h2 className="text-xl font-bold text-slate-900">About this space</h2>
                            {activeProperty.about.map((pText, index) => (
                                <p key={index} className="text-sm text-gray-600 leading-relaxed">{pText}</p>
                            ))}
                        </section>

                        <section>
                            <h2 className="text-xl font-bold text-slate-900 mb-5">What this place offers</h2>
                            {(() => {
                                const fee = rowInfo[activeProperty.id]?.fee ?? 0;
                                if (fee <= 0) return null; // no fee: nothing to warn about
                                return (
                                    <div className={`mb-5 rounded-xl border px-4 py-3 flex gap-3 items-start ${fee > 0 ? 'bg-amber-50 border-amber-200' : 'bg-green-50 border-green-200'}`}>
                                        <LucideIcon name={fee > 0 ? 'Receipt' : 'ShieldCheck'} size={18} className={fee > 0 ? 'text-amber-700 shrink-0 mt-0.5' : 'text-green-700 shrink-0 mt-0.5'} />
                                        <div className="text-sm">
                                            <p className={`font-semibold ${fee > 0 ? 'text-amber-800' : 'text-green-800'}`}>{fee > 0 ? `Booking fee ${formatCurrency(fee)}` : 'No booking fee'}</p>
                                            <p className="text-slate-600">{fee > 0 ? 'Paid when you book and held by MySewa. Returned to you on move-in day; goes to the landlord if you cancel.' : 'You can cancel for free before your move-in date.'}</p>
                                        </div>
                                    </div>
                                );
                            })()}
                            {(() => {
                                const all = activeProperty.amenities.flatMap((c) => c.items);
                                if (all.length === 0) return <p className="text-sm text-slate-500">The landlord has not listed any amenities yet.</p>;
                                return (
                                    <>
                                        <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-3.5">
                                            {all.slice(0, 10).map((item) => (
                                                <li key={item.name} className="flex items-center gap-3 text-sm text-slate-700">
                                                    <AmenityIcon name={item.name} /> {item.name}
                                                </li>
                                            ))}
                                        </ul>
                                        {all.length > 10 && (
                                            <button onClick={() => setShowAmenitiesModal(true)} className="mt-6 h-10 px-5 bg-white border border-slate-200 hover:border-slate-300 rounded-xl text-sm font-semibold text-slate-800 cursor-pointer">
                                                Show all {all.length} amenities
                                            </button>
                                        )}
                                    </>
                                );
                            })()}
                        </section>

                        <HomeLocation
                            lat={rowInfo[activeProperty.id]?.lat ?? null}
                            lng={rowInfo[activeProperty.id]?.lng ?? null}
                            address={rowInfo[activeProperty.id]?.address || activeProperty.location}
                        />

                        <ReviewsList reviews={activeProperty.reviews} categoryRatings={activeProperty.categoryRatings} onAddReview={handleAddReview} />
                    </div>

                    <div className="lg:col-span-4 lg:sticky lg:top-24 space-y-8">
                        {(() => {
                            const isOwner = !!myUserId && ownerIds[activeProperty.id] === myUserId;
                            if (isOwner) {
                                const link = 'w-full h-10 rounded-xl border border-slate-200 text-sm font-semibold hover:bg-slate-50 cursor-pointer flex items-center justify-center gap-2';
                                return (
                                    <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4">
                                        <div>
                                            <p className="font-bold text-slate-900">This is your home</p>
                                            <p className="text-sm text-slate-500 mt-1">Tenants can book it and message you from this page. You cannot book or message your own home.</p>
                                        </div>
                                        <button onClick={() => navigate(`/edit-property/${activeProperty.id}`)} className="w-full h-10 rounded-xl bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 cursor-pointer flex items-center justify-center gap-2">
                                            <LucideIcon name="Pencil" size={15} /> Edit home
                                        </button>
                                        <button onClick={() => navigate('/landlord-dashboard#bookings')} className={link}><LucideIcon name="CalendarCheck" size={15} /> Bookings</button>
                                        <button onClick={() => navigate('/messages')} className={link}><LucideIcon name="MessageSquare" size={15} /> Messages</button>
                                    </div>
                                );
                            }
                            return (
                                <>
                                    <BookHome
                                        propertyId={activeProperty.id}
                                        rent={activeProperty.monthlyRent}
                                        deposit={activeProperty.deposit}
                                        utilityDeposit={rowInfo[activeProperty.id]?.utility ?? 0}
                                        isLoggedIn={!!myUserId}
                                        isOwner={false}
                                        hasLandlord={!!ownerIds[activeProperty.id]}
                                        underMaintenance={rowInfo[activeProperty.id]?.status === 'Maintenance'}
                                        bookingFee={rowInfo[activeProperty.id]?.fee ?? 0}
                                    />
                                    <BookingCard
                                        property={activeProperty}
                                        matchingInputs={matchingInputs}
                                        onBookNow={!userProfile ? handleBookNow : () => document.getElementById('book-home')?.scrollIntoView({ behavior: 'smooth', block: 'center' })}
                                    />
                                    <ContactLandlord
                                        propertyId={activeProperty.id}
                                        propertyName={activeProperty.name}
                                        hostName={activeProperty.host.name === 'Unknown' ? 'the landlord' : activeProperty.host.name}
                                        isLoggedIn={!!myUserId}
                                        isOwner={false}
                                        hasLandlord={!!ownerIds[activeProperty.id]}
                                    />
                                </>
                            );
                        })()}
                    </div>
                </div>
            </main>

            <AmenitiesModal categories={activeProperty.amenities} totalCount={activeProperty.allAmenitiesCount} isOpen={showAmenitiesModal} onClose={() => setShowAmenitiesModal(false)} />

            <Footer onNavigate={() => { }} />
        </div>
    );
}