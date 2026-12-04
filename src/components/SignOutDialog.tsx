/**
 * "Sign out of MySewa?" confirmation dialog — stops accidental sign-outs.
 * Cancel is focused first, Esc or clicking outside also cancels.
 */

import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Heart, Sparkles, CalendarCheck, UserRound, Building2, Inbox } from 'lucide-react';

interface SignOutDialogProps {
  open: boolean;
  role: 'tenant' | 'landlord';
  email?: string;
  onCancel: () => void;
  onConfirm: () => void;
}

const FEATURES = {
  tenant: [
    { icon: Heart, title: 'Saved homes', text: 'See the homes you saved' },
    { icon: Sparkles, title: 'AI Smart Match', text: 'Get homes picked for you' },
    { icon: CalendarCheck, title: 'My rentals', text: 'Check your bookings' },
    { icon: UserRound, title: 'My account', text: 'Edit your profile and password' },
  ],
  landlord: [
    { icon: Building2, title: 'Manage properties', text: 'Add, edit or remove listings' },
    { icon: Inbox, title: 'Tenant messages', text: 'Read and reply to tenants' },
    { icon: CalendarCheck, title: 'My rentals', text: 'Check your bookings' },
    { icon: UserRound, title: 'My account', text: 'Edit your profile' },
  ],
};

export default function SignOutDialog({ open, role, email, onCancel, onConfirm }: SignOutDialogProps) {
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    cancelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onCancel(); };
    document.addEventListener('keydown', onKey);
    const oldOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden'; // stop the page behind from scrolling
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = oldOverflow;
    };
  }, [open, onCancel]);

  if (!open) return null;

  // Rendered into <body> so parent styles (e.g. a sticky, blurred header) cannot clip it
  return createPortal(
    <div
      className="fixed inset-0 z-[200] bg-slate-900/50 flex items-center justify-center p-4 animate-fade-in"
      onMouseDown={(e) => { if (e.target === e.currentTarget) onCancel(); }}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="signout-title"
        aria-describedby="signout-desc"
        className="w-full max-w-lg bg-white rounded-2xl shadow-2xl overflow-hidden"
      >
        <div className="p-6 md:p-8 space-y-5">
          <div className="space-y-2">
            <h2 id="signout-title" className="text-xl font-bold text-slate-900">
              Sign out of MySewa?
            </h2>
            <p id="signout-desc" className="text-sm text-slate-600">
              {email ? <>You are signed in as <span className="text-slate-900">{email}</span>. </> : null}
              You will need to log in again to use your account.
            </p>
          </div>

          <hr className="border-slate-200" />

          <div className="space-y-4">
            <h3 className="text-sm text-slate-500">You won't have access to:</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4">
              {FEATURES[role].map(({ icon: Icon, title, text }) => (
                <div key={title}>
                  <p className="font-medium text-slate-900 flex items-center gap-2">
                    <Icon className="w-4 h-4 text-brand-primary" /> {title}
                  </p>
                  <p className="text-sm text-slate-500">{text}</p>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="bg-slate-50 px-6 md:px-8 py-4 flex items-center justify-between">
          <button
            ref={cancelRef}
            onClick={onCancel}
            className="text-sm font-medium text-slate-600 hover:underline px-2 py-2 rounded-lg cursor-pointer"
          >
            Cancel
          </button>
          <button
            onClick={onConfirm}
            className="bg-brand-primary text-white text-sm font-semibold px-5 h-11 rounded-xl hover:brightness-110 cursor-pointer"
          >
            Yes, sign out
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
