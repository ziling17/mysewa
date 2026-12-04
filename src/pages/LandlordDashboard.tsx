// src/pages/LandlordDashboard.tsx

import { useState, useEffect } from 'react';
import { clearSession } from '../utils/sessionUtils';
import { getCurrentUserId } from '../lib/auth';
import {
    getPropertiesByLandlord,
    createProperty,
    updateProperty,
    deleteProperty,
    setPropertyMainImage,
    setPropertyAmenities,
    PropertyInput,
} from '../lib/properties';
import { DBPropertyFull } from '../lib/database.types';
import { useNavigate, useLocation } from 'react-router-dom';
import Header from '../components/Header';
import Footer from '../components/Footer';
import LandlordOverview from '../components/LandlordOverview';
import LandlordBookings from '../components/LandlordBookings';
import PropertiesView from '../components/LandlordPropertiesView';

import { Plus } from 'lucide-react';

import { ManagedProperty as Property } from '../types';


// Database row -> the property shape used by the landlord dashboard
function toLandlordProperty(row: DBPropertyFull): Property {
    const images = (row.property_images ?? []).slice().sort((a, b) => a.sort_order - b.sort_order);
    return {
        id: row.id,
        name: row.name,
        address: row.address ?? '',
        type: row.property_type ?? 'Apartment',
        units: row.total_units ?? 1,
        occupiedUnits: row.occupied_units ?? 0,
        monthlyRent: Number(row.monthly_rent),
        status: row.status,
        image: images[0]?.image_url ?? '',
        description: row.description ?? '',
        amenities: (row.property_amenities ?? []).map((pa) => pa.amenities?.name).filter((n): n is string => !!n),
        yearBuilt: row.year_built ?? 0,
        petFriendly: row.pet_friendly ?? false,
        transitFriendly: row.transit_friendly ?? false,
    } as unknown as Property;
}

// Dashboard property -> database columns
function toPropertyInput(p: Property): PropertyInput {
    const parts = (p.address || '').split(',').map((x) => x.trim()).filter(Boolean);
    return {
        name: p.name.trim(),
        address: p.address.trim(),
        city: parts[parts.length - 1] || 'Malaysia',
        property_type: p.type as PropertyInput['property_type'],
        total_units: Math.max(1, Number(p.units) || 1),
        occupied_units: Math.max(0, Number(p.occupiedUnits) || 0),
        monthly_rent: Math.max(0, Number(p.monthlyRent) || 0),
        status: p.status as PropertyInput['status'],
        description: p.description,
        year_built: p.yearBuilt ? Number(p.yearBuilt) : null,
        pet_friendly: !!(p as any).petFriendly,
        transit_friendly: !!(p as any).transitFriendly,
    };
}

