/**
 * My Account (/tenant-dashboard) — signed-in tenants.
 * Shows and edits the user's real profile in the Supabase `users` table,
 * lets them change their password, and links to their saved homes and rentals.
 */

import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Building2, ArrowRight, Trash2, TriangleAlert, User, KeyRound, Heart, CalendarCheck, Sparkles, LogOut, CheckCircle, AlertCircle, Loader2, Pencil, Eye, EyeOff, Check, X, ShieldCheck } from 'lucide-react';
import Header from '../components/Header';
import Footer from '../components/Footer';
import Sdg9Hub from '../components/SDG9Hub';
import SignOutDialog from '../components/SignOutDialog';
import { supabase } from '../lib/supabase';
import { getCurrentUserId, getUserProfile, updateUserProfile, updatePassword, becomeLandlord, stopBeingLandlord, deleteMyAccount } from '../lib/auth';
import { getSavedListings } from '../lib/reviews';
import { getMyRentals } from '../lib/rentals';
import { DBUser } from '../lib/database.types';
import { clearSession, saveSession, validateSession } from '../utils/sessionUtils';
import { UserSession } from '../types';

type Notice = { type: 'success' | 'error'; text: string } | null;

const PHONE_RE = /^[0-9+\- ]{7,20}$/;
const PASSWORD_OK = (pw: string) => pw.length >= 8 && /[A-Za-z]/.test(pw) && /[0-9]/.test(pw);

