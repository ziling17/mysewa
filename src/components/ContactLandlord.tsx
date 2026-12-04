/**
 * "Ask the landlord" box on the property detail page.
 * Sends a real inquiry to the property's landlord (stored in the inquiries table).
 */

import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { MessageSquare, Send, CheckCircle, AlertCircle, Loader2, Lock } from 'lucide-react';
import { sendInquiry, countMyInquiries } from '../lib/inquiries';

interface ContactLandlordProps {
  propertyId: string;
  propertyName: string;
  hostName: string;
  isLoggedIn: boolean;
  isOwner: boolean;
  hasLandlord: boolean;
}

const MAX = 1000;
const QUICK_QUESTIONS = ['Is it still available?', 'Can I view the home this week?', 'Are utilities included in the rent?'];

export default function ContactLandlord({ propertyId, propertyName, hostName, isLoggedIn, isOwner, hasLandlord }: ContactLandlordProps) {
  const navigate = useNavigate();
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [alreadySent, setAlreadySent] = useState(0);
  const [conversationId, setConversationId] = useState<string | null>(null);

  useEffect(() => {
    setSent(false);
    setMessage('');
    setError(null);
    if (isLoggedIn && !isOwner) countMyInquiries(propertyId).then(setAlreadySent);
  }, [propertyId, isLoggedIn, isOwner]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSending(true);
    const { ok, error, id } = await sendInquiry(propertyId, message);
    setSending(false);
    if (!ok) return setError(error);
    setConversationId(id ?? null);
    setSent(true);
    setAlreadySent((n) => n + 1);
    setMessage('');
  };

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-3">
      <h3 className="font-bold text-slate-900 flex items-center gap-2">
        <MessageSquare size={18} className="text-blue-600" /> Ask the landlord
      </h3>

      {isOwner ? (
        <p className="text-sm text-slate-500">This is your listing. Messages from tenants appear in Messages.</p>
      ) : !hasLandlord ? (
        <p className="text-sm text-slate-500">This is a sample listing without a landlord account, so messages cannot be sent.</p>
      ) : !isLoggedIn ? (
        <div className="space-y-3">
          <p className="text-sm text-slate-500 flex gap-1.5"><Lock size={15} className="shrink-0 mt-0.5" /> Log in to send {hostName} a message about this home.</p>
          <button
            onClick={() => { sessionStorage.setItem('redirect_after_login', `/property/${propertyId}`); navigate('/login'); }}
            className="w-full h-10 rounded-xl border border-blue-600 text-blue-700 text-sm font-semibold hover:bg-blue-50 cursor-pointer"
          >
            Log in to message
          </button>
        </div>
      ) : sent ? (
        <div className="space-y-3">
          <div className="p-3 rounded-xl text-sm flex gap-2 bg-green-50 text-green-800 border border-green-200">
            <CheckCircle size={16} className="shrink-0 mt-0.5" />
            Message sent. {hostName}'s reply will appear in Messages.
          </div>
          <div className="flex flex-wrap gap-4">
            <button onClick={() => navigate(conversationId ? `/messages?c=${conversationId}` : '/messages')} className="text-sm font-semibold text-blue-700 hover:underline cursor-pointer">Open conversation</button>
            <button onClick={() => setSent(false)} className="text-sm font-semibold text-slate-500 hover:underline cursor-pointer">Send another message</button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSend} className="space-y-3">
          <div className="flex flex-wrap gap-1.5">
            {QUICK_QUESTIONS.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => setMessage((m) => (m ? `${m} ${q}` : q).slice(0, MAX))}
                className="text-xs bg-slate-100 hover:bg-slate-200 text-slate-700 px-2.5 py-1 rounded-full cursor-pointer"
              >
                {q}
              </button>
            ))}
          </div>
          <textarea
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            maxLength={MAX}
            rows={4}
            placeholder={`Hi ${hostName}, I'm interested in ${propertyName}...`}
            aria-label="Message to the landlord"
            className="w-full px-3 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-600 resize-none"
          />
          <div className="flex items-center justify-between text-[11px] text-slate-500">
            <span>{alreadySent > 0 ? `You have sent ${alreadySent} message${alreadySent > 1 ? 's' : ''} about this home.` : 'Your name is shared with the landlord. Replies appear in Messages.'}</span>
            <span>{message.length}/{MAX}</span>
          </div>
          {error && (
            <div className="p-3 rounded-xl text-sm flex gap-2 bg-red-50 text-red-700 border border-red-200">
              <AlertCircle size={16} className="shrink-0 mt-0.5" /> {error}
            </div>
          )}
          <button
            type="submit"
            disabled={sending || !message.trim()}
            className="w-full h-10 rounded-xl bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer flex items-center justify-center gap-2"
          >
            {sending ? <><Loader2 size={16} className="animate-spin" /> Sending...</> : <><Send size={16} /> Send message</>}
          </button>
        </form>
      )}
    </div>
  );
}