export default function LandlordDashboard() {
    const navigate = useNavigate();

    const userProfile = (() => {
        try {
            const saved = localStorage.getItem('mysewa_session');
            return saved ? JSON.parse(saved) : null;
        } catch { return null; }
    })();

    // Navigation State
    const location = useLocation();
    // Opened from a home's page with #bookings: scroll to the Bookings section once it is drawn
    useEffect(() => {
        if (location.hash !== '#bookings') return;
        const t = setTimeout(() => document.getElementById('bookings')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 600);
        return () => clearTimeout(t);
    }, [location.hash]);
    const navState = location.state as { openAddProperty?: boolean; tab?: string; published?: string; updated?: string } | null;
    const arrivedToAdd = !!navState?.openAddProperty;
    const [currentTab, setCurrentTab] = useState<string>(
        arrivedToAdd || navState?.tab === 'properties' ? 'properties' : 'dashboard'
    );

    // Properties are stored in the Supabase database (scoped to this landlord by RLS)
    const [properties, setProperties] = useState<Property[]>([]);
    const [landlordId, setLandlordId] = useState<string | null>(null);
    // Arriving from "Become a landlord": open the Add property form straight away
    const [openAddModal, setOpenAddModal] = useState<boolean>(arrivedToAdd);
    // Bumped after any change to a listing so the overview stats reload
    const [statsVersion, setStatsVersion] = useState(0);

    useEffect(() => {
        (async () => {
            const uid = await getCurrentUserId();
            if (!uid) return;
            setLandlordId(uid);
            const rows = await getPropertiesByLandlord(uid);
            setProperties(rows.map(toLandlordProperty));
        })();
    }, []);

    // ── Properties ─────────────────────────────────────────────────────

    const handleAddProperty = async (newProp: Property) => {
        if (!landlordId) { alert('Please log in again.'); return; }
        const id = await createProperty(landlordId, toPropertyInput(newProp), newProp.image ? [newProp.image] : []);
        if (!id) { alert('Could not save the property. Please check the details and try again.'); return; }
        await setPropertyAmenities(id, newProp.amenities ?? []);
        setProperties(prev => [{ ...newProp, id }, ...prev]);
        setStatsVersion(v => v + 1);
    };

    const handleUpdateProperty = async (updated: Property) => {
        const before = properties.find(p => p.id === updated.id);
        const ok = await updateProperty(updated.id, toPropertyInput(updated));
        if (!ok) { alert('Could not update the property.'); return; }
        if (updated.image && updated.image !== before?.image) await setPropertyMainImage(updated.id, updated.image);
        if (JSON.stringify(updated.amenities) !== JSON.stringify(before?.amenities)) {
            await setPropertyAmenities(updated.id, updated.amenities ?? []);
        }
        setProperties(prev => prev.map(p => p.id === updated.id ? updated : p));
        setStatsVersion(v => v + 1);
    };

    const handleDeleteProperty = async (id: string) => {
        if (!window.confirm('Delete this property? Its bookings and messages will also be removed.')) return;
        const ok = await deleteProperty(id);
        if (!ok) { alert('Could not delete the property.'); return; }
        setProperties(prev => prev.filter(p => p.id !== id));
        setStatsVersion(v => v + 1);
    };

    return (
        <div className="min-h-screen flex flex-col justify-between bg-slate-50/50">
            <Header
                onNavigate={() => navigate('/home')}
                activeSection={currentTab}
                setCurrentTab={setCurrentTab}
                userProfile={userProfile
                    ? { name: userProfile.name, score: 0, role: userProfile.role }
                    : null}
            />

            <main className="flex-grow pt-10 pb-16 px-6 md:px-16 max-w-7xl mx-auto w-full">


                <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
                    <h1 className="text-3xl font-extrabold tracking-tight">Manage Properties</h1>
                    <button
                        onClick={() => navigate('/add-property')}
                        className="flex items-center gap-1.5 h-10 px-4 rounded-xl bg-brand-primary text-white text-sm font-semibold hover:brightness-110 cursor-pointer"
                    >
                        <Plus size={16} /> Add property
                    </button>
                </div>

                {navState?.updated && (
                    <div className="mb-6 p-4 rounded-xl text-sm bg-green-50 text-green-800 border border-green-200">
                        <b>"{navState.updated}"</b> is updated.
                    </div>
                )}
                {navState?.published && (
                    <div className="mb-6 p-4 rounded-xl text-sm bg-green-50 text-green-800 border border-green-200">
                        <b>"{navState.published}"</b> is now listed. It starts as Not verified until MySewa checks it.
                    </div>
                )}

                <LandlordOverview
                    refreshKey={statsVersion}
                    onAddProperty={() => navigate('/add-property')}
                    onManageProperties={() => document.getElementById('my-listings')?.scrollIntoView({ behavior: 'smooth' })}
                />

                <div id="my-listings" className="mt-8 scroll-mt-24">
                    <PropertiesView
                        isAddModalOpenInitially={openAddModal}
                        clearAddModalFlag={() => setOpenAddModal(false)}
                        onAddClick={() => navigate('/add-property')}
                        onEditClick={(id) => navigate(`/edit-property/${id}`)}
                        properties={properties}
                        onAddProperty={handleAddProperty}
                        onUpdateProperty={handleUpdateProperty}
                        onDeleteProperty={handleDeleteProperty}
                    />
                </div>

                <LandlordBookings refreshKey={statsVersion} />

            </main>

            <Footer onNavigate={() => navigate('/home')} />

            {/* Mobile FAB */}
            <button
                onClick={() => navigate('/add-property')}
                className="md:hidden fixed bottom-6 right-6 w-14 h-14 bg-blue-600 hover:bg-blue-700 text-white rounded-full shadow-lg flex items-center justify-center z-40 active:scale-95"
                aria-label="Add Property"
            >
                <Plus size={24} />
            </button>


        </div>
    );
}