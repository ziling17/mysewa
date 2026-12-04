/**
 * Site footer. Opens its own dialogs (About SDG 9, Terms of Service, Privacy Policy),
 * so the links work on every page.
 */

import { useState } from 'react';
import Sdg9Hub from './SDG9Hub';
import { PrivacyDialog, TermsDialog } from './PolicyDialogs';

interface FooterProps {
  // Kept so older pages that still pass these props keep working; not needed any more.
  onSdgClick?: () => void;
  onLinkClick?: (title: string, content: string) => void;
  onNavigate?: (...args: any[]) => void;
}

export default function Footer(_props: FooterProps) {
  const [open, setOpen] = useState<'sdg' | 'privacy' | 'terms' | null>(null);
  const linkClass = 'text-xs text-on-surface-variant hover:text-primary transition-colors cursor-pointer font-medium';

  return (
    <footer className="bg-surface-dim border-t border-surface-container-high py-10 mt-auto">
      <div className="flex flex-col md:flex-row justify-between items-center px-6 md:px-16 w-full max-w-7xl mx-auto gap-4">
        <div className="text-center md:text-left">
          <div className="text-lg font-bold text-on-surface">MySewa</div>
          <p className="text-xs text-on-surface-variant">© 2026 MySewa · Safe home rentals in Malaysia</p>
        </div>
        <nav className="flex gap-6" aria-label="Footer">
          <button onClick={() => setOpen('sdg')} className={linkClass} id="footer-link-about">About SDG 9</button>
          <button onClick={() => setOpen('terms')} className={linkClass} id="footer-link-terms">Terms of Service</button>
          <button onClick={() => setOpen('privacy')} className={linkClass} id="footer-link-privacy">Privacy Policy</button>
        </nav>
      </div>

      {open === 'sdg' && <Sdg9Hub onClose={() => setOpen(null)} />}

      {open === 'terms' && <TermsDialog onClose={() => setOpen(null)} />}
      {open === 'privacy' && <PrivacyDialog onClose={() => setOpen(null)} />}
    </footer>
  );
}
