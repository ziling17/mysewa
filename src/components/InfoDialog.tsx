/** Simple modal used by the footer (About SDG 9, Privacy Policy). */

import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

interface InfoDialogProps {
  title: string;
  eyebrow?: string;
  icon?: ReactNode;
  onClose: () => void;
  children: ReactNode;
}

export default function InfoDialog({ title, eyebrow, icon, onClose, children }: InfoDialogProps) {
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    const oldOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = oldOverflow;
    };
  }, [onClose]);

  return createPortal(
    <div
      className="fixed inset-0 z-[200] bg-slate-900/50 flex items-center justify-center p-4"
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div role="dialog" aria-modal="true" aria-labelledby="info-title" className="w-full max-w-2xl max-h-[85vh] bg-white rounded-2xl shadow-2xl flex flex-col">
        <div className="flex items-start gap-4 p-6 md:p-8 border-b border-slate-100">
          {icon && <div className="w-12 h-12 rounded-xl flex items-center justify-center shrink-0">{icon}</div>}
          <div className="flex-1 min-w-0">
            {eyebrow && <p className="text-xs font-bold uppercase tracking-wider text-brand-primary">{eyebrow}</p>}
            <h2 id="info-title" className="text-2xl font-extrabold tracking-tight text-slate-900">{title}</h2>
          </div>
          <button ref={closeRef} onClick={onClose} aria-label="Close" className="p-1.5 rounded-lg text-slate-500 hover:text-slate-700 hover:bg-slate-100 cursor-pointer">
            <X size={20} />
          </button>
        </div>
        <div className="p-6 md:p-8 overflow-y-auto text-sm text-slate-700 leading-relaxed space-y-4">{children}</div>
      </div>
    </div>,
    document.body
  );
}
