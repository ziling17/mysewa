/**
 * Add a Property (/add-property) and Edit a Property (/edit-property/:id) — 4-step wizard for landlords.
 *   1. Basic info  2. Details & amenities  3. Photos  4. Review & publish
 * Publishing saves the listing, its photos and amenities to the database.
 * Photos are uploaded to Supabase Storage (landlord's own folder).
 */

import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Info, ListChecks, Image as ImageIcon, Shield, Check, X, Plus, MapPin, UploadCloud, Loader2,
  AlertCircle, Star, Link as LinkIcon, PawPrint, Train, BedDouble, Bath, Maximize2, Building2,
} from 'lucide-react';
import Header from '../components/Header';
import Footer from '../components/Footer';
import { validateSession } from '../utils/sessionUtils';
import { UserSession } from '../types';
import { getCurrentUserId } from '../lib/auth';
import { createPropertyDetailed, updatePropertyDetailed, replacePropertyImages, getPropertyById, setPropertyAmenities, PropertyInput } from '../lib/properties';
import { uploadPropertyPhoto, deletePropertyPhoto, checkPhoto, MAX_PHOTO_MB } from '../lib/storage';
import LocationPicker from '../components/LocationPicker';
import { LatLng, PlaceDetails, MALAYSIA_STATES, FEDERAL_TERRITORIES, CITY_STATE, matchState, reversePlace, stateForCity, statesForPostcode } from '../lib/location';
import Dropdown from '../components/Dropdown';

export const AMENITY_CATEGORIES = [
  { key: 'bathroom', title: 'Bathroom', items: ['Hair dryer', 'Bidet', 'Hot water'] },
  { key: 'bedroomAndLaundry', title: 'Bedroom and laundry', items: ['Washer', 'Dryer', 'Iron', 'Essentials'] },
  { key: 'entertainment', title: 'Entertainment', items: ['TV', 'Exercise equipment', 'Books and reading material'] },
  { key: 'heatingAndCooling', title: 'Cooling', items: ['Air conditioning', 'Ceiling fan'] },
  { key: 'homeSafety', title: 'Home safety', items: ['Smoke alarm', 'Fire extinguisher', 'First aid kit', 'Security cameras outside', '24-hour security guard'] },
  { key: 'internetAndOffice', title: 'Internet and office', items: ['Wifi', 'Dedicated workspace'] },
  { key: 'kitchenAndDining', title: 'Kitchen and dining', items: ['Kitchen', 'Refrigerator', 'Cooking basics', 'Dishes and cutlery', 'Microwave', 'Rice cooker', 'Water filter'] },
  { key: 'parkingAndFacilities', title: 'Parking and facilities', items: ['Pool', 'Gym', 'Parking', 'Lift', 'Playground'] },
] as const;

