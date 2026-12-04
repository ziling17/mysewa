/**
 * SewaBot: floating help chat, answered by Gemini through /api/chat.
 * The API key stays on the server; only the question and the last few
 * messages are sent (no name or email).
 */

import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { MessageSquare, X, Send, Loader2, Home, RotateCcw, Sparkles } from 'lucide-react';
import { supabase } from '../lib/supabase';

interface SupportChatProps {
  /** Kept for older callers; homes now open directly. */
  onSuggestPropertyByName?: (name: string) => void;
}

interface Home { id: string; name: string; city: string; rent: number }
interface Msg { id: string; role: 'user' | 'assistant'; text: string; homes?: Home[]; error?: boolean; time: Date }

const WELCOME: Msg = {
  id: 'welcome',
  role: 'assistant',
  text: 'Hi! I am SewaBot. Ask me how MySewa works, or tell me what kind of home you want and I will suggest some.',
  time: new Date(),
};
const QUICK = ['How do I book a home?', 'What is the Stability Score?', 'Homes near public transport', 'How do I become a landlord?'];
const MAX_LEN = 500;
const formatRM = (n: number) => new Intl.NumberFormat('en-MY', { style: 'currency', currency: 'MYR', maximumFractionDigits: 0 }).format(n);

export const SupportChat: React.FC<SupportChatProps> = () => {
  const navigate = useNavigate();
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<Msg[]>([WELCOME]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages, isOpen, busy]);
  useEffect(() => { if (isOpen) inputRef.current?.focus(); }, [isOpen]);

  const send = async (raw: string) => {
    const text = raw.trim().slice(0, MAX_LEN);
    if (!text || busy) return;
    const history = messages
      .filter((m) => m.id !== 'welcome' && !m.error)
      .slice(-10)
      .map((m) => ({ role: m.role, text: m.text.slice(0, 1500) }));
    setMessages((prev) => [...prev, { id: `u-${Date.now()}`, role: 'user', text, time: new Date() }]);
    setInput('');
    setBusy(true);

    let reply: Msg;
    try {
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;
      if (!token) throw new Error('Please log in again to chat with SewaBot.');
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ message: text, history }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'SewaBot is not available right now. Please try again.');
      reply = { id: `a-${Date.now()}`, role: 'assistant', text: body.reply, homes: body.homes ?? [], time: new Date() };
    } catch (err) {
      const msg = err instanceof Error && err.message !== 'Failed to fetch' ? err.message : 'No connection. Please try again.';
      reply = { id: `e-${Date.now()}`, role: 'assistant', text: msg, error: true, time: new Date() };
    }
    setMessages((prev) => [...prev, reply]);
    setBusy(false);
  };

  return (
    <div className="fixed bottom-6 right-6 z-50 flex flex-col items-end font-sans">
      {isOpen && (
        <div role="dialog" aria-label="SewaBot chat"
          className="bg-white rounded-2xl overflow-hidden shadow-2xl w-[calc(100vw-3rem)] max-w-[380px] h-[min(560px,75vh)] flex flex-col border border-slate-200 mb-4">
          {/* Header */}
          <div className="bg-blue-600 px-4 py-3 text-white flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="h-9 w-9 rounded-full bg-white/15 flex items-center justify-center"><Sparkles size={18} /></div>
              <div>
                <h4 className="font-bold text-sm">SewaBot</h4>
                <p className="text-xs text-blue-100">AI help · answers can be wrong</p>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button onClick={() => setMessages([WELCOME])} title="New chat" aria-label="New chat" className="p-2 rounded-full hover:bg-white/10 cursor-pointer"><RotateCcw size={16} /></button>
              <button onClick={() => setIsOpen(false)} title="Close" aria-label="Close chat" className="p-2 rounded-full hover:bg-white/10 cursor-pointer"><X size={18} /></button>
            </div>
          </div>

          {/* Messages */}
          <div className="flex-grow p-4 overflow-y-auto space-y-3 bg-slate-50" aria-live="polite">
            {messages.map((m) => (
              <div key={m.id} className={`flex flex-col max-w-[85%] ${m.role === 'user' ? 'ml-auto items-end' : 'mr-auto items-start'}`}>
                <div className={`px-3.5 py-2.5 rounded-2xl text-sm leading-relaxed whitespace-pre-line ${
                  m.role === 'user' ? 'bg-blue-600 text-white rounded-br-md'
                    : m.error ? 'bg-red-50 text-red-700 border border-red-200 rounded-bl-md'
                    : 'bg-white text-slate-800 border border-slate-200 rounded-bl-md'}`}>
                  {m.text}
                </div>
                {m.homes && m.homes.length > 0 && (
                  <div className="mt-2 w-full space-y-1.5">
                    {m.homes.map((h) => (
                      <button key={h.id} onClick={() => { setIsOpen(false); navigate(`/property/${h.id}`); }}
                        className="w-full text-left bg-white border border-slate-200 hover:border-blue-300 rounded-xl px-3 py-2 flex items-center gap-2 cursor-pointer">
                        <Home size={15} className="text-blue-600 shrink-0" />
                        <span className="flex-1 min-w-0">
                          <span className="block text-sm font-semibold truncate">{h.name}</span>
                          <span className="block text-xs text-slate-500">{h.city} · {formatRM(h.rent)}/month</span>
                        </span>
                      </button>
                    ))}
                  </div>
                )}
                <span className="text-[11px] text-slate-500 mt-1">{m.time.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
              </div>
            ))}
            {busy && (
              <div className="mr-auto bg-white border border-slate-200 rounded-2xl rounded-bl-md px-3.5 py-2.5 text-sm text-slate-500 flex items-center gap-2">
                <Loader2 size={14} className="animate-spin" /> SewaBot is typing...
              </div>
            )}
            <div ref={endRef} />
          </div>

          {/* Quick questions: only before the first question */}
          {messages.length === 1 && (
            <div className="px-3 pt-3 bg-white flex flex-wrap gap-1.5">
              {QUICK.map((q) => (
                <button key={q} type="button" onClick={() => send(q)}
                  className="text-xs font-medium px-3 py-1.5 rounded-full bg-slate-100 text-slate-700 hover:bg-blue-50 hover:text-blue-700 cursor-pointer">{q}</button>
              ))}
            </div>
          )}

          {/* Input */}
          <form onSubmit={(e) => { e.preventDefault(); send(input); }} className="p-3 bg-white border-t border-slate-100 flex gap-2">
            <input ref={inputRef} type="text" value={input} maxLength={MAX_LEN} onChange={(e) => setInput(e.target.value)}
              placeholder="Ask SewaBot anything about renting..." aria-label="Your question"
              className="flex-grow h-10 px-3 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white" />
            <button type="submit" disabled={busy || !input.trim()} aria-label="Send"
              className="h-10 w-10 bg-blue-600 hover:bg-blue-700 text-white rounded-xl flex items-center justify-center disabled:opacity-40 cursor-pointer">
              <Send size={16} />
            </button>
          </form>
        </div>
      )}

      <button onClick={() => setIsOpen(!isOpen)} aria-label={isOpen ? 'Close SewaBot' : 'Open SewaBot'} title="Chat with SewaBot"
        className="h-14 w-14 rounded-full bg-blue-600 hover:bg-blue-700 text-white flex items-center justify-center shadow-xl transition-transform hover:scale-105 cursor-pointer">
        {isOpen ? <X size={24} /> : <MessageSquare size={24} />}
      </button>
    </div>
  );
};
