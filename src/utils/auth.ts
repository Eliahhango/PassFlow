import { apiFetch, getAuthToken, setAuthToken } from '../lib/api';

export interface AuthSession {
  userId: string;
  name: string;
  email: string;
  organization?: string;
}

type AuthListener = (session: AuthSession | null) => void;
const listeners = new Set<AuthListener>();

function notify(session: AuthSession | null): void {
  listeners.forEach((cb) => cb(session));
}

export async function getActiveSession(): Promise<AuthSession | null> {
  const token = getAuthToken();
  if (!token) return null;
  try {
    const res = await apiFetch<{ user: AuthSession }>('/api/auth/me');
    return res.user;
  } catch {
    setAuthToken(null);
    return null;
  }
}

export function onAuthChange(callback: AuthListener): () => void {
  listeners.add(callback);
  return () => listeners.delete(callback);
}

export async function registerUser(input: {
  name: string;
  email: string;
  organization?: string;
  password: string;
}): Promise<
  | { ok: true; session: AuthSession; needsConfirmation?: false }
  | { ok: true; needsConfirmation: true; email: string }
  | { ok: false; error: string }
> {
  const cleanName = input.name.trim();
  const cleanEmail = input.email.trim().toLowerCase();
  const cleanOrg = input.organization?.trim() || undefined;

  if (!cleanName) return { ok: false, error: 'Please enter your full name.' };
  if (!cleanEmail || !cleanEmail.includes('@')) {
    return { ok: false, error: 'Please enter a valid email address.' };
  }
  if (input.password.length < 6) {
    return { ok: false, error: 'Password must be at least 6 characters long.' };
  }

  try {
    const res = await apiFetch<{ token: string; user: AuthSession }>('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify({
        name: cleanName,
        email: cleanEmail,
        organization: cleanOrg,
        password: input.password,
      }),
    });
    setAuthToken(res.token);
    notify(res.user);
    return { ok: true, session: res.user };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Could not create your account.',
    };
  }
}

export async function loginUser(input: {
  email: string;
  password: string;
}): Promise<{ ok: true; session: AuthSession } | { ok: false; error: string }> {
  const cleanEmail = input.email.trim().toLowerCase();
  if (!cleanEmail || !input.password) {
    return { ok: false, error: 'Please enter both your email and password.' };
  }

  try {
    const res = await apiFetch<{ token: string; user: AuthSession }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: cleanEmail, password: input.password }),
    });
    setAuthToken(res.token);
    notify(res.user);
    return { ok: true, session: res.user };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Invalid email or password.',
    };
  }
}

export async function loginWithGoogleAccount(input: {
  email: string;
  name: string;
}): Promise<{ ok: true; session: AuthSession } | { ok: false; error: string }> {
  try {
    const res = await apiFetch<{ token: string; user: AuthSession }>('/api/auth/google', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    setAuthToken(res.token);
    notify(res.user);
    return { ok: true, session: res.user };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Could not sign in with Google.',
    };
  }
}

export async function logoutUser(): Promise<void> {
  setAuthToken(null);
  notify(null);
}
