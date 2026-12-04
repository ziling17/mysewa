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
import { useNavigate } from 'react-router-dom';
import Header from '../components/Header';
import Footer from '../components/Footer';
import DashboardView from '../components/LandlordDashboardView';
import PropertiesView from '../components/LandlordPropertiesView';
import LeasesView from '../components/LandlordLeasesView';
import PaymentsView from '../components/LandlordPaymentsView';
import InquiryDetailModal from '../components/InquiryDetailModal';
import AccountSettingsModal from '../components/AccountSettingsModal';

import { Plus } from 'lucide-react';

import {
    LandlordProfile,
    Property,
    Lease,
    Payment,
    Inquiry,
    ChatMessage,
    InquiryStatus,
    LeaseStatus,
    PaymentStatus
} from '../types';

import {
    INITIAL_PROFILE,
    INITIAL_LEASES,
    INITIAL_PAYMENTS,
    INITIAL_INQUIRIES
} from '../landlordData';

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
    const [currentTab, setCurrentTab] = useState<string>('dashboard');

    // Core Data States
    const [profile, setProfile] = useState<LandlordProfile>(() => {
        try {
            const s = localStorage.getItem('mysewa_landlord_profile');
            return s ? JSON.parse(s) : INITIAL_PROFILE;
        } catch { return INITIAL_PROFILE; }
    });

    // Properties are stored in the Supabase database (scoped to this landlord by RLS)
    const [properties, setProperties] = useState<Property[]>([]);
    const [landlordId, setLandlordId] = useState<string | null>(null);
    const [openAddModal, setOpenAddModal] = useState(false);

    useEffect(() => {
        (async () => {
            const uid = await getCurrentUserId();
            if (!uid) return;
            setLandlordId(uid);
            const rows = await getPropertiesByLandlord(uid);
            setProperties(rows.map(toLandlordProperty));
        })();
    }, []);

    const [leases, setLeases] = useState<Lease[]>(() => {
        try {
            const s = localStorage.getItem('mysewa_landlord_leases');
            return s ? JSON.parse(s) : INITIAL_LEASES;
        } catch { return INITIAL_LEASES; }
    });

    const [payments, setPayments] = useState<Payment[]>(() => {
        try {
            const s = localStorage.getItem('mysewa_landlord_payments');
            return s ? JSON.parse(s) : INITIAL_PAYMENTS;
        } catch { return INITIAL_PAYMENTS; }
    });

    const [inquiries, setInquiries] = useState<Inquiry[]>(() => {
        try {
            const s = localStorage.getItem('mysewa_landlord_inquiries');
            return s ? JSON.parse(s) : INITIAL_INQUIRIES;
        } catch { return INITIAL_INQUIRIES; }
    });

    // Modal States
    const [selectedInquiry, setSelectedInquiry] = useState<Inquiry | null>(null);
    const [isInquiryModalOpen, setIsInquiryModalOpen] = useState(false);
    const [isAccountSettingsOpen, setIsAccountSettingsOpen] = useState(false);

    // Persist to localStorage
    const saveToStorage = (key: string, data: any) => {
        try { localStorage.setItem(key, JSON.stringify(data)); }
        catch (e) { console.error(`Failed to save ${key}:`, e); }
    };

    useEffect(() => { saveToStorage('mysewa_landlord_profile', profile); }, [profile]);
    useEffect(() => { saveToStorage('mysewa_landlord_leases', leases); }, [leases]);
    useEffect(() => { saveToStorage('mysewa_landlord_payments', payments); }, [payments]);
    useEffect(() => { saveToStorage('mysewa_landlord_inquiries', inquiries); }, [inquiries]);

    // ── Profile ────────────────────────────────────────────────────────

    const handleSaveProfile = (updated: LandlordProfile) => {
        setProfile(updated);
    };

    // ── Properties ─────────────────────────────────────────────────────

    const handleAddProperty = async (newProp: Property) => {
        if (!landlordId) { alert('Please log in again.'); return; }
        const id = await createProperty(landlordId, toPropertyInput(newProp), newProp.image ? [newProp.image] : []);
        if (!id) { alert('Could not save the property. Please check the details and try again.'); return; }
        await setPropertyAmenities(id, newProp.amenities ?? []);
        setProperties(prev => [{ ...newProp, id }, ...prev]);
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
    };

    const handleDeleteProperty = async (id: string) => {
        if (!window.confirm('Delete this property? Its bookings, leases and payment records will also be removed.')) return;
        const ok = await deleteProperty(id);
        if (!ok) { alert('Could not delete the property.'); return; }
        setProperties(prev => prev.filter(p => p.id !== id));
    };

    // ── Leases ─────────────────────────────────────────────────────────

    const handleAddLease = (newLease: Lease) => {
        setLeases(prev => [newLease, ...prev]);
        const target = properties.find(p => p.id === newLease.propertyId);
        if (target && newLease.status === 'Active') {
            handleUpdateProperty({
                ...target,
                occupiedUnits: Math.min(target.units, target.occupiedUnits + 1)
            });
        }
    };

    const handleUpdateLeaseStatus = (id: string, nextStatus: LeaseStatus) => {
        const target = leases.find(l => l.id === id);
        setLeases(prev => prev.map(l => l.id === id ? { ...l, status: nextStatus } : l));

        if (target) {
            const prop = properties.find(p => p.id === target.propertyId);
            if (prop) {
                if (nextStatus === 'Active' && target.status !== 'Active') {
                    handleUpdateProperty({
                        ...prop,
                        occupiedUnits: Math.min(prop.units, prop.occupiedUnits + 1)
                    });
                } else if (
                    (nextStatus === 'Expired' || nextStatus === 'Terminated') &&
                    target.status === 'Active'
                ) {
                    handleUpdateProperty({
                        ...prop,
                        occupiedUnits: Math.max(0, prop.occupiedUnits - 1)
                    });
                }
            }
        }
    };

    const handleDeleteLease = (id: string) => {
        if (window.confirm('Delete this lease agreement?')) {
            setLeases(prev => prev.filter(l => l.id !== id));
        }
    };

    // ── Payments ───────────────────────────────────────────────────────

    const handleAddPayment = (newPay: Payment) => {
        setPayments(prev => [newPay, ...prev]);
    };

    const handleUpdatePaymentStatus = (id: string, newStatus: PaymentStatus) => {
        setPayments(prev => prev.map(p => p.id === id ? { ...p, status: newStatus } : p));
    };

    const handleDeletePayment = (id: string) => {
        if (window.confirm('Delete this payment record?')) {
            setPayments(prev => prev.filter(p => p.id !== id));
        }
    };

    // ── Inquiries ──────────────────────────────────────────────────────

    const handleOpenInquiry = (inquiry: Inquiry) => {
        setSelectedInquiry(inquiry);
        setIsInquiryModalOpen(true);
        if (inquiry.status === 'unread') {
            setInquiries(prev =>
                prev.map(i => i.id === inquiry.id ? { ...i, status: 'read' as InquiryStatus } : i)
            );
        }
    };

    const handleSendReply = (inquiryId: string, replyText: string) => {
        const newMsg: ChatMessage = {
            id: `msg-${Date.now()}`,
            sender: 'landlord',
            text: replyText,
            timestamp: 'Just now'
        };
        setInquiries(prev => prev.map(inq => {
            if (inq.id !== inquiryId) return inq;
            const updated = {
                ...inq,
                status: 'replied' as InquiryStatus,
                content: replyText,
                messages: [...inq.messages, newMsg]
            };
            setSelectedInquiry(updated);
            return updated;
        }));
    };

    const unreadCount = inquiries.filter(i => i.status === 'unread').length;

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


                {currentTab === 'dashboard' && (
                    <>
                        <div className="flex items-center justify-between mb-8 -mt-4">
                            <button
                                onClick={() => navigate('/home')}
                                className="flex items-center gap-2 text-sm font-semibold text-slate-500 hover:text-brand-primary transition-colors cursor-pointer"
                            >
                                <span>←</span>
                                <span>Back to Home</span>
                            </button>
                            <button
                                onClick={() => {
                                    clearSession();
                                    navigate('/login');
                                }}
                                className="text-sm font-semibold text-red-500 hover:text-red-600 hover:bg-red-50 px-4 py-2 rounded-lg transition-all cursor-pointer"
                            >
                                Log Out
                            </button>
                        </div>
                        <DashboardView
                            profile={profile}
                            properties={properties}
                            leases={leases}
                            payments={payments}
                            inquiries={inquiries}
                            onEditBioClick={() => setIsAccountSettingsOpen(true)}
                            onAddPropertyClick={() => { setOpenAddModal(true); setCurrentTab('properties'); }}
                            onAccountSettingsClick={() => setIsAccountSettingsOpen(true)}
                            onOpenInquiry={handleOpenInquiry}
                        />
                    </>
                )}

                {currentTab === 'properties' && (
                    <PropertiesView
                        isAddModalOpenInitially={openAddModal}
                        clearAddModalFlag={() => setOpenAddModal(false)}
                        properties={properties}
                        onAddProperty={handleAddProperty}
                        onUpdateProperty={handleUpdateProperty}
                        onDeleteProperty={handleDeleteProperty}
                    />
                )}

            </main>

            <Footer onNavigate={() => navigate('/home')} />

            {/* Mobile FAB */}
            <button
                onClick={() => { setOpenAddModal(true); setCurrentTab('properties'); }}
                className="md:hidden fixed bottom-6 right-6 w-14 h-14 bg-blue-600 hover:bg-blue-700 text-white rounded-full shadow-lg flex items-center justify-center z-40 active:scale-95"
                aria-label="Add Property"
            >
                <Plus size={24} />
            </button>

            <InquiryDetailModal
                inquiry={selectedInquiry}
                isOpen={isInquiryModalOpen}
                onClose={() => { setIsInquiryModalOpen(false); setSelectedInquiry(null); }}
                onSendReply={handleSendReply}
            />

            <AccountSettingsModal
                profile={profile}
                isOpen={isAccountSettingsOpen}
                onClose={() => setIsAccountSettingsOpen(false)}
                onSaveProfile={handleSaveProfile}
            />
        </div>
    );
}