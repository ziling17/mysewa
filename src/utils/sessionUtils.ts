// src/utils/sessionUtils.ts
// The UI session (name, role) is cached in localStorage for display only.
// Real authentication is the Supabase Auth session; database access is
// enforced by Row Level Security on the server, not by this check.

import { UserSession } from '../types';
import { supabase } from '../lib/supabase';

const SESSION_KEY = 'mysewa_session';

/** True when supabase-js has stored a signed-in auth session in this browser. */
const hasSupabaseAuth = (): boolean =>
    Object.keys(localStorage).some((k) => k.startsWith('sb-') && k.endsWith('-auth-token'));

export const validateSession = (session: UserSession | null): boolean => {
    if (!session) return false;
    if (!session.email || !session.role || !session.name || !session.token) return false;
    return hasSupabaseAuth();
};

export const saveSession = (session: UserSession): void => {
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
};

/** Logs out everywhere: clears the cached UI session and the Supabase session. */
export const clearSession = (): void => {
    localStorage.removeItem(SESSION_KEY);
    try { sessionStorage.removeItem('mysewa_smartmatch'); } catch { /* ignore */ }
    void supabase.auth.signOut();
};
