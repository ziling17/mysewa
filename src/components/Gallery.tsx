/**
 * Photo gallery on a home's page. The layout follows the real number of photos
 * (no repeated pictures, no made-up counts). Click any photo to open the viewer.
 */

import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, X, Images, ImageOff } from 'lucide-react';

interface GalleryProps {
  images: string[];
  name?: string;
}

export default function Gallery({ images: raw, name = 'Home' }: GalleryProps) {
  const images = Array.from(new Set(raw.filter(Boolean)));
  const n = images.length;
  const [open, setOpen] = useState<number | null>(null);

  const close = () => setOpen(null);
  const step = (d: number) => setOpen((i) => (i === null ? i : (i + d + n) % n));

  useEffect(() => {
    if (open === null) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
      if (e.key === 'ArrowRight') step(1);
      if (e.key === 'ArrowLeft') step(-1);
    };
    window.addEventListener('keydown', onKey);
    return () => { document.body.style.overflow = prev; window.removeEventListener('keydown', onKey); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, n]);

  if (n === 0) {
    return (
      <section className="h-[260px] md:h-[360px] rounded-2xl bg-slate-100 border border-slate-200 flex flex-col items-center justify-center text-slate-500 gap-2 mb-6">
        <ImageOff size={32} />
        <p className="text-sm">No photos yet</p>
      </section>
    );
  }

  const tile = (i: number, className = '', extra?: React.ReactNode) => (
    <button key={i} type="button" onClick={() => setOpen(i)} aria-label={`Open photo ${i + 1} of ${n}`}
      className={`relative group overflow-hidden bg-slate-100 cursor-pointer ${className}`}>
      <img src={images[i]} alt={`${name}, photo ${i + 1}`} className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]" referrerPolicy="no-referrer" />
      {extra}
    </button>
  );

  // Layout by number of photos
  let grid: React.ReactNode;
  if (n === 1) {
    grid = <div className="grid h-[320px] sm:h-[420px] md:h-[520px]">{tile(0)}</div>;
  } else if (n === 2) {
    grid = <div className="grid grid-cols-1 md:grid-cols-2 gap-3 h-[320px] sm:h-[420px] md:h-[480px]">{tile(0)}{tile(1, 'hidden md:block')}</div>;
  } else {
    const right = images.slice(1, 5);
    const more = n - 5;
    grid = (
      <div className="grid grid-cols-1 md:grid-cols-4 grid-rows-2 gap-3 h-[320px] sm:h-[420px] md:h-[520px]">
        {tile(0, 'md:col-span-2 md:row-span-2')}
        {right.map((_, k) => {
          const i = k + 1;
          // 2 right photos: each fills a full row; 3: first fills the top row; 4: 2x2
          const wide = right.length === 2 || (right.length === 3 && k === 0);
          const isLast = k === right.length - 1;
          return tile(i, `hidden md:block ${wide ? 'md:col-span-2' : ''}`,
            isLast && more > 0 ? (
              <span className="absolute inset-0 bg-black/50 flex flex-col items-center justify-center text-white">
                <Images size={22} className="mb-1" />
                <span className="font-semibold text-sm">+{more} more</span>
              </span>
            ) : undefined);
        })}
      </div>
    );
  }

  return (
    <>
      <section id="property-gallery" className="relative rounded-2xl overflow-hidden mb-6">
        {grid}
        {n > 1 && (
          <button type="button" onClick={() => setOpen(0)}
            className="absolute bottom-4 right-4 bg-white/95 hover:bg-white text-slate-800 text-sm font-semibold px-3.5 py-2 rounded-xl shadow flex items-center gap-1.5 cursor-pointer">
            <Images size={16} /> Show all {n} photos
          </button>
        )}
      </section>

      {open !== null && (
        <div role="dialog" aria-modal="true" aria-label="Photo viewer" onClick={close}
          className="fixed inset-0 bg-black/95 z-[110] flex flex-col items-center justify-between p-4">
          <div className="w-full max-w-6xl flex justify-between items-center text-white py-2">
            <p className="text-sm font-semibold">Photo {open + 1} of {n}</p>
            <button onClick={close} aria-label="Close" className="p-2 rounded-full hover:bg-white/10 cursor-pointer"><X size={24} /></button>
          </div>

          <div className="relative w-full max-w-5xl flex-1 flex items-center justify-center p-4">
            {n > 1 && (
              <button onClick={(e) => { e.stopPropagation(); step(-1); }} aria-label="Previous photo"
                className="absolute left-2 p-3 rounded-full bg-black/60 border border-white/10 text-white hover:bg-black/80 z-10 cursor-pointer"><ChevronLeft size={28} /></button>
            )}
            <img src={images[open]} alt={`${name}, photo ${open + 1}`} onClick={(e) => e.stopPropagation()}
              className="max-w-full max-h-[75vh] object-contain rounded-lg shadow-2xl" referrerPolicy="no-referrer" />
            {n > 1 && (
              <button onClick={(e) => { e.stopPropagation(); step(1); }} aria-label="Next photo"
                className="absolute right-2 p-3 rounded-full bg-black/60 border border-white/10 text-white hover:bg-black/80 z-10 cursor-pointer"><ChevronRight size={28} /></button>
            )}
          </div>

          {n > 1 ? (
            <div className="w-full max-w-3xl overflow-x-auto py-4 flex gap-3 justify-center" onClick={(e) => e.stopPropagation()}>
              {images.map((img, i) => (
                <button key={i} onClick={() => setOpen(i)} aria-label={`Photo ${i + 1}`}
                  className={`w-16 h-12 rounded-md overflow-hidden border-2 shrink-0 cursor-pointer ${open === i ? 'border-blue-500' : 'border-transparent opacity-60 hover:opacity-100'}`}>
                  <img src={img} alt="" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                </button>
              ))}
            </div>
          ) : <div className="h-4" />}
        </div>
      )}
    </>
  );
}
