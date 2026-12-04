/**
 * Checkout (/checkout): demo payment of the booking fee, then the receipt.
 * Nothing real is charged and no card or bank details are asked for.
 * The database (book_home) works out the real prices and checks every rule.
 */

import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, Landmark, Wallet, CreditCard, ShieldCheck, Loader2, AlertCircle, Check, CalendarCheck, MapPin } from 'lucide-react';
import Header from '../components/Header';
import Footer from '../components/Footer';
import { validateSession } from '../utils/sessionUtils';
import { UserSession } from '../types';
import { supabase } from '../lib/supabase';
import { bookHome, stayEnd } from '../lib/rentals';
import { prettyDate } from '../components/CalendarGrid';

interface CheckoutState { propertyId: string; start: string; months: number }
interface Home { name: string; location: string; image: string; rent: number; deposit: number; utility: number; fee: number }

type Method = 'fpx' | 'ewallet' | 'card';
const BANKS = ['Maybank2u', 'CIMB Clicks', 'Public Bank', 'RHB Now', 'Hong Leong Connect', 'Bank Islam'];
const WALLETS = ["Touch 'n Go eWallet", 'GrabPay', 'Boost'];
const formatRM = (n: number) => new Intl.NumberFormat('en-MY', { style: 'currency', currency: 'MYR', maximumFractionDigits: 0 }).format(n);