const PROPERTY_TYPES: NonNullable<PropertyInput['property_type']>[] = ['Condominium', 'Apartment', 'Studio', 'Townhouse', 'Landed House', 'Duplex'];
const FURNISHING: NonNullable<PropertyInput['furnishing']>[] = ['Fully', 'Partially', 'Unfurnished'];
const MAX_PHOTOS = 8;
const STATE_OPTIONS = MALAYSIA_STATES.map((st) => ({ value: st, label: st, group: FEDERAL_TERRITORIES.includes(st) ? 'Federal territories' : 'States' }));
const HTTPS_LINK = /^https:\/\/[^\s<>"]+$/i;

const STEPS = [
  { n: 1, title: 'Basic info', hint: 'Name, type and location', icon: Info },
  { n: 2, title: 'Details', hint: 'Rent, rooms and amenities', icon: ListChecks },
  { n: 3, title: 'Photos', hint: 'At least one photo', icon: ImageIcon },
  { n: 4, title: 'Review', hint: 'Check and publish', icon: Shield },
];

interface Photo { url: string; path?: string } // path = uploaded to our storage (can be deleted)

const formatRM = (n: number) => new Intl.NumberFormat('en-MY', { style: 'currency', currency: 'MYR', maximumFractionDigits: 0 }).format(n);

export default function AddProperty() {
  const navigate = useNavigate();
  const { id: editId } = useParams<{ id: string }>();
  const editing = !!editId;
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'missing'>(editId ? 'loading' : 'ready');
  const [status, setStatus] = useState<'Vacant' | 'Occupied' | 'Maintenance'>('Vacant');
  const [occupied, setOccupied] = useState('0');
  const [session] = useState<UserSession | null>(() => {
    try {
      const saved = localStorage.getItem('mysewa_session');
      const parsed = saved ? (JSON.parse(saved) as UserSession) : null;
      return validateSession(parsed) ? parsed : null;
    } catch {
      return null;
    }
  });

  const [step, setStep] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [publishing, setPublishing] = useState(false);

  // Step 1
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [type, setType] = useState<NonNullable<PropertyInput['property_type']>>('Condominium');
  const [furnishing, setFurnishing] = useState<NonNullable<PropertyInput['furnishing']>>('Fully');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [postcode, setPostcode] = useState('');
  const [stateName, setStateName] = useState('');
  const [pin, setPin] = useState<LatLng | null>(null);
  const [cityOpen, setCityOpen] = useState(false);
  const [pinInfo, setPinInfo] = useState<PlaceDetails | null>(null); // where the pin really is

  // Step 2
  const [rent, setRent] = useState('');
  const [deposit, setDeposit] = useState('');
  const [utilityDeposit, setUtilityDeposit] = useState('');
  const [bedrooms, setBedrooms] = useState('1');
  const [bathrooms, setBathrooms] = useState('1');
  const [sqft, setSqft] = useState('');
  const [units, setUnits] = useState('1');
  const [yearBuilt, setYearBuilt] = useState('');
  const [pets, setPets] = useState(false);
  const [transit, setTransit] = useState(false);
  const [bookingFee, setBookingFee] = useState('0'); // RM 0 = no fee
  const [amenities, setAmenities] = useState<string[]>(['Air conditioning', 'Wifi']);
  const [customAmenity, setCustomAmenity] = useState('');

  // Step 3
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [uploading, setUploading] = useState(0);
  const [photoLink, setPhotoLink] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  // Step 4
  const [confirmed, setConfirmed] = useState(false);

  useEffect(() => {
    if (!session) {
      sessionStorage.setItem('redirect_after_login', editId ? `/edit-property/${editId}` : '/add-property');
      navigate('/login', { replace: true });
    }
  }, [session, navigate, editId]);

  useEffect(() => {
    if (!pin) { setPinInfo(null); return; }
    if (pinInfo) return;
    let alive = true;
    reversePlace(pin).then((d) => { if (alive) setPinInfo(d); }).catch(() => {});
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pin]);

  // Edit mode: load the home and fill in every field
  useEffect(() => {
    if (!editId || !session) return;
    let alive = true;
    (async () => {
      const [uid, p] = await Promise.all([getCurrentUserId(), getPropertyById(editId)]);
      if (!alive) return;
      if (!p || !uid || p.landlord_id !== uid) return setLoadState('missing');
      setTitle(p.name ?? '');
      setDescription(p.description ?? '');
      if (p.property_type) setType(p.property_type);
      if (p.furnishing) setFurnishing(p.furnishing);
      setAddress(p.address ?? '');
      setCity(p.city ?? '');
      setPostcode(p.postcode ?? '');
      setStateName(p.state ?? '');
      setPin(p.latitude != null && p.longitude != null ? { lat: p.latitude, lng: p.longitude } : null);
      setRent(String(p.monthly_rent ?? ''));
      setDeposit(String(p.security_deposit ?? 0));
      setUtilityDeposit(String(p.utility_deposit ?? 0));
      setBedrooms(String(p.bedrooms ?? 1));
      setBathrooms(String(p.bathrooms ?? 1));
      setSqft(p.sqft ? String(p.sqft) : '');
      setUnits(String(p.total_units ?? 1));
      setOccupied(String(p.occupied_units ?? 0));
      setYearBuilt(p.year_built ? String(p.year_built) : '');
      setStatus(p.status ?? 'Vacant');
      setPets(!!p.pet_friendly);
      setTransit(!!p.transit_friendly);
      setBookingFee(String(Number((p as any).booking_fee ?? 0)));
      setAmenities(((p as any).property_amenities ?? []).map((a: any) => a.amenities?.name).filter(Boolean));
      setPhotos(((p as any).property_images ?? [])
        .slice()
        .sort((a: any, b: any) => a.sort_order - b.sort_order)
        .map((img: any) => ({ url: img.image_url }))); // no path: old photos are only removed from the list, not deleted
      setLoadState('ready');
    })();
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editId]);

  if (!session) return null;

  // ---------- keep city, state and postcode in step ----------
  const changeCity = (value: string) => {
    setCity(value);
    const st = stateForCity(value);
    if (st) setStateName(st); // a known city always decides the state
  };
  const changeState = (value: string) => {
    setStateName(value);
    const cityState = stateForCity(city);
    if (cityState && cityState !== value) setCity(''); // old city is in another state
  };
  const changePostcode = (value: string) => {
    const pc = value.replace(/\D/g, '').slice(0, 5);
    setPostcode(pc);
    const states = statesForPostcode(pc);
    if (states.length === 1 && !stateName) changeState(states[0]);
  };
  const cityOptions = Object.keys(CITY_STATE)
    .filter((c) => !stateName || CITY_STATE[c] === stateName)
    .sort((a, b) => a.localeCompare(b));
  const pcStates = statesForPostcode(postcode);
  const postcodeWarning = pcStates.length && stateName && !pcStates.includes(stateName) ? `This postcode is in ${pcStates.join(' / ')}.` : null;
  // Does the pin agree with the typed address?
  const pinState = matchState(pinInfo?.state);
  const pinStateError = pin && pinState && stateName && pinState !== stateName
    ? `The map pin is in ${pinState}, but the address says ${stateName}. Please move the pin or fix the address.` : null;
  const pinWarnings: string[] = [];
  if (pin && pinInfo && !pinStateError) {
    if (pinInfo.postcode && /^\d{5}$/.test(postcode) && pinInfo.postcode.slice(0, 2) !== postcode.slice(0, 2)) {
      pinWarnings.push(`The pin is near postcode ${pinInfo.postcode}, but the address says ${postcode}.`);
    }
    const a = (pinInfo.city ?? '').toLowerCase(), b = city.trim().toLowerCase();
    if (a && b && !a.includes(b) && !b.includes(a)) pinWarnings.push(`The pin looks like it is in ${pinInfo.city}, but the address says ${city.trim()}. This can be fine if the town names differ.`);
  }

  const cityWarning = (() => { const st = stateForCity(city); return st && stateName && st !== stateName ? `${city.trim()} is in ${st}.` : null; })();

  // ---------- validation per step ----------
  const num = (v: string) => Number(v);
  const validate = (s: number): string | null => {
    if (s === 1) {
      if (title.trim().length < 3 || title.trim().length > 150) return 'Please give your home a name (3 to 150 characters).';
      if (!address.trim() || address.trim().length > 200) return 'Please enter the address (up to 200 characters).';
      if (!city.trim()) return 'Please choose or type the city.';
      if (!stateName) return 'Please choose the state.';
      const cityState = stateForCity(city);
      if (cityState && cityState !== stateName) return `${city.trim()} is in ${cityState}, not ${stateName}. Please fix the city or the state.`;
      if (!/^\d{5}$/.test(postcode)) return 'Please enter the 5-digit postcode.';
      if (pinStateError) return pinStateError;
      const pcStates = statesForPostcode(postcode);
      if (pcStates.length && !pcStates.includes(stateName)) return `Postcode ${postcode} is in ${pcStates.join(' / ')}, not ${stateName}. Please check the postcode or the state.`;
      if (description.length > 2000) return 'Description can be at most 2000 characters.';
    }
    if (s === 2) {
      if (!(num(rent) >= 50 && num(rent) <= 100000)) return 'Monthly rent must be between RM 50 and RM 100,000.';
      if (!(num(deposit) >= 0 && num(deposit) <= 500000)) return 'Please enter the security deposit (RM 0 or more).';
      if (!(num(utilityDeposit) >= 0 && num(utilityDeposit) <= 100000)) return 'Please enter the utility deposit (RM 0 or more).';
      if (!Number.isInteger(num(bedrooms)) || num(bedrooms) < 0 || num(bedrooms) > 20) return 'Bedrooms must be a whole number from 0 to 20.';
      if (!Number.isInteger(num(bathrooms)) || num(bathrooms) < 0 || num(bathrooms) > 20) return 'Bathrooms must be a whole number from 0 to 20.';
      if (!(num(sqft) >= 50 && num(sqft) <= 100000)) return 'Size must be between 50 and 100,000 sqft.';
      if (!Number.isInteger(num(units)) || num(units) < 1 || num(units) > 500) return 'Units must be a whole number from 1 to 500.';
      if (!Number.isInteger(num(occupied)) || num(occupied) < 0 || num(occupied) > num(units)) return 'Occupied units must be between 0 and the number of units.';
      if (!(num(bookingFee) >= 0 && num(bookingFee) <= num(rent))) return 'Booking fee must be between RM 0 and one month rent.';
      const year = new Date().getFullYear();
      if (yearBuilt && !(Number.isInteger(num(yearBuilt)) && num(yearBuilt) >= 1900 && num(yearBuilt) <= year)) return `Year built must be between 1900 and ${year}.`;
    }
    if (s === 3 && photos.length === 0) return 'Please add at least one photo.';
    if (s === 4 && !confirmed) return 'Please confirm the details are true before publishing.';
    return null;
  };

  const goTo = (target: number) => {
    // You can go back freely, but going forward checks every step in between
    if (target > step) {
      for (let s = step; s < target; s++) {
        const problem = validate(s);
        if (problem) { setError(problem); setStep(s); return; }
      }
    }
    setError(null);
    setStep(target);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // ---------- amenities ----------
  const toggleAmenity = (name: string) =>
    setAmenities((list) => (list.includes(name) ? list.filter((a) => a !== name) : [...list, name]));
  const addCustomAmenity = () => {
    const name = customAmenity.trim().replace(/\s+/g, ' ').slice(0, 50);
    if (!name) return;
    if (amenities.some((a) => a.toLowerCase() === name.toLowerCase())) return setCustomAmenity('');
    setAmenities((list) => [...list, name]);
    setCustomAmenity('');
  };
  const customOnes = amenities.filter((a) => !AMENITY_CATEGORIES.some((c) => (c.items as readonly string[]).includes(a)));

  // ---------- photos ----------
  const handleFiles = async (files: FileList | null) => {
    if (!files || !files.length) return;
    setError(null);
    const room = MAX_PHOTOS - photos.length;
    const list = Array.from(files).slice(0, room);
    if (files.length > room) setError(`You can add up to ${MAX_PHOTOS} photos.`);
    for (const f of list) {
      const problem = checkPhoto(f);
      if (problem) { setError(problem); continue; }
      setUploading((n) => n + 1);
      const { photo, error: upErr } = await uploadPropertyPhoto(f);
      setUploading((n) => n - 1);
      if (upErr) setError(upErr);
      if (photo) setPhotos((p) => [...p, photo]);
    }
    if (fileRef.current) fileRef.current.value = '';
  };
  const addPhotoLink = () => {
    const link = photoLink.trim();
    if (!HTTPS_LINK.test(link)) return setError('Photo link must start with https://');
    if (photos.length >= MAX_PHOTOS) return setError(`You can add up to ${MAX_PHOTOS} photos.`);
    setError(null);
    setPhotos((p) => [...p, { url: link }]);
    setPhotoLink('');
  };
  const removePhoto = (i: number) => {
    const p = photos[i];
    if (p.path) deletePropertyPhoto(p.path);
    setPhotos((list) => list.filter((_, idx) => idx !== i));
  };
  const makeCover = (i: number) => setPhotos((list) => [list[i], ...list.filter((_, idx) => idx !== i)]);

  // ---------- cancel / publish ----------
  const handleCancel = async () => {
    const hasWork = title || address || rent || photos.length;
    const question = editing ? 'Leave without saving? Your changes will be lost.' : 'Leave without publishing? Your details and uploaded photos will be removed.';
    if (hasWork && !window.confirm(question)) return;
    // Remove only photos uploaded in this visit (old photos of an edited home stay)
    await Promise.all(photos.filter((p) => p.path).map((p) => deletePropertyPhoto(p.path!)));
    navigate('/landlord-dashboard');
  };

  const handlePublish = async () => {
    for (let s = 1; s <= 4; s++) {
      const problem = validate(s);
      if (problem) { setError(problem); setStep(s); return; }
    }
    setError(null);
    setPublishing(true);
    const uid = await getCurrentUserId();
    if (!uid) { setPublishing(false); return setError('Please log in again.'); }

    const input: PropertyInput = {
      name: title.trim(),
      description: description.trim() || null,
      address: address.trim(),
      city: city.trim(),
      postcode,
      state: stateName || null,
      latitude: pin?.lat ?? null,
      longitude: pin?.lng ?? null,
      property_type: type,
      furnishing,
      monthly_rent: num(rent),
      security_deposit: num(deposit),
      utility_deposit: num(utilityDeposit),
      bedrooms: num(bedrooms),
      bathrooms: num(bathrooms),
      sqft: Math.round(num(sqft)),
      total_units: num(units),
      occupied_units: editing ? num(occupied) : 0,
      year_built: yearBuilt ? num(yearBuilt) : null,
      status: editing ? status : 'Vacant',
      pet_friendly: pets,
      transit_friendly: transit,
      booking_fee: num(bookingFee) || 0,
    };
    if (editing && editId) {
      const problem = await updatePropertyDetailed(editId, input);
      if (problem) { setPublishing(false); return setError(problem); }
      await Promise.all([replacePropertyImages(editId, photos.map((p) => p.url)), setPropertyAmenities(editId, amenities)]);
      setPublishing(false);
      navigate('/landlord-dashboard', { state: { updated: title.trim() } });
      return;
    }
    const { id, error: publishError } = await createPropertyDetailed(uid, input, photos.map((p) => p.url));
    if (!id) {
      setPublishing(false);
      return setError(publishError);
    }
    await setPropertyAmenities(id, amenities);
    setPublishing(false);
    navigate('/landlord-dashboard', { state: { published: title.trim() } });
  };

  // ---------- not a landlord ----------
  if (session.role !== 'landlord') {
    return (
      <div className="min-h-screen bg-surface font-sans flex flex-col">
        <Header onNavigate={() => navigate('/home')} activeSection="" userProfile={{ name: session.name, score: 0, role: session.role }} showRegister={false} />
        <main className="flex-grow flex items-center justify-center px-4">
          <div className="bg-white border border-slate-200 rounded-2xl p-8 max-w-md text-center space-y-4">
            <Building2 size={32} className="mx-auto text-brand-primary" />
            <h1 className="text-xl font-extrabold">Only landlords can add homes</h1>
            <p className="text-sm text-slate-500">Become a landlord in My Account to list your home. You can still rent homes with the same account.</p>
            <button onClick={() => navigate('/tenant-dashboard')} className="h-10 px-5 rounded-xl bg-brand-primary text-white text-sm font-semibold cursor-pointer">Go to My Account</button>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  if (loadState !== 'ready') {
    return (
      <div className="min-h-screen bg-surface font-sans flex flex-col">
        <Header onNavigate={() => navigate('/home')} activeSection="" userProfile={{ name: session.name, score: 0, role: session.role }} showRegister={false} />
        <main className="flex-grow flex items-center justify-center px-4">
          {loadState === 'loading' ? (
            <p className="text-sm text-slate-500 flex items-center gap-2"><Loader2 size={16} className="animate-spin" /> Loading your home...</p>
          ) : (
            <div className="bg-white border border-slate-200 rounded-2xl p-8 max-w-md text-center space-y-4">
              <Building2 size={32} className="mx-auto text-brand-primary" />
              <h1 className="text-xl font-extrabold">Home not found</h1>
              <p className="text-sm text-slate-500">This home does not exist or is not yours.</p>
              <button onClick={() => navigate('/landlord-dashboard')} className="h-10 px-5 rounded-xl bg-brand-primary text-white text-sm font-semibold cursor-pointer">Back to Manage properties</button>
            </div>
          )}
        </main>
        <Footer />
      </div>
    );
  }

  const label = 'block text-xs font-semibold text-on-surface uppercase tracking-wider mb-2';
  const input = 'w-full bg-surface border border-outline-variant rounded-xl px-4 h-12 text-sm focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all';

  return (
    <div className="min-h-screen bg-surface text-on-surface font-sans flex flex-col">
      <Header onNavigate={() => navigate('/home')} activeSection="" userProfile={{ name: session.name, score: 0, role: session.role }} showRegister={false} />

      <main className="flex-grow w-full max-w-6xl mx-auto px-4 md:px-8 py-10">
        <div className="flex flex-col lg:flex-row gap-8">
          {/* Step sidebar */}
          <aside className="lg:w-1/4">
            <div className="space-y-5 lg:sticky lg:top-28">
              <h1 className="text-2xl font-bold tracking-tight">{editing ? 'Edit Property' : 'Add a Property'}</h1>
              <div className="flex lg:flex-col gap-2 overflow-x-auto">
                {STEPS.map(({ n, title: t, hint, icon: Icon }) => (
                  <button
                    key={n}
                    onClick={() => goTo(n)}
                    className={`flex items-center gap-3 p-3.5 rounded-2xl border-l-4 text-left transition-all shrink-0 cursor-pointer ${step === n ? 'bg-white border-primary shadow-sm' : 'border-transparent hover:bg-white/60'}`}
                  >
                    <span className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${n < step ? 'bg-green-600 text-white' : step === n ? 'bg-primary text-white' : 'bg-slate-200 text-slate-500'}`}>
                      {n < step ? <Check size={16} /> : <Icon size={16} />}
                    </span>
                    <span>
                      <span className={`block text-sm font-semibold ${step === n ? 'text-on-surface' : 'text-slate-500'}`}>{t}</span>
                      <span className="hidden lg:block text-xs text-slate-500">{hint}</span>
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </aside>

          {/* Step content */}
          <section className="flex-1 bg-white border border-outline-variant/40 rounded-2xl p-6 md:p-8 shadow-sm">
            {step === 1 && (
              <div className="space-y-5">
                <h2 className="text-xl font-bold border-b border-slate-100 pb-4">Basic info</h2>
                <div>
                  <label htmlFor="ap-title" className={label}>Property name</label>
                  <input id="ap-title" value={title} maxLength={150} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Bright 2-room condo near LRT" className={input} />
                </div>
                <div>
                  <label htmlFor="ap-desc" className={label}>Description <span className="normal-case font-normal text-slate-500">(optional)</span></label>
                  <textarea id="ap-desc" value={description} maxLength={2000} onChange={(e) => setDescription(e.target.value)} placeholder="What is nice about the home and the area?" className="w-full bg-surface border border-outline-variant rounded-xl p-4 min-h-[120px] text-sm focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none" />
                  <p className="text-[11px] text-slate-500 text-right">{description.length}/2000</p>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="ap-type" className={label}>Property type</label>
                    <Dropdown id="ap-type" value={type} onChange={(v) => setType(v as typeof type)} options={PROPERTY_TYPES.map((t) => ({ value: t, label: t }))} className={input} />
                  </div>
                  <div>
                    <label htmlFor="ap-furn" className={label}>Furnishing</label>
                    <Dropdown id="ap-furn" value={furnishing} onChange={(v) => setFurnishing(v as typeof furnishing)} options={FURNISHING.map((f) => ({ value: f, label: f === 'Unfurnished' ? 'Unfurnished' : `${f} furnished` }))} className={input} />
                  </div>
                </div>
                <div>
                  <label htmlFor="ap-address" className={label}>Address</label>
                  <div className="relative">
                    <MapPin className="absolute left-4 top-1/2 -translate-y-1/2 text-outline w-5 h-5" />
                    <input id="ap-address" autoComplete="off" value={address} maxLength={200} onChange={(e) => setAddress(e.target.value)} placeholder="e.g. Jalan Universiti, Taman Universiti" className={`${input} pl-12`} />
                  </div>
                </div>
                <div>
                  <label htmlFor="ap-city" className={label}>City</label>
                  <div className="relative">
                    <input id="ap-city" value={city} maxLength={60} autoComplete="off" role="combobox" aria-expanded={cityOpen} aria-controls="ap-city-list"
                      onChange={(e) => { changeCity(e.target.value); setCityOpen(true); }}
                      onFocus={() => setCityOpen(true)}
                      onBlur={() => setTimeout(() => setCityOpen(false), 150)}
                      onKeyDown={(e) => e.key === 'Escape' && setCityOpen(false)}
                      placeholder="Choose or type a city" className={input} />
                    {cityOpen && (() => {
                      const q = city.trim().toLowerCase();
                      const list = cityOptions.filter((c) => !q || c.toLowerCase().includes(q));
                      if (list.length === 0 || (list.length === 1 && list[0].toLowerCase() === q)) return null;
                      return (
                        <ul id="ap-city-list" role="listbox" className="absolute z-20 mt-1 w-full max-h-60 overflow-y-auto bg-white border border-slate-200 rounded-xl shadow-lg py-1">
                          {list.map((c) => (
                            <li key={c} role="option" aria-selected={c === city}>
                              <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => { changeCity(c); setCityOpen(false); }}
                                className={`w-full text-left px-4 py-2 text-sm hover:bg-blue-50 cursor-pointer flex justify-between ${c === city ? 'font-semibold text-primary' : ''}`}>{c}{!stateName && <span className="text-xs text-slate-500">{CITY_STATE[c]}</span>}</button>
                            </li>
                          ))}
                        </ul>
                      );
                    })()}
                  </div>
                  {cityWarning && <p className="mt-1.5 text-xs text-amber-700">{cityWarning} Please fix the city or the state.</p>}
                  {!cityWarning && <p className="mt-1.5 text-xs text-slate-500">{stateName ? `Showing cities in ${stateName}. You can also type another town.` : 'Choosing a city fills in the state.'}</p>}
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="ap-postcode" className={label}>Postcode</label>
                    <input id="ap-postcode" autoComplete="off" inputMode="numeric" value={postcode} maxLength={5} onChange={(e) => changePostcode(e.target.value)} placeholder="e.g. 86400" className={input} />
                    {postcodeWarning && <p className="mt-1.5 text-xs text-amber-700">{postcodeWarning}</p>}
                  </div>
                  <div>
                    <label htmlFor="ap-state" className={label}>State</label>
                    <Dropdown id="ap-state" value={stateName} onChange={changeState} options={STATE_OPTIONS} placeholder="Choose a state" className={input} />
                  </div>
                </div>
                <div>
                  <p className={label}>Pin on map <span className="normal-case font-normal text-slate-500">(optional)</span></p>
                  <LocationPicker
                    value={pin}
                    onChange={setPin}
                    address={{ address, postcode, city, state: stateName }}
                    onDetails={(d) => {
                      setPinInfo(d);
                      const { city: ct, postcode: pc, state: st } = d;
                      // Only fill fields the landlord left empty
                      if (ct && !city) changeCity(ct);
                      if (pc) setPostcode((v) => v || pc);
                      const match = matchState(st);
                      if (match) setStateName((v) => v || match);
                    }}
                  />
                  {pinStateError && <p className="mt-2 text-sm text-red-700 flex gap-1.5"><AlertCircle size={15} className="shrink-0 mt-0.5" /> {pinStateError}</p>}
                  {pinWarnings.map((w) => <p key={w} className="mt-2 text-sm text-amber-700 flex gap-1.5"><AlertCircle size={15} className="shrink-0 mt-0.5" /> {w}</p>)}
                </div>
              </div>
            )}

            {step === 2 && (
              <div className="space-y-6">
                <h2 className="text-xl font-bold border-b border-slate-100 pb-4">Details</h2>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label htmlFor="ap-rent" className={label}>Monthly rent (RM)</label>
                    <input id="ap-rent" type="number" min={50} value={rent} onChange={(e) => setRent(e.target.value)} placeholder="e.g. 1500" className={input} />
                  </div>
                  <div>
                    <label htmlFor="ap-dep" className={label}>Security deposit (RM)</label>
                    <input id="ap-dep" type="number" min={0} value={deposit} onChange={(e) => setDeposit(e.target.value)} placeholder="e.g. 3000" className={input} />
                    {num(rent) > 0 && deposit !== '' && (
                      <p className={`text-[11px] mt-1 ${num(deposit) <= num(rent) * 2 ? 'text-green-700' : 'text-amber-700'}`}>
                        {(num(deposit) / num(rent)).toFixed(1)} months of rent{num(deposit) <= num(rent) * 2 ? ' — fair' : ' — higher than usual, lowers your Stability Score'}
                      </p>
                    )}
                  </div>
                  <div>
                    <label htmlFor="ap-udep" className={label}>Utility deposit (RM)</label>
                    <input id="ap-udep" type="number" min={0} value={utilityDeposit} onChange={(e) => setUtilityDeposit(e.target.value)} placeholder="e.g. 500" className={input} />
                  </div>
                </div>
                <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
                  <div>
                    <label htmlFor="ap-beds" className={label}><BedDouble size={13} className="inline mr-1" />Bedrooms</label>
                    <input id="ap-beds" type="number" min={0} max={20} value={bedrooms} onChange={(e) => setBedrooms(e.target.value)} className={input} />
                  </div>
                  <div>
                    <label htmlFor="ap-baths" className={label}><Bath size={13} className="inline mr-1" />Bathrooms</label>
                    <input id="ap-baths" type="number" min={0} max={20} value={bathrooms} onChange={(e) => setBathrooms(e.target.value)} className={input} />
                  </div>
                  <div>
                    <label htmlFor="ap-sqft" className={label}><Maximize2 size={13} className="inline mr-1" />Size (sqft)</label>
                    <input id="ap-sqft" type="number" min={50} value={sqft} onChange={(e) => setSqft(e.target.value)} placeholder="e.g. 850" className={input} />
                  </div>
                  <div>
                    <label htmlFor="ap-units" className={label}>Units</label>
                    <input id="ap-units" type="number" min={1} max={500} value={units} onChange={(e) => setUnits(e.target.value)} className={input} />
                  </div>
                  <div>
                    <label htmlFor="ap-year" className={label}>Year built</label>
                    <input id="ap-year" type="number" min={1900} max={new Date().getFullYear()} value={yearBuilt} onChange={(e) => setYearBuilt(e.target.value)} placeholder="Optional" className={input} />
                  </div>
                  {editing && (
                    <>
                      <div>
                        <label htmlFor="ap-occupied" className={label}>Occupied units</label>
                        <input id="ap-occupied" type="number" min={0} max={num(units) || 1} value={occupied} onChange={(e) => setOccupied(e.target.value)} className={input} />
                      </div>
                      <div>
                        <label htmlFor="ap-status" className={label}>Status</label>
                        <Dropdown id="ap-status" value={status} onChange={(v) => setStatus(v as typeof status)} className={input}
                          options={[{ value: 'Vacant', label: 'Vacant' }, { value: 'Occupied', label: 'Occupied' }, { value: 'Maintenance', label: 'Maintenance (cannot be booked)' }]} />
                      </div>
                    </>
                  )}
                </div>
                <div className="flex flex-wrap gap-3">
                  {[
                    { on: pets, set: setPets, icon: PawPrint, text: 'Pets allowed' },
                    { on: transit, set: setTransit, icon: Train, text: 'Near public transport (LRT / MRT / bus)' },
                  ].map(({ on, set, icon: Icon, text }) => (
                    <label key={text} className={`flex items-center gap-2.5 px-4 h-11 rounded-xl border cursor-pointer text-sm ${on ? 'border-primary bg-primary/5 text-primary' : 'border-outline-variant'}`}>
                      <input type="checkbox" checked={on} onChange={(e) => set(e.target.checked)} className="w-4 h-4 accent-blue-600" />
                      <Icon size={16} /> {text}
                    </label>
                  ))}
                </div>

                <div className="space-y-2">
                  <label htmlFor="ap-fee" className="text-sm font-bold block">Booking fee <span className="font-normal text-slate-500">(optional)</span></label>
                  <div className="flex flex-wrap items-center gap-3">
                    <div className="relative w-40">
                      <span className="absolute left-4 top-1/2 -translate-y-1/2 text-sm text-slate-500">RM</span>
                      <input id="ap-fee" type="number" min={0} max={num(rent) || undefined} value={bookingFee} onChange={(e) => setBookingFee(e.target.value)} className={`${input} pl-12`} />
                    </div>
                    {[0, 100, 200, 500].map((v) => (
                      <button key={v} type="button" onClick={() => setBookingFee(String(v))}
                        className={`h-9 px-3.5 rounded-full border text-sm cursor-pointer ${num(bookingFee) === v ? 'border-primary bg-primary/5 text-primary font-semibold' : 'border-outline-variant hover:border-primary/40'}`}>
                        {v === 0 ? 'No fee' : `RM ${v}`}
                      </button>
                    ))}
                  </div>
                  <p className="text-xs text-slate-500">Tenants pay this when they book. MySewa returns it on their move-in day. If the tenant cancels, it goes to you. Up to one month rent.</p>
                </div>

                <div className="space-y-4">
                  <h3 className="text-sm font-bold">Amenities <span className="font-normal text-slate-500">({amenities.length} selected)</span></h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-5">
                    {AMENITY_CATEGORIES.map((cat) => (
                      <div key={cat.key}>
                        <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">{cat.title}</p>
                        <div className="flex flex-wrap gap-2">
                          {cat.items.map((item) => {
                            const on = amenities.includes(item);
                            return (
                              <button key={item} type="button" onClick={() => toggleAmenity(item)} aria-pressed={on}
                                className={`text-xs px-3 py-1.5 rounded-full border cursor-pointer flex items-center gap-1 ${on ? 'bg-primary text-white border-primary' : 'border-outline-variant text-slate-700 hover:border-primary/50'}`}>
                                {on && <Check size={12} />} {item}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">Something else?</p>
                    <div className="flex gap-2 max-w-md">
                      <input value={customAmenity} maxLength={50} onChange={(e) => setCustomAmenity(e.target.value)}
                        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addCustomAmenity(); } }}
                        placeholder="e.g. Balcony" className={input} />
                      <button type="button" onClick={addCustomAmenity} className="h-12 px-4 rounded-xl border border-primary text-primary text-sm font-semibold cursor-pointer flex items-center gap-1"><Plus size={16} /> Add</button>
                    </div>
                    {customOnes.length > 0 && (
                      <div className="flex flex-wrap gap-2 mt-2">
                        {customOnes.map((a) => (
                          <span key={a} className="text-xs px-3 py-1.5 rounded-full bg-primary text-white flex items-center gap-1">
                            {a} <button type="button" onClick={() => toggleAmenity(a)} aria-label={`Remove ${a}`} className="cursor-pointer"><X size={12} /></button>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {step === 3 && (
              <div className="space-y-5">
                <h2 className="text-xl font-bold border-b border-slate-100 pb-4">Photos</h2>
                <div
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => { e.preventDefault(); handleFiles(e.dataTransfer.files); }}
                  className="border-2 border-dashed border-outline-variant rounded-2xl p-8 text-center space-y-3 hover:border-primary/50 transition-colors"
                >
                  <UploadCloud size={36} className="mx-auto text-primary" />
                  <p className="text-sm font-semibold">Drag photos here, or</p>
                  <button type="button" onClick={() => fileRef.current?.click()} disabled={photos.length >= MAX_PHOTOS}
                    className="h-10 px-5 rounded-xl bg-primary text-white text-sm font-semibold disabled:opacity-40 cursor-pointer">Choose photos</button>
                  <p className="text-xs text-slate-500">JPG, PNG or WebP · up to {MAX_PHOTO_MB} MB each · up to {MAX_PHOTOS} photos</p>
                  <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={(e) => handleFiles(e.target.files)} />
                </div>

                <div className="flex gap-2 max-w-xl">
                  <div className="relative flex-1">
                    <LinkIcon size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500" />
                    <input value={photoLink} onChange={(e) => setPhotoLink(e.target.value)} placeholder="Or paste a photo link (https://...)" className={`${input} pl-10`} />
                  </div>
                  <button type="button" onClick={addPhotoLink} className="h-12 px-4 rounded-xl border border-primary text-primary text-sm font-semibold cursor-pointer">Add link</button>
                </div>

                {uploading > 0 && <p className="text-sm text-slate-500 flex items-center gap-2"><Loader2 size={16} className="animate-spin" /> Uploading {uploading} photo{uploading > 1 ? 's' : ''}...</p>}

                {photos.length > 0 && (
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                    {photos.map((p, i) => (
                      <div key={p.url} className="relative aspect-[4/3] rounded-xl overflow-hidden border border-slate-200 group">
                        <img src={p.url} alt={`Photo ${i + 1}`} className="w-full h-full object-cover" />
                        {i === 0 ? (
                          <span className="absolute top-2 left-2 bg-white/95 text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1"><Star size={11} className="text-amber-500 fill-amber-500" /> Cover</span>
                        ) : (
                          <button type="button" onClick={() => makeCover(i)} className="absolute top-2 left-2 bg-white/95 text-[10px] font-bold px-2 py-0.5 rounded-full opacity-0 group-hover:opacity-100 cursor-pointer">Make cover</button>
                        )}
                        <button type="button" onClick={() => removePhoto(i)} aria-label="Remove photo" className="absolute top-2 right-2 w-7 h-7 rounded-full bg-white/95 text-slate-700 hover:text-red-600 flex items-center justify-center cursor-pointer"><X size={15} /></button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {step === 4 && (
              <div className="space-y-6">
                <h2 className="text-xl font-bold border-b border-slate-100 pb-4">Review</h2>
                <div className="flex flex-col md:flex-row gap-5">
                  {photos[0] && <img src={photos[0].url} alt="Cover" className="md:w-64 aspect-[4/3] object-cover rounded-xl border" />}
                  <div className="space-y-1.5 flex-1">
                    <p className="text-lg font-bold">{title}</p>
                    <p className="text-sm text-slate-500 flex items-center gap-1"><MapPin size={14} /> {[address, postcode, city, stateName].filter(Boolean).join(', ')} · {pin ? (pinWarnings.length ? 'Pinned on map (please check the pin)' : 'Pinned on map') : 'No map pin'}</p>
                    <p className="text-sm text-slate-600">{type} · {furnishing === 'Unfurnished' ? 'Unfurnished' : `${furnishing} furnished`} · {bedrooms} bed · {bathrooms} bath · {sqft} sqft</p>
                    <p className="text-xl font-extrabold text-primary">{formatRM(num(rent))}<span className="text-sm font-medium text-slate-500"> /month</span></p>
                    <p className="text-sm text-slate-600">Deposit {formatRM(num(deposit))} · Utility deposit {formatRM(num(utilityDeposit))}</p>
                    <p className="text-sm text-slate-600">{pets ? 'Pets allowed' : 'No pets'} · {transit ? 'Near public transport' : 'Not marked near transport'} · {photos.length} photo{photos.length > 1 ? 's' : ''}</p>
                    <p className="text-sm text-slate-600">{num(bookingFee) > 0 ? `Booking fee RM ${num(bookingFee)} (returned on move-in, yours if the tenant cancels)` : 'No booking fee'}</p>
                  </div>
                </div>
                {amenities.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {amenities.map((a) => <span key={a} className="text-xs bg-slate-100 px-2.5 py-1 rounded-full">{a}</span>)}
                  </div>
                )}
                <div className="flex flex-wrap gap-4 text-xs font-semibold">
                  {STEPS.slice(0, 3).map((s) => <button key={s.n} onClick={() => goTo(s.n)} className="text-primary hover:underline cursor-pointer">Edit {s.title.toLowerCase()}</button>)}
                </div>
                <p className="text-xs text-slate-500 bg-amber-50 border border-amber-200 rounded-xl px-4 py-2.5">
                  {editing ? <>Changes show to tenants right away. The Stability Score updates automatically.</> : <>Your home will start as <b>Not verified</b>. MySewa checks new listings; verified homes get a higher Stability Score.</>}
                </p>
                <label className="flex items-start gap-2.5 text-sm cursor-pointer">
                  <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} className="mt-0.5 w-4 h-4 accent-blue-600" />
                  I confirm these details are true and I am allowed to rent out this home.
                </label>
              </div>
            )}

            {error && (
              <div className="mt-6 p-3 rounded-xl text-sm flex gap-2 bg-red-50 text-red-700 border border-red-200">
                <AlertCircle size={16} className="shrink-0 mt-0.5" /> {error}
              </div>
            )}

            <div className="flex items-center justify-between pt-6 border-t border-outline-variant mt-8 gap-3">
              <button type="button" onClick={step === 1 ? handleCancel : () => goTo(step - 1)}
                className="px-5 h-11 border border-outline-variant text-slate-700 font-semibold text-sm rounded-xl hover:bg-slate-50 cursor-pointer">
                {step === 1 ? 'Cancel' : 'Back'}
              </button>
              {step < 4 ? (
                <button type="button" onClick={() => goTo(step + 1)} disabled={uploading > 0}
                  className="px-6 h-11 bg-primary text-white font-semibold text-sm rounded-xl hover:brightness-110 disabled:opacity-40 cursor-pointer">
                  Next
                </button>
              ) : (
                <button type="button" onClick={handlePublish} disabled={publishing || !confirmed}
                  className="px-6 h-11 bg-primary text-white font-semibold text-sm rounded-xl hover:brightness-110 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer flex items-center gap-2">
                  {publishing ? <><Loader2 size={16} className="animate-spin" /> {editing ? 'Saving...' : 'Publishing...'}</> : editing ? 'Save changes' : 'Publish listing'}
                </button>
              )}
            </div>
          </section>
        </div>
      </main>

      <Footer />
    </div>
  );
}
