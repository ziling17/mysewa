/** Simple list of all amenities of a home. */

import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import AmenityIcon from './AmenityIcon';

interface Category { category: string; items: { name: string }[] }

interface Props {
  categories: Category[];
  totalCount?: number;
  isOpen: boolean;
  onClose: () => void;
}

export default function AmenitiesModal({ categories, isOpen, onClose }: Props) {
  useEffect(() => {
    if (!isOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => { document.body.style.overflow = prev; window.removeEventListener('keydown', onKey); };
  }, [isOpen, onClose]);

  if (!isOpen) return null;
  const groups = categories.filter((c) => c.items.length);

  return createPortal(
    <div className="fixed inset-0 z-[100] bg-slate-900/50 flex items-center justify-center p-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby="amenities-title" onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg max-h-[80vh] bg-white rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <h2 id="amenities-title" className="text-xl font-bold">Amenities</h2>
          <button onClick={onClose} aria-label="Close" className="p-2 rounded-full hover:bg-slate-100 cursor-pointer"><X size={20} /></button>
        </div>
        <div className="p-6 overflow-y-auto space-y-6">
          {groups.map((g) => (
            <div key={g.category} className="space-y-3">
              {groups.length > 1 && <h3 className="text-sm font-semibold text-slate-500">{g.category}</h3>}
              <ul className="space-y-3">
                {g.items.map((it) => (
                  <li key={it.name} className="flex items-center gap-3 text-sm text-slate-700"><AmenityIcon name={it.name} /> {it.name}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </div>,
    document.body,
  );
}