export default function CheckoutPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const state = location.state as CheckoutState | null;
  const [session] = useState<UserSession | null>(() => {
    try {
      const saved = localStorage.getItem('mysewa_session');
      const parsed = saved ? (JSON.parse(saved) as UserSession) : null;
      return validateSession(parsed) ? parsed : null;
    } catch {
      return null;
    }
  });

  const [home, setHome] = useState<Home | null>(null);
  const [method, setMethod] = useState<Method>('fpx');
  const [bank, setBank] = useState(BANKS[0]);
  const [wallet, setWallet] = useState(WALLETS[0]);
  const [step, setStep] = useState<'form' | 'processing'>('form');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!session) { navigate('/login', { replace: true }); return; }
    if (!state?.propertyId || !state.start || !state.months) { navigate('/home', { replace: true }); return; }
    supabase
      .from('properties')
      .select('name, address, city, monthly_rent, security_deposit, utility_deposit, booking_fee, property_images (image_url, sort_order)')
      .eq('id', state.propertyId)
      .maybeSingle()
      .then(({ data }) => {
        if (!data) return navigate('/home', { replace: true });
        const r: any = data;
        const imgs = (r.property_images ?? []).slice().sort((a: any, b: any) => a.sort_order - b.sort_order);
        setHome({
          name: r.name, location: [r.address, r.city].filter(Boolean).join(', '), image: imgs[0]?.image_url ?? '',
          rent: Number(r.monthly_rent), deposit: Number(r.security_deposit), utility: Number(r.utility_deposit), fee: Number(r.booking_fee ?? 0),
        });
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!session || !state) return null;

  const end = stayEnd(state.start, state.months);
  const hasFee = (home?.fee ?? 0) > 0;
  const methodLabel = !hasFee ? 'No payment needed' : method === 'fpx' ? `FPX · ${bank}` : method === 'ewallet' ? wallet : 'Card (demo)';

  const pay = async () => {
    setError(null);
    setStep('processing');
    // Short pause so the demo feels like a real payment
    await new Promise((r) => setTimeout(r, hasFee ? 1800 : 600));
    const { ok, error, id } = await bookHome(state.propertyId, state.start, state.months);
    if (!ok || !id) { setStep('form'); return setError(error ?? 'Could not book this home.'); }
    try { localStorage.setItem(`mysewa_receipt_${id}`, methodLabel); } catch { /* ignore */ }
    navigate(`/receipt/${id}`, { replace: true });
  };

  const tile = (on: boolean) => `w-full text-left p-4 rounded-xl border flex items-center gap-3 cursor-pointer ${on ? 'border-blue-600 bg-blue-50 ring-2 ring-blue-100' : 'border-slate-200 hover:border-slate-300 bg-white'}`;
  const chip = (on: boolean) => `h-10 px-3.5 rounded-xl border text-sm cursor-pointer flex items-center gap-1.5 ${on ? 'border-blue-600 bg-blue-50 text-blue-700 font-semibold' : 'border-slate-200 hover:border-slate-300'}`;

  return (
    <div className="min-h-screen bg-surface font-sans text-on-surface flex flex-col">
      <Header onNavigate={() => navigate('/home')} activeSection="" userProfile={{ name: session.name, score: 0, role: session.role }} showRegister={false} />

      {step === 'processing' ? (
        <main className="flex-grow flex items-center justify-center px-4">
          <div className="text-center space-y-3">
            <Loader2 size={40} className="animate-spin text-blue-600 mx-auto" />
            <p className="text-lg font-semibold">{hasFee ? 'Processing your payment...' : 'Confirming your booking...'}</p>
            {hasFee && <p className="text-sm text-slate-500">{methodLabel}. Please do not close this page.</p>}
          </div>
        </main>
      ) : (
        <main className="flex-grow w-full max-w-5xl mx-auto px-4 md:px-6 py-10 space-y-6">
          <button onClick={() => navigate(-1)} className="text-sm text-slate-500 hover:text-slate-800 flex items-center gap-1.5 cursor-pointer"><ArrowLeft size={16} /> Back</button>
          <h1 className="text-3xl font-extrabold tracking-tight">{hasFee ? 'Payment' : 'Confirm booking'}</h1>

          {!home ? (
            <p className="text-sm text-slate-500 flex items-center gap-2"><Loader2 size={16} className="animate-spin" /> Loading...</p>
          ) : (
            <div className="grid lg:grid-cols-[1fr_380px] gap-6 items-start">
              {/* Left: payment method */}
              <section className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-5">
                {hasFee ? (
                  <>
                    <h2 className="text-lg font-bold">Payment method</h2>
                    <div className="space-y-3">
                      <button type="button" onClick={() => setMethod('fpx')} className={tile(method === 'fpx')}>
                        <Landmark size={20} className="text-blue-600" /> <span className="flex-1"><span className="font-semibold block">FPX online banking</span><span className="text-xs text-slate-500">Pay from your bank account</span></span>
                        {method === 'fpx' && <Check size={18} className="text-blue-600" />}
                      </button>
                      {method === 'fpx' && (
                        <div className="flex flex-wrap gap-2 pl-1">
                          {BANKS.map((b) => <button key={b} type="button" onClick={() => setBank(b)} className={chip(bank === b)}>{bank === b && <Check size={14} />}{b}</button>)}
                        </div>
                      )}
                      <button type="button" onClick={() => setMethod('ewallet')} className={tile(method === 'ewallet')}>
                        <Wallet size={20} className="text-blue-600" /> <span className="flex-1"><span className="font-semibold block">E-wallet</span><span className="text-xs text-slate-500">Touch 'n Go, GrabPay, Boost</span></span>
                        {method === 'ewallet' && <Check size={18} className="text-blue-600" />}
                      </button>
                      {method === 'ewallet' && (
                        <div className="flex flex-wrap gap-2 pl-1">
                          {WALLETS.map((w) => <button key={w} type="button" onClick={() => setWallet(w)} className={chip(wallet === w)}>{wallet === w && <Check size={14} />}{w}</button>)}
                        </div>
                      )}
                      <button type="button" onClick={() => setMethod('card')} className={tile(method === 'card')}>
                        <CreditCard size={20} className="text-blue-600" /> <span className="flex-1"><span className="font-semibold block">Credit / debit card</span><span className="text-xs text-slate-500">Visa, Mastercard</span></span>
                        {method === 'card' && <Check size={18} className="text-blue-600" />}
                      </button>
                    </div>
                    <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3">
                      Demo payment for this student project: no real money is charged and no card or bank details are needed. A real system would send you to the payment gateway here.
                    </p>
                  </>
                ) : (
                  <>
                    <h2 className="text-lg font-bold">Nothing to pay now</h2>
                    <p className="text-sm text-slate-600">This home has no booking fee. Confirm to reserve your dates. You pay the landlord when you move in.</p>
                  </>
                )}

                {error && (
                  <div className="p-3 rounded-xl text-sm flex gap-2 bg-red-50 text-red-700 border border-red-200">
                    <AlertCircle size={16} className="shrink-0 mt-0.5" /> {error}
                  </div>
                )}

                <button onClick={pay} className="w-full h-12 rounded-xl bg-blue-600 text-white font-semibold hover:bg-blue-700 cursor-pointer flex items-center justify-center gap-2">
                  {hasFee ? <><ShieldCheck size={18} /> Pay {formatRM(home.fee)}</> : <><CalendarCheck size={18} /> Confirm booking</>}
                </button>
              </section>

              {/* Right: summary */}
              <aside className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden lg:sticky lg:top-24">
                {home.image && <img src={home.image} alt="" className="w-full h-36 object-cover" />}
                <div className="p-5 space-y-4 text-sm">
                  <div>
                    <p className="font-bold text-base">{home.name}</p>
                    {home.location && <p className="text-slate-500 flex items-center gap-1"><MapPin size={13} /> {home.location}</p>}
                  </div>
                  <div className="rounded-xl bg-slate-50 px-3 py-2.5">
                    <p className="font-semibold">{prettyDate(state.start)} – {prettyDate(end)}</p>
                    <p className="text-slate-500">{state.months} month{state.months > 1 ? 's' : ''}</p>
                  </div>
                  <div className="space-y-1.5">
                    <div className="flex justify-between font-semibold"><span>Pay now</span><span>{formatRM(home.fee)}</span></div>
                    {hasFee && <p className="text-xs text-slate-500">Booking fee, held by MySewa. Returned on move-in day; goes to the landlord if you cancel.</p>}
                  </div>
                  <div className="space-y-1.5 pt-3 border-t border-slate-100">
                    <div className="flex justify-between font-semibold"><span>Pay landlord at move-in</span><span>{formatRM(home.rent + home.deposit + home.utility)}</span></div>
                    <div className="flex justify-between text-slate-500"><span>First month rent</span><span>{formatRM(home.rent)}</span></div>
                    <div className="flex justify-between text-slate-500"><span>Security deposit</span><span>{formatRM(home.deposit)}</span></div>
                    <div className="flex justify-between text-slate-500"><span>Utility deposit</span><span>{formatRM(home.utility)}</span></div>
                  </div>
                </div>
              </aside>
            </div>
          )}
        </main>
      )}

      <Footer />
    </div>
  );
}
