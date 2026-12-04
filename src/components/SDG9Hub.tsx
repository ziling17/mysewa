/** "About SDG 9" — how MySewa actually supports UN Sustainable Development Goal 9. */

import { Building2, Sparkles, ShieldCheck, Cpu } from 'lucide-react';
import InfoDialog from './InfoDialog';

interface Sdg9HubProps {
  onClose: () => void;
}

const POINTS = [
  { icon: Building2, title: 'Industry', text: 'Renting moves online: listings, messages and accounts in one secure place.' },
  { icon: Sparkles, title: 'Innovation', text: 'AI Smart Match and an automatic Stability Score help tenants choose.' },
  { icon: ShieldCheck, title: 'Infrastructure', text: 'Verified listings and clear costs make renting safer and fairer for everyone.' },
];

export default function Sdg9Hub({ onClose }: Sdg9HubProps) {
  return (
    <InfoDialog
      title="Industry, Innovation & Infrastructure"
      eyebrow="UN Sustainable Development Goal 9"
      icon={<div className="w-12 h-12 rounded-xl bg-brand-yellow text-[#4e3d00] flex items-center justify-center"><Cpu size={26} /></div>}
      onClose={onClose}
    >
      <p>
        SDG 9 is one of the 17 Sustainable Development Goals set by the United Nations in 2015. It aims to build strong
        infrastructure, support fair and sustainable industry, and encourage innovation.
      </p>
      <p className="font-semibold text-slate-900">MySewa supports it in three ways:</p>
      <div className="space-y-3">
        {POINTS.map(({ icon: Icon, title, text }) => (
          <div key={title} className="flex items-center gap-4 bg-brand-light-blue rounded-xl p-4">
            <div className="w-10 h-10 rounded-lg bg-white text-brand-primary flex items-center justify-center shrink-0"><Icon size={20} /></div>
            <div>
              <p className="font-bold text-slate-900">{title}</p>
              <p className="text-slate-600">{text}</p>
            </div>
          </div>
        ))}
      </div>
      <p className="text-xs text-slate-500">A BIC21203 Web Development student project, UTHM.</p>
    </InfoDialog>
  );
}