/** Password input with a show / hide button. */
function PasswordField({ id, label, value, onChange, autoComplete }: {
    id: string; label: string; value: string; onChange: (v: string) => void; autoComplete: string;
}) {
    const [show, setShow] = useState(false);
    return (
        <div className="space-y-1.5">
            <label htmlFor={id} className="text-sm font-semibold">{label}</label>
            <div className="relative">
                <input
                    id={id}
                    type={show ? 'text' : 'password'}
                    autoComplete={autoComplete}
                    value={value}
                    maxLength={72}
                    onChange={(e) => onChange(e.target.value)}
                    className="w-full h-11 pl-4 pr-11 bg-white border border-outline-variant rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                />
                <button
                    type="button"
                    onClick={() => setShow(!show)}
                    aria-label={show ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-600 cursor-pointer"
                >
                    {show ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
            </div>
        </div>
    );
}

/** 0-3: how strong a password is (only a guide; the hard rules are checked separately). */
function passwordStrength(pw: string): { level: number; label: string; color: string } {
    if (!pw) return { level: 0, label: '', color: 'bg-slate-200' };
    let points = 0;
    if (pw.length >= 8) points++;
    if (pw.length >= 12) points++;
    if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) points++;
    if (/[0-9]/.test(pw)) points++;
    if (/[^A-Za-z0-9]/.test(pw)) points++;
    if (points <= 2) return { level: 1, label: 'Weak', color: 'bg-red-500' };
    if (points <= 3) return { level: 2, label: 'Fair', color: 'bg-amber-500' };
    return { level: 3, label: 'Strong', color: 'bg-green-600' };
}

export default function TenantDashboard() {
    const navigate = useNavigate();
    const [session, setSession] = useState<UserSession | null>(() => {
        try {
            const saved = localStorage.getItem('mysewa_session');
            const parsed = saved ? (JSON.parse(saved) as UserSession) : null;
            return validateSession(parsed) ? parsed : null;
        } catch {
            return null;
        }
    });

    const [profile, setProfile] = useState<DBUser | null>(null);
    const [savedCount, setSavedCount] = useState(0);
    const [bookingCount, setBookingCount] = useState(0);
    const [loading, setLoading] = useState(true);
    const [showSdgHub, setShowSdgHub] = useState(false);
    const [signOutOpen, setSignOutOpen] = useState(false);
    const [landlordOpen, setLandlordOpen] = useState(false);
    const [landlordConfirm, setLandlordConfirm] = useState(false);
    const [upgrading, setUpgrading] = useState(false);
    const [upgradeError, setUpgradeError] = useState<string | null>(null);

    // Stop being a landlord
    const [downgradeOpen, setDowngradeOpen] = useState(false);
    const [downgrading, setDowngrading] = useState(false);
    const [downgradeError, setDowngradeError] = useState<string | null>(null);

    // Delete account
    const [deleteOpen, setDeleteOpen] = useState(false);
    const [deletePw, setDeletePw] = useState('');
    const [deleteText, setDeleteText] = useState('');
    const [deleting, setDeleting] = useState(false);
    const [deleteError, setDeleteError] = useState<string | null>(null);

    // Edit profile form
    const [editing, setEditing] = useState(false);
    const [name, setName] = useState('');
    const [phone, setPhone] = useState('');
    const [avatar, setAvatar] = useState('');
    const [bio, setBio] = useState('');
    const [savingProfile, setSavingProfile] = useState(false);
    const [profileNotice, setProfileNotice] = useState<Notice>(null);

    // Change password form
    const [currentPw, setCurrentPw] = useState('');
    const [newPw, setNewPw] = useState('');
    const [confirmPw, setConfirmPw] = useState('');
    const [savingPw, setSavingPw] = useState(false);
    const [pwNotice, setPwNotice] = useState<Notice>(null);
    const [pwOpen, setPwOpen] = useState(false);

    // Any signed-in user (landlords can also rent)
    useEffect(() => {
        if (!session) navigate('/login', { replace: true });
    }, [session, navigate]);

    useEffect(() => {
        if (!session) return;
        (async () => {
            const uid = await getCurrentUserId();
            if (!uid) { setLoading(false); return; }
            const [p, saved, bookings] = await Promise.all([getUserProfile(uid), getSavedListings(uid), getMyRentals()]);
            if (p) fillForm(p);
            setProfile(p);
            setSavedCount(saved.length);
            setBookingCount(bookings.filter((b) => b.state !== 'Cancelled').length);
            setLoading(false);
        })();
    }, [session]);

    const fillForm = (p: DBUser) => {
        setName(p.name ?? '');
        setPhone(p.phone ?? '');
        setAvatar(p.avatar_url ?? '');
        setBio(p.description ?? '');
    };

    if (!session) return null;

    const strength = passwordStrength(newPw);
    const pwChecks = [
        { label: 'At least 8 characters', ok: newPw.length >= 8 },
        { label: 'Has a letter', ok: /[A-Za-z]/.test(newPw) },
        { label: 'Has a number', ok: /[0-9]/.test(newPw) },
        { label: 'Different from current password', ok: !!newPw && newPw !== currentPw },
        { label: 'Both new passwords match', ok: !!newPw && newPw === confirmPw },
    ];
    const canChangePw = !!currentPw && pwChecks.every((c) => c.ok);

    const handleSaveProfile = async (e: React.FormEvent) => {
        e.preventDefault();
        setProfileNotice(null);
        if (!profile) return;

        const cleanName = name.trim();
        const cleanPhone = phone.trim();
        const cleanAvatar = avatar.trim();
        const cleanBio = bio.trim();
        if (!cleanName || cleanName.length > 100) return setProfileNotice({ type: 'error', text: 'Please enter your name (max 100 characters).' });
        if (cleanPhone && !PHONE_RE.test(cleanPhone)) return setProfileNotice({ type: 'error', text: 'Phone number can only have digits, spaces, + and - (7 to 20 characters).' });
        if (cleanAvatar && !/^https:\/\/\S+$/i.test(cleanAvatar)) return setProfileNotice({ type: 'error', text: 'Photo link must start with https://' });
        if (cleanBio.length > 500) return setProfileNotice({ type: 'error', text: 'About me can be at most 500 characters.' });

        setSavingProfile(true);
        const ok = await updateUserProfile(profile.id, {
            name: cleanName,
            phone: cleanPhone || null,
            avatar_url: cleanAvatar || null,
            description: cleanBio || null,
        });
        setSavingProfile(false);
        if (!ok) return setProfileNotice({ type: 'error', text: 'Could not save your profile. Please try again.' });

        const updated: DBUser = { ...profile, name: cleanName, phone: cleanPhone || null, avatar_url: cleanAvatar || null, description: cleanBio || null };
        setProfile(updated);
        setEditing(false);
        // Keep the name in the header in step
        const newSession = { ...session, name: cleanName };
        saveSession(newSession);
        setSession(newSession);
        setProfileNotice({ type: 'success', text: 'Your profile has been saved.' });
    };

    const handleChangePassword = async (e: React.FormEvent) => {
        e.preventDefault();
        setPwNotice(null);
        if (!profile) return;
        if (!PASSWORD_OK(newPw)) return setPwNotice({ type: 'error', text: 'New password must be at least 8 characters and include a letter and a number.' });
        if (newPw !== confirmPw) return setPwNotice({ type: 'error', text: 'The two new passwords do not match.' });
        if (newPw === currentPw) return setPwNotice({ type: 'error', text: 'New password must be different from the current one.' });

        setSavingPw(true);
        // Check the current password first, so someone using an unattended browser cannot change it
        const { error: checkError } = await supabase.auth.signInWithPassword({ email: profile.email, password: currentPw });
        if (checkError) {
            setSavingPw(false);
            return setPwNotice({ type: 'error', text: 'Your current password is not correct.' });
        }
        const ok = await updatePassword(newPw);
        setSavingPw(false);
        if (!ok) return setPwNotice({ type: 'error', text: 'Could not change your password. Please try again.' });
        setCurrentPw(''); setNewPw(''); setConfirmPw('');
        setPwOpen(false);
        setPwNotice({ type: 'success', text: 'Your password has been changed.' });
    };

    const handleBecomeLandlord = async () => {
        setUpgradeError(null);
        setUpgrading(true);
        const { ok, error } = await becomeLandlord();
        setUpgrading(false);
        if (!ok) return setUpgradeError(error || 'Could not upgrade your account. Please try again.');
        const newSession = { ...session, role: 'landlord' as const };
        saveSession(newSession);
        setSession(newSession);
        setLandlordOpen(false);
        // Go straight to adding the first property
        navigate('/add-property');
    };

    const handleStopLandlord = async () => {
        setDowngradeError(null);
        setDowngrading(true);
        const { ok, error } = await stopBeingLandlord();
        setDowngrading(false);
        if (!ok) return setDowngradeError(error || 'Could not change your account. Please try again.');
        const newSession = { ...session, role: 'tenant' as const };
        saveSession(newSession);
        setSession(newSession);
        setDowngradeOpen(false);
        setProfileNotice({ type: 'success', text: 'Your account is now a tenant account.' });
    };

    const handleDeleteAccount = async () => {
        if (!profile) return;
        setDeleteError(null);
        setDeleting(true);
        const { ok, error } = await deleteMyAccount(profile.email, deletePw);
        setDeleting(false);
        if (!ok) return setDeleteError(error || 'Could not delete your account. Please try again.');
        clearSession();
        navigate('/', { replace: true });
    };

    const handleLogout = () => {
        clearSession();
        navigate('/');
    };

    const initials = (profile?.name ?? session.name).split(' ').map((n) => n[0]).join('').slice(0, 2).toUpperCase();
    const inputClass = 'w-full h-11 px-4 bg-white border border-outline-variant rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary';
    const NoticeBox = ({ notice }: { notice: Notice }) =>
        notice ? (
            <div className={`p-3 rounded-xl text-sm flex gap-2 ${notice.type === 'success' ? 'bg-green-50 text-green-800 border border-green-200' : 'bg-red-50 text-red-700 border border-red-200'}`}>
                {notice.type === 'success' ? <CheckCircle size={16} className="shrink-0 mt-0.5" /> : <AlertCircle size={16} className="shrink-0 mt-0.5" />}
                {notice.text}
            </div>
        ) : null;

    return (
        <div className="min-h-screen bg-surface font-sans text-on-surface flex flex-col">
            <Header
                onNavigate={() => navigate('/home')}
                activeSection=""
                userProfile={{ name: session.name, score: 0, role: session.role }}
                showRegister={false}
            />

            <main className="flex-grow w-full max-w-3xl mx-auto px-4 md:px-6 py-10 space-y-6">
                <div>
                    <h1 className="text-3xl font-extrabold tracking-tight">My Account</h1>
                </div>

                {loading ? (
                    <div className="flex items-center gap-2 text-sm text-slate-500"><Loader2 size={18} className="animate-spin" /> Loading your account...</div>
                ) : !profile ? (
                    <div className="p-4 bg-red-50 border border-red-200 text-red-700 rounded-xl text-sm">We could not load your account. Please log out and log in again.</div>
                ) : (
                    <>
                        {/* Profile summary */}
                        <section className="bg-white border border-outline-variant/40 rounded-2xl p-6">
                            <div className="flex flex-col sm:flex-row sm:items-center gap-5">
                                {profile.avatar_url ? (
                                    <img src={profile.avatar_url} alt="" className="w-20 h-20 rounded-full object-cover border" />
                                ) : (
                                    <div className="w-20 h-20 rounded-full bg-brand-primary text-white flex items-center justify-center text-2xl font-bold shrink-0">{initials}</div>
                                )}
                                <div className="flex-1 min-w-0">
                                    <p className="text-xl font-bold truncate">{profile.name}</p>
                                    <p className="text-sm text-slate-500 truncate">{profile.email}</p>
                                    <p className="text-xs text-slate-500 mt-1">{session.role === 'landlord' ? 'Landlord' : 'Tenant'} · Joined {new Date(profile.joined_at).toLocaleDateString('en-MY', { month: 'long', year: 'numeric' })}</p>
                                </div>
                                {!editing && (
                                    <button
                                        onClick={() => { setEditing(true); setProfileNotice(null); }}
                                        className="self-start sm:self-center flex items-center gap-1.5 h-10 px-4 rounded-xl border border-outline-variant text-sm font-semibold hover:bg-slate-50 cursor-pointer"
                                    >
                                        <Pencil size={14} /> Edit profile
                                    </button>
                                )}
                            </div>

                            <div className="grid grid-cols-3 gap-3 mt-6 pt-5 border-t border-slate-100">
                                <button onClick={() => navigate('/home')} className="text-left rounded-xl p-3 hover:bg-slate-50 cursor-pointer">
                                    <p className="flex items-center gap-1.5 text-xs text-slate-500"><Heart size={14} className="text-red-500" /> Saved homes</p>
                                    <p className="text-xl font-extrabold mt-0.5">{savedCount}</p>
                                </button>
                                <button onClick={() => navigate('/rental-history')} className="text-left rounded-xl p-3 hover:bg-slate-50 cursor-pointer">
                                    <p className="flex items-center gap-1.5 text-xs text-slate-500"><CalendarCheck size={14} className="text-primary" /> Bookings</p>
                                    <p className="text-xl font-extrabold mt-0.5">{bookingCount}</p>
                                </button>
                                <button onClick={() => navigate('/smartmatch')} className="text-left rounded-xl p-3 hover:bg-slate-50 cursor-pointer">
                                    <p className="flex items-center gap-1.5 text-xs text-slate-500"><Sparkles size={14} className="text-primary" /> AI Smart Match</p>
                                    <p className="text-sm font-bold text-primary mt-1.5">Find homes →</p>
                                </button>
                            </div>
                        </section>

                        {/* Personal details */}
                        <section className="bg-white border border-outline-variant/40 rounded-2xl p-6">
                            <h2 className="text-lg font-bold flex items-center gap-2 mb-4"><User size={18} /> Personal details</h2>

                            {!editing ? (
                                <>
                                    <dl className="divide-y divide-slate-100">
                                        {[
                                            { label: 'Full name', value: profile.name },
                                            { label: 'Email', value: profile.email },
                                            { label: 'Phone', value: profile.phone },
                                            { label: 'About me', value: profile.description },
                                        ].map((row) => (
                                            <div key={row.label} className="grid grid-cols-3 gap-4 py-3">
                                                <dt className="text-sm text-slate-500">{row.label}</dt>
                                                <dd className={`col-span-2 text-sm whitespace-pre-line break-words ${row.value ? 'text-slate-800' : 'text-slate-500'}`}>
                                                    {row.value || 'Not added'}
                                                </dd>
                                            </div>
                                        ))}
                                    </dl>
                                    <div className="mt-3"><NoticeBox notice={profileNotice} /></div>
                                </>
                            ) : (
                                <form onSubmit={handleSaveProfile} className="space-y-4">
                                    <div className="space-y-1.5">
                                        <label htmlFor="acc-name" className="text-sm font-semibold">Full name</label>
                                        <input id="acc-name" value={name} maxLength={100} onChange={(e) => setName(e.target.value)} className={inputClass} required />
                                    </div>
                                    <div className="space-y-1.5">
                                        <label className="text-sm font-semibold">Email</label>
                                        <input value={profile.email} disabled className={`${inputClass} bg-slate-50 text-slate-500`} />
                                        <p className="text-[11px] text-slate-500">Email is your login and cannot be changed here.</p>
                                    </div>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                        <div className="space-y-1.5">
                                            <label htmlFor="acc-phone" className="text-sm font-semibold">Phone <span className="font-normal text-slate-500">(optional)</span></label>
                                            <input id="acc-phone" value={phone} maxLength={20} onChange={(e) => setPhone(e.target.value)} placeholder="e.g. 012-345 6789" className={inputClass} />
                                        </div>
                                        <div className="space-y-1.5">
                                            <label htmlFor="acc-avatar" className="text-sm font-semibold">Photo link <span className="font-normal text-slate-500">(optional)</span></label>
                                            <input id="acc-avatar" value={avatar} maxLength={500} onChange={(e) => setAvatar(e.target.value)} placeholder="https://..." className={inputClass} />
                                        </div>
                                    </div>
                                    <div className="space-y-1.5">
                                        <label htmlFor="acc-bio" className="text-sm font-semibold">About me <span className="font-normal text-slate-500">(optional)</span></label>
                                        <textarea id="acc-bio" rows={3} value={bio} maxLength={500} onChange={(e) => setBio(e.target.value)} placeholder="e.g. Final-year student at UTHM, quiet and tidy." className="w-full px-4 py-3 bg-white border border-outline-variant rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary resize-none" />
                                        <p className="text-[11px] text-slate-500 text-right">{bio.length}/500</p>
                                    </div>
                                    <NoticeBox notice={profileNotice} />
                                    <div className="flex justify-end gap-3">
                                        <button type="button" onClick={() => { fillForm(profile); setEditing(false); setProfileNotice(null); }} className="h-11 px-6 border border-outline-variant rounded-xl font-semibold text-sm cursor-pointer">
                                            Cancel
                                        </button>
                                        <button type="submit" disabled={savingProfile} className="h-11 px-6 bg-primary text-on-primary rounded-xl font-semibold text-sm disabled:opacity-60 cursor-pointer">
                                            {savingProfile ? 'Saving...' : 'Save changes'}
                                        </button>
                                    </div>
                                </form>
                            )}
                        </section>

                        {/* Security */}
                        <section className="bg-white border border-outline-variant/40 rounded-2xl p-6">
                            <h2 className="text-lg font-bold flex items-center gap-2 mb-4"><KeyRound size={18} /> Security</h2>

                            {!pwOpen ? (
                                <>
                                    <div className="flex flex-wrap items-center justify-between gap-3">
                                        <div className="grid grid-cols-3 gap-4 flex-1 min-w-[220px]">
                                            <span className="text-sm text-slate-500">Password</span>
                                            <span className="col-span-2 text-sm tracking-widest text-slate-800">••••••••</span>
                                        </div>
                                        <button
                                            onClick={() => { setPwOpen(true); setPwNotice(null); }}
                                            className="h-10 px-4 rounded-xl border border-outline-variant text-sm font-semibold hover:bg-slate-50 cursor-pointer"
                                        >
                                            Change password
                                        </button>
                                    </div>
                                    {pwNotice && <div className="mt-3"><NoticeBox notice={pwNotice} /></div>}
                                </>
                            ) : (
                                <form onSubmit={handleChangePassword} className="space-y-4">
                                    <p className="text-xs text-slate-500">For your safety, enter your current password first.</p>
                                    <PasswordField id="pw-current" label="Current password" value={currentPw} onChange={setCurrentPw} autoComplete="current-password" />
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                        <div className="space-y-2">
                                            <PasswordField id="pw-new" label="New password" value={newPw} onChange={setNewPw} autoComplete="new-password" />
                                            {newPw && (
                                                <div className="space-y-1">
                                                    <div className="flex gap-1">
                                                        {[1, 2, 3].map((n) => (
                                                            <div key={n} className={`h-1.5 flex-1 rounded-full ${strength.level >= n ? strength.color : 'bg-slate-200'}`} />
                                                        ))}
                                                    </div>
                                                    <p className="text-[11px] text-slate-500">Strength: <span className="font-semibold">{strength.label}</span></p>
                                                </div>
                                            )}
                                        </div>
                                        <PasswordField id="pw-confirm" label="Type new password again" value={confirmPw} onChange={setConfirmPw} autoComplete="new-password" />
                                    </div>

                                    <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1 text-xs">
                                        {pwChecks.map((c) => (
                                            <li key={c.label} className={`flex items-center gap-1.5 ${c.ok ? 'text-green-700' : 'text-slate-500'}`}>
                                                {c.ok ? <Check size={14} /> : <X size={14} />} {c.label}
                                            </li>
                                        ))}
                                    </ul>

                                    <NoticeBox notice={pwNotice} />
                                    <div className="flex justify-end gap-3">
                                        <button
                                            type="button"
                                            onClick={() => { setPwOpen(false); setCurrentPw(''); setNewPw(''); setConfirmPw(''); setPwNotice(null); }}
                                            className="h-11 px-6 border border-outline-variant rounded-xl font-semibold text-sm cursor-pointer"
                                        >
                                            Cancel
                                        </button>
                                        <button
                                            type="submit"
                                            disabled={savingPw || !canChangePw}
                                            className="h-11 px-6 bg-slate-900 text-white rounded-xl font-semibold text-sm disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer flex items-center gap-2"
                                        >
                                            {savingPw ? <><Loader2 size={16} className="animate-spin" /> Changing...</> : <><ShieldCheck size={16} /> Change password</>}
                                        </button>
                                    </div>
                                </form>
                            )}
                        </section>

                        {/* Landlord */}
                        {session.role === 'tenant' ? (
                            <section className="bg-white border border-outline-variant/40 rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                                <div>
                                    <h2 className="text-lg font-bold flex items-center gap-2"><Building2 size={18} /> Have a home to rent out?</h2>
                                    <p className="text-sm text-slate-500">Become a landlord to list your homes on MySewa. You can still find and rent homes with the same account.</p>
                                </div>
                                <button
                                    onClick={() => { setLandlordOpen(true); setLandlordConfirm(false); setUpgradeError(null); }}
                                    className="shrink-0 h-10 px-4 rounded-xl bg-brand-primary text-white text-sm font-semibold hover:brightness-110 cursor-pointer"
                                >
                                    Become a landlord
                                </button>
                            </section>
                        ) : (
                            <section className="bg-white border border-outline-variant/40 rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                                <div>
                                    <h2 className="text-lg font-bold flex items-center gap-2"><Building2 size={18} /> Landlord tools</h2>
                                    <p className="text-sm text-slate-500">Manage your listings, leases and inquiries.</p>
                                </div>
                                <div className="shrink-0 flex flex-col items-start sm:items-end gap-2">
                                    <button
                                        onClick={() => navigate('/landlord-dashboard')}
                                        className="flex items-center gap-1.5 h-10 px-4 rounded-xl border border-outline-variant text-sm font-semibold hover:bg-slate-50 cursor-pointer"
                                    >
                                        Open dashboard <ArrowRight size={15} />
                                    </button>
                                    <button
                                        onClick={() => { setDowngradeOpen(true); setDowngradeError(null); }}
                                        className="text-xs text-slate-500 hover:text-red-600 hover:underline cursor-pointer"
                                    >
                                        Stop being a landlord
                                    </button>
                                </div>
                            </section>
                        )}

                        {/* Sign out */}
                        <section className="bg-white border border-outline-variant/40 rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                            <div>
                                <h2 className="text-lg font-bold">Sign out</h2>
                                <p className="text-sm text-slate-500">Sign out of MySewa on this device. Remember to do this on a shared computer.</p>
                            </div>
                            <button
                                onClick={() => setSignOutOpen(true)}
                                className="shrink-0 flex items-center justify-center gap-2 h-10 px-4 rounded-xl border border-outline-variant text-sm font-semibold text-slate-700 hover:bg-slate-50 hover:text-red-600 hover:border-red-200 transition-colors cursor-pointer"
                            >
                                <LogOut size={16} /> Log out
                            </button>
                        </section>

                        {/* Danger zone */}
                        <section className="border border-red-200 rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-red-50/40">
                            <div>
                                <h2 className="text-lg font-bold text-red-700 flex items-center gap-2"><TriangleAlert size={18} /> Delete account</h2>
                                <p className="text-sm text-slate-600">Permanently delete your MySewa account and personal details. This cannot be undone.</p>
                            </div>
                            <button
                                onClick={() => { setDeleteOpen(true); setDeletePw(''); setDeleteText(''); setDeleteError(null); }}
                                className="shrink-0 flex items-center justify-center gap-2 h-10 px-4 rounded-xl border border-red-300 text-sm font-semibold text-red-700 hover:bg-red-100 transition-colors cursor-pointer"
                            >
                                <Trash2 size={16} /> Delete account
                            </button>
                        </section>
                    </>
                )}
            </main>

            <Footer onSdgClick={() => setShowSdgHub(true)} onLinkClick={() => { }} />
            {showSdgHub && <Sdg9Hub onClose={() => setShowSdgHub(false)} />}
            <SignOutDialog
                open={signOutOpen}
                role={session.role}
                email={profile?.email}
                onCancel={() => setSignOutOpen(false)}
                onConfirm={handleLogout}
            />

            {/* Stop being a landlord dialog */}
            {downgradeOpen && (
                <div
                    className="fixed inset-0 z-[200] bg-slate-900/50 flex items-center justify-center p-4"
                    onMouseDown={(e) => { if (e.target === e.currentTarget && !downgrading) setDowngradeOpen(false); }}
                >
                    <div role="dialog" aria-modal="true" aria-labelledby="downgrade-title" className="w-full max-w-md bg-white rounded-2xl shadow-2xl overflow-hidden">
                        <div className="p-6 space-y-3">
                            <h2 id="downgrade-title" className="text-xl font-extrabold">Stop being a landlord?</h2>
                            <p className="text-sm text-slate-600">Your account will go back to a tenant account. You can still find and rent homes, and you can become a landlord again later.</p>
                            <p className="text-sm text-slate-600">You can only do this when you have <b>no listings</b>. Delete them in your dashboard first.</p>
                            {downgradeError && (
                                <div className="p-3 rounded-xl text-sm flex gap-2 bg-red-50 text-red-700 border border-red-200">
                                    <AlertCircle size={16} className="shrink-0 mt-0.5" />
                                    <span>{downgradeError} {downgradeError.includes('listings') && <button onClick={() => navigate('/landlord-dashboard')} className="underline font-semibold cursor-pointer">Open dashboard</button>}</span>
                                </div>
                            )}
                        </div>
                        <div className="bg-slate-50 px-6 py-4 flex items-center justify-between">
                            <button onClick={() => setDowngradeOpen(false)} disabled={downgrading} className="text-sm font-bold text-brand-primary hover:underline px-2 py-2 cursor-pointer">Cancel</button>
                            <button onClick={handleStopLandlord} disabled={downgrading} className="bg-slate-900 text-white text-sm font-bold px-5 h-11 rounded-xl disabled:opacity-40 cursor-pointer flex items-center gap-2">
                                {downgrading ? <><Loader2 size={16} className="animate-spin" /> Changing...</> : 'Yes, switch to tenant'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Delete account dialog */}
            {deleteOpen && profile && (
                <div
                    className="fixed inset-0 z-[200] bg-slate-900/50 flex items-center justify-center p-4"
                    onMouseDown={(e) => { if (e.target === e.currentTarget && !deleting) setDeleteOpen(false); }}
                >
                    <div role="alertdialog" aria-modal="true" aria-labelledby="delete-title" className="w-full max-w-lg bg-white rounded-2xl shadow-2xl overflow-hidden">
                        <div className="p-6 md:p-8 space-y-5">
                            <h2 id="delete-title" className="text-2xl font-extrabold tracking-tight text-red-700">Delete your account?</h2>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                                <div>
                                    <p className="font-semibold text-slate-800 mb-1">Will be deleted</p>
                                    <ul className="space-y-1 text-slate-600">
                                        <li className="flex gap-1.5"><X size={15} className="text-red-500 shrink-0 mt-0.5" /> Your login and profile</li>
                                        <li className="flex gap-1.5"><X size={15} className="text-red-500 shrink-0 mt-0.5" /> Your saved homes</li>
                                        {session.role === 'landlord' && <li className="flex gap-1.5"><X size={15} className="text-red-500 shrink-0 mt-0.5" /> All your listings</li>}
                                    </ul>
                                </div>
                                <div>
                                    <p className="font-semibold text-slate-800 mb-1">Kept without your name</p>
                                    <ul className="space-y-1 text-slate-600">
                                        <li className="flex gap-1.5"><Check size={15} className="text-slate-500 shrink-0 mt-0.5" /> Reviews (shown as Anonymous)</li>
                                        <li className="flex gap-1.5"><Check size={15} className="text-slate-500 shrink-0 mt-0.5" /> Past booking records</li>
                                    </ul>
                                </div>
                            </div>
                            <p className="text-xs text-slate-500">You cannot delete your account while you have an active or upcoming booking or lease.</p>

                            <hr className="border-slate-200" />

                            <PasswordField id="del-pw" label="Enter your password" value={deletePw} onChange={setDeletePw} autoComplete="current-password" />
                            <div className="space-y-1.5">
                                <label htmlFor="del-text" className="text-sm font-semibold">Type <span className="font-mono text-red-700">DELETE</span> to confirm</label>
                                <input id="del-text" value={deleteText} onChange={(e) => setDeleteText(e.target.value)} autoComplete="off" className={inputClass} />
                            </div>

                            {deleteError && (
                                <div className="p-3 rounded-xl text-sm flex gap-2 bg-red-50 text-red-700 border border-red-200">
                                    <AlertCircle size={16} className="shrink-0 mt-0.5" /> {deleteError}
                                </div>
                            )}
                        </div>
                        <div className="bg-slate-50 px-6 md:px-8 py-4 flex items-center justify-between">
                            <button onClick={() => setDeleteOpen(false)} disabled={deleting} className="text-sm font-bold text-brand-primary hover:underline px-2 py-2 cursor-pointer">Cancel</button>
                            <button
                                onClick={handleDeleteAccount}
                                disabled={!deletePw || deleteText !== 'DELETE' || deleting}
                                className="bg-red-600 text-white text-sm font-bold px-5 h-11 rounded-xl hover:bg-red-700 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer flex items-center gap-2"
                            >
                                {deleting ? <><Loader2 size={16} className="animate-spin" /> Deleting...</> : <><Trash2 size={16} /> Delete my account</>}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Become a landlord dialog */}
            {landlordOpen && profile && (
                <div
                    className="fixed inset-0 z-[200] bg-slate-900/50 flex items-center justify-center p-4"
                    onMouseDown={(e) => { if (e.target === e.currentTarget && !upgrading) setLandlordOpen(false); }}
                >
                    <div role="dialog" aria-modal="true" aria-labelledby="landlord-title" className="w-full max-w-lg bg-white rounded-2xl shadow-2xl overflow-hidden">
                        <div className="p-6 md:p-8 space-y-5">
                            <h2 id="landlord-title" className="text-2xl font-extrabold tracking-tight">Become a landlord?</h2>
                            <div className="space-y-2 text-sm text-slate-600">
                                <p className="font-semibold text-slate-800">You will be able to:</p>
                                <ul className="space-y-1.5">
                                    <li className="flex gap-2"><Check size={16} className="text-green-600 shrink-0 mt-0.5" /> List your homes and edit or remove them any time</li>
                                    <li className="flex gap-2"><Check size={16} className="text-green-600 shrink-0 mt-0.5" /> Receive inquiries from tenants</li>
                                    <li className="flex gap-2"><Check size={16} className="text-green-600 shrink-0 mt-0.5" /> Keep using Find Homes, Smart Match and your saved homes</li>
                                </ul>
                                <p className="text-xs text-slate-500 pt-1">New listings start as "Not verified" until MySewa checks them.</p>
                            </div>

                            <hr className="border-slate-200" />

                            <div className="space-y-3">
                                <p className="text-sm font-semibold text-slate-800">Before you start:</p>
                                <div className={`flex gap-2 text-sm ${profile.phone ? 'text-green-700' : 'text-red-600'}`}>
                                    {profile.phone ? <Check size={16} className="shrink-0 mt-0.5" /> : <X size={16} className="shrink-0 mt-0.5" />}
                                    <span>
                                        {profile.phone
                                            ? <>Phone number on your profile ({profile.phone}), so tenants can contact you</>
                                            : <>Add a phone number to your profile first, so tenants can contact you. <button type="button" onClick={() => { setLandlordOpen(false); setEditing(true); }} className="underline font-semibold cursor-pointer">Add phone</button></>}
                                    </span>
                                </div>
                                <label className="flex gap-2 text-sm text-slate-700 cursor-pointer">
                                    <input type="checkbox" checked={landlordConfirm} onChange={(e) => setLandlordConfirm(e.target.checked)} className="mt-0.5 w-4 h-4 accent-blue-600" />
                                    I own the homes I will list, or I am allowed to rent them out.
                                </label>
                            </div>

                            {upgradeError && (
                                <div className="p-3 rounded-xl text-sm flex gap-2 bg-red-50 text-red-700 border border-red-200">
                                    <AlertCircle size={16} className="shrink-0 mt-0.5" /> {upgradeError}
                                </div>
                            )}
                        </div>
                        <div className="bg-slate-50 px-6 md:px-8 py-4 flex items-center justify-between">
                            <button onClick={() => setLandlordOpen(false)} disabled={upgrading} className="text-sm font-bold text-brand-primary hover:underline px-2 py-2 cursor-pointer">
                                Cancel
                            </button>
                            <button
                                onClick={handleBecomeLandlord}
                                disabled={!profile.phone || !landlordConfirm || upgrading}
                                className="bg-brand-primary text-white text-sm font-bold px-5 h-11 rounded-xl hover:brightness-110 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer flex items-center gap-2"
                            >
                                {upgrading ? <><Loader2 size={16} className="animate-spin" /> Upgrading...</> : 'Yes, become a landlord'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
