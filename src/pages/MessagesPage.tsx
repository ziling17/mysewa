/**
 * Messages (/messages) — conversations between tenants and landlords.
 * Left: list of conversations. Right: the chat. Signed-in users only.
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Send, Loader2, MessageSquare, Home as HomeIcon, AlertCircle } from 'lucide-react';
import Header from '../components/Header';
import Footer from '../components/Footer';
import { validateSession } from '../utils/sessionUtils';
import { UserSession } from '../types';
import {
  listConversations, getThread, sendReply, markConversationRead, notifyMessagesChanged,
  ConversationSummary, Thread,
} from '../lib/messages';

const MAX = 1000;

function shortTime(iso: string): string {
  const d = new Date(iso);
  const today = new Date();
  if (d.toDateString() === today.toDateString()) return d.toLocaleTimeString('en-MY', { hour: 'numeric', minute: '2-digit' });
  return d.toLocaleDateString('en-MY', { day: 'numeric', month: 'short' });
}

export default function MessagesPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const activeId = params.get('c');

  const [session] = useState<UserSession | null>(() => {
    try {
      const saved = localStorage.getItem('mysewa_session');
      const parsed = saved ? (JSON.parse(saved) as UserSession) : null;
      return validateSession(parsed) ? parsed : null;
    } catch {
      return null;
    }
  });

  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [thread, setThread] = useState<Thread | null>(null);
  const [loadingThread, setLoadingThread] = useState(false);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!session) {
      sessionStorage.setItem('redirect_after_login', '/messages');
      navigate('/login', { replace: true });
    }
  }, [session, navigate]);

  const refreshList = useCallback(async () => {
    setConversations(await listConversations());
    setLoadingList(false);
  }, []);

  const loadThread = useCallback(async (id: string, quiet = false) => {
    if (!quiet) setLoadingThread(true);
    const t = await getThread(id);
    setThread(t);
    setLoadingThread(false);
    if (t?.summary.unread) {
      await markConversationRead(id);
      setConversations((list) => list.map((c) => (c.id === id ? { ...c, unread: false } : c)));
    }
  }, []);

  useEffect(() => { if (session) refreshList(); }, [session, refreshList]);

  useEffect(() => {
    setError(null);
    setDraft('');
    if (activeId && session) loadThread(activeId);
    else setThread(null);
  }, [activeId, session, loadThread]);

  // Check for new messages every 15 seconds while the page is open
  useEffect(() => {
    if (!session) return;
    const timer = setInterval(() => {
      refreshList();
      if (activeId) loadThread(activeId, true);
    }, 15000);
    return () => clearInterval(timer);
  }, [session, activeId, refreshList, loadThread]);

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [thread?.lines.length]);

  if (!session) return null;

  const handleSend = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!activeId || !draft.trim() || sending) return;
    setError(null);
    setSending(true);
    const { ok, error } = await sendReply(activeId, draft);
    setSending(false);
    if (!ok) return setError(error);
    setDraft('');
    await loadThread(activeId, true);
    refreshList();
    notifyMessagesChanged();
  };

  const showList = !activeId; // on phones, show either the list or the chat

  return (
    <div className="min-h-screen bg-surface font-sans text-on-surface flex flex-col">
      <Header onNavigate={() => navigate('/home')} activeSection="" userProfile={{ name: session.name, score: 0, role: session.role }} showRegister={false} />

      <main className="flex-grow w-full max-w-6xl mx-auto px-4 md:px-6 py-8">
        <h1 className="text-3xl font-extrabold tracking-tight mb-6">Messages</h1>

        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden grid md:grid-cols-[320px_1fr] h-[70vh] min-h-[480px]">
          {/* Conversation list */}
          <aside className={`border-r border-slate-100 overflow-y-auto ${showList ? 'block' : 'hidden md:block'}`}>
            {loadingList ? (
              <div className="p-6 text-sm text-slate-500 flex items-center gap-2"><Loader2 size={16} className="animate-spin" /> Loading...</div>
            ) : conversations.length === 0 ? (
              <div className="p-6 text-sm text-slate-500 space-y-3 text-center">
                <MessageSquare size={28} className="mx-auto text-slate-300" />
                <p>No messages yet.</p>
                <p className="text-xs">Open a home and press <b>Ask the landlord</b> to start a conversation.</p>
              </div>
            ) : (
              <ul>
                {conversations.map((c) => (
                  <li key={c.id}>
                    <button
                      onClick={() => setParams({ c: c.id })}
                      className={`w-full text-left px-4 py-3.5 border-b border-slate-50 flex gap-3 hover:bg-slate-50 cursor-pointer ${activeId === c.id ? 'bg-brand-light-blue' : ''}`}
                    >
                      <div className={`w-10 h-10 rounded-full flex items-center justify-center text-sm font-bold shrink-0 ${c.unread ? 'bg-brand-primary text-white' : 'bg-slate-100 text-slate-500'}`}>
                        {c.otherName.charAt(0).toUpperCase()}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline gap-2">
                          <span className={`text-sm truncate ${c.unread ? 'font-bold' : 'font-semibold text-slate-700'}`}>{c.otherName}</span>
                          <span className="text-[11px] text-slate-500 ml-auto shrink-0">{shortTime(c.lastAt)}</span>
                        </div>
                        <p className="text-xs text-brand-primary truncate">
                          {c.myRole === 'landlord' ? 'Your listing: ' : ''}{c.propertyName}
                        </p>
                        <p className={`text-xs truncate ${c.unread ? 'text-slate-800 font-semibold' : 'text-slate-500'}`}>{c.lastText}</p>
                      </div>
                      {c.unread && <span className="w-2.5 h-2.5 rounded-full bg-red-500 mt-1.5 shrink-0" aria-label="Unread" />}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </aside>

          {/* Chat */}
          <section className={`flex flex-col min-h-0 ${showList ? 'hidden md:flex' : 'flex'}`}>
            {!activeId ? (
              <div className="flex-1 flex items-center justify-center text-sm text-slate-500">Choose a conversation</div>
            ) : loadingThread && !thread ? (
              <div className="flex-1 flex items-center justify-center text-sm text-slate-500 gap-2"><Loader2 size={16} className="animate-spin" /> Loading...</div>
            ) : !thread ? (
              <div className="flex-1 flex items-center justify-center text-sm text-slate-500">This conversation is not available.</div>
            ) : (
              <>
                <div className="px-4 py-3 border-b border-slate-100 flex items-center gap-3">
                  <button onClick={() => setParams({})} className="md:hidden p-1 -ml-1 text-slate-500 cursor-pointer" aria-label="Back to conversations"><ArrowLeft size={20} /></button>
                  <div className="min-w-0 flex-1">
                    <p className="font-bold truncate">{thread.summary.otherName}</p>
                    <p className="text-xs text-slate-500 truncate">
                      {thread.summary.myRole === 'landlord' ? 'Tenant asking about ' : 'Landlord of '}{thread.summary.propertyName}
                    </p>
                  </div>
                  <button
                    onClick={() => navigate(`/property/${thread.summary.propertyId}`)}
                    className="flex items-center gap-1.5 text-xs font-semibold text-brand-primary border border-slate-200 rounded-lg px-3 h-8 hover:bg-slate-50 cursor-pointer shrink-0"
                  >
                    <HomeIcon size={14} /> View home
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3 bg-slate-50/60">
                  {thread.lines.map((m) => (
                    <div key={m.id} className={`flex ${m.mine ? 'justify-end' : 'justify-start'}`}>
                      <div className={`max-w-[75%] rounded-2xl px-4 py-2.5 text-sm shadow-sm ${m.mine ? 'bg-brand-primary text-white rounded-br-md' : 'bg-white text-slate-800 border border-slate-100 rounded-bl-md'}`}>
                        <p className="whitespace-pre-line break-words">{m.body}</p>
                        <p className={`text-[10px] mt-1 text-right ${m.mine ? 'text-white/70' : 'text-slate-500'}`}>{shortTime(m.at)}</p>
                      </div>
                    </div>
                  ))}
                  <div ref={bottomRef} />
                </div>

                <form onSubmit={handleSend} className="border-t border-slate-100 p-3 space-y-2">
                  {error && (
                    <div className="p-2.5 rounded-lg text-xs flex gap-2 bg-red-50 text-red-700 border border-red-200">
                      <AlertCircle size={14} className="shrink-0 mt-0.5" /> {error}
                    </div>
                  )}
                  <div className="flex items-end gap-2">
                    <textarea
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend(); } }}
                      maxLength={MAX}
                      rows={1}
                      placeholder="Write a message... (Enter to send, Shift+Enter for a new line)"
                      aria-label="Message"
                      className="flex-1 resize-none max-h-32 px-4 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-brand-primary"
                    />
                    <button
                      type="submit"
                      disabled={sending || !draft.trim()}
                      aria-label="Send"
                      className="h-10 w-10 rounded-xl bg-brand-primary text-white flex items-center justify-center disabled:opacity-40 cursor-pointer shrink-0"
                    >
                      {sending ? <Loader2 size={18} className="animate-spin" /> : <Send size={18} />}
                    </button>
                  </div>
                  {draft.length > MAX * 0.8 && <p className="text-[11px] text-slate-500 text-right">{draft.length}/{MAX}</p>}
                </form>
              </>
            )}
          </section>
        </div>
      </main>

      <Footer />
    </div>
  );
}
