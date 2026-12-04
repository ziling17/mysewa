/**
 * Privacy Policy and Terms of Service, shared by the footer and the register page
 * so both always show the same text. Plain, short and true to how MySewa works.
 */

import { Lock, FileText } from 'lucide-react';
import InfoDialog from './InfoDialog';

const Section = ({ title, items }: { title: string; items: string[] }) => (
  <div>
    <h3 className="font-bold text-slate-900">{title}</h3>
    <ul className="list-disc pl-5 space-y-1 mt-1">
      {items.map((t) => <li key={t}>{t}</li>)}
    </ul>
  </div>
);

const NOTE = "MySewa is a student project for BIC21203 Web Development at UTHM and follows the spirit of Malaysia's Personal Data Protection Act 2010 (PDPA).";

export function PrivacyDialog({ onClose }: { onClose: () => void }) {
  return (
    <InfoDialog
      title="Privacy Policy"
      icon={<div className="w-12 h-12 rounded-xl bg-brand-light-blue text-brand-primary flex items-center justify-center"><Lock size={24} /></div>}
      onClose={onClose}
    >
      <Section title="What we collect" items={[
        'Account details: name, email and your role (tenant or landlord).',
        'Profile details you choose to add: phone number, photo link and "About me".',
        'What you do on MySewa: homes you list or save, bookings, reviews and messages.',
        'For landlords: the address and map pin of each home you list. These are shown to tenants.',
      ]} />
      <Section title="How we keep it safe" items={[
        'Data is stored in a Supabase (PostgreSQL) database.',
        'Passwords are never stored as plain text; they are hashed with bcrypt.',
        'Database rules make sure you only see and change your own data. Landlords only see bookings and messages for their own homes.',
      ]} />
      <Section title="Who we share it with" items={[
        'When you message or book a home, the landlord sees your name so they can reply.',
        'AI Smart Match and SewaBot send only your search preferences or questions to Google Gemini. Your name and email are never sent.',
        'Map search uses OpenStreetMap. "Near me" and "I am at the home now" use your location only in your browser; it is not saved unless you place a home\'s pin.',
        'We do not sell your data or use it for advertising.',
      ]} />
      <Section title="Your choices" items={[
        'Edit your profile or change your password any time in My Account.',
        'Delete your account in My Account. Your login, profile, saved homes and listings are removed; reviews and past bookings stay without your name.',
      ]} />
      <p className="text-xs text-slate-500">{NOTE}</p>
    </InfoDialog>
  );
}

export function TermsDialog({ onClose }: { onClose: () => void }) {
  return (
    <InfoDialog
      title="Terms of Service"
      icon={<div className="w-12 h-12 rounded-xl bg-brand-light-blue text-brand-primary flex items-center justify-center"><FileText size={24} /></div>}
      onClose={onClose}
    >
      <Section title="Your account" items={[
        'Give true details and keep your password private.',
        'One account can be both a tenant and a landlord.',
      ]} />
      <Section title="For tenants" items={[
        'Booking reserves a home for your dates. You pay the first month rent, security deposit and utility deposit to the landlord at move-in.',
        'Some homes have a booking fee, paid when you book and held by MySewa. It is returned to you on your move-in day. If you cancel, it goes to the landlord.',
        'You can cancel in My Rentals before your move-in date. After move-in, talk to the landlord.',
        'You can review a home only after you have stayed there, once per home. Keep reviews honest and polite.',
      ]} />
      <Section title="For landlords" items={[
        'Only list homes you are allowed to rent out, with true details, real photos and a correct map pin.',
        'New listings start as Not verified. MySewa may verify, hide or remove listings that look false or unsafe.',
        'You may set a booking fee of up to one month rent. If you cancel a booking yourself, the tenant gets the fee back.',
        'Respond to tenants and keep bookings you accept, or cancel them early.',
      ]} />
      <Section title="Using MySewa" items={[
        'Be respectful in messages. No spam, scams or abuse.',
        'Never ask for or share passwords, IC numbers or bank details in messages.',
        'AI Smart Match and SewaBot give suggestions that can be wrong. Always check the home yourself.',
      ]} />
      <Section title="What MySewa is not" items={[
        'MySewa does not hold your money, give insurance or give legal advice.',
        'The tenancy agreement is between the tenant and the landlord.',
      ]} />
      <p className="text-xs text-slate-500">{NOTE}</p>
    </InfoDialog>
  );
}
