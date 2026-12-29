import { ApiError, apiFetch, getAuthToken, setAuthToken } from '../lib/api';

export const MIN_PASSWORD_LENGTH = 12;

export interface AuthSession {
  userId: string;
  name: string;
  email: string;
  organization?: string;
  mfaEnabled?: boolean;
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
  | { ok: true; needsConfirmation: true; email: string; message: string }
  | { ok: false; error: string }
> {
  const cleanName = input.name.trim();
  const cleanEmail = input.email.trim().toLowerCase();
  const cleanOrg = input.organization?.trim() || undefined;

  if (!cleanName) return { ok: false, error: 'Please enter your full name.' };
  if (!cleanEmail || !cleanEmail.includes('@')) {
    return { ok: false, error: 'Please enter a valid email address.' };
  }
  if (input.password.length < MIN_PASSWORD_LENGTH) {
    return {
      ok: false,
      error: `Password must be at least ${MIN_PASSWORD_LENGTH} characters long.`,
    };
  }

  try {
    const res = await apiFetch<{ token?: string; user?: AuthSession; message?: string }>(
      '/api/auth/signup',
      {
        method: 'POST',
        body: JSON.stringify({
          name: cleanName,
          email: cleanEmail,
          organization: cleanOrg,
          password: input.password,
        }),
      }
    );
    if (!res.token || !res.user) {
      return {
        ok: true,
        needsConfirmation: true,
        email: cleanEmail,
        message:
          res.message ||
          'If this email is available, your account has been created. Please sign in with your details.',
      };
    }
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
  totp?: string;
}): Promise<
  { ok: true; session: AuthSession } | { ok: false; error: string; mfaRequired?: boolean }
> {
  const cleanEmail = input.email.trim().toLowerCase();
  if (!cleanEmail || !input.password) {
    return { ok: false, error: 'Please enter both your email and password.' };
  }

  try {
    const res = await apiFetch<{ token: string; user: AuthSession }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        email: cleanEmail,
        password: input.password,
        ...(input.totp ? { totp: input.totp } : {}),
      }),
    });
    setAuthToken(res.token);
    notify(res.user);
    return { ok: true, session: res.user };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Invalid email or password.',
      mfaRequired: err instanceof ApiError && err.data.mfaRequired === true,
    };
  }
}

export async function setupMfa(
  password: string
): Promise<{ ok: true; secret: string; otpauthUrl: string } | { ok: false; error: string }> {
  try {
    const res = await apiFetch<{ secret: string; otpauthUrl: string }>('/api/auth/mfa/setup', {
      method: 'POST',
      body: JSON.stringify({ password }),
    });
    return { ok: true, secret: res.secret, otpauthUrl: res.otpauthUrl };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Could not start two-factor setup.',
    };
  }
}

export async function enableMfa(
  code: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    await apiFetch<{ ok: boolean }>('/api/auth/mfa/enable', {
      method: 'POST',
      body: JSON.stringify({ code }),
    });
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Could not enable two-factor authentication.',
    };
  }
}

export async function disableMfa(input: {
  password: string;
  code: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    await apiFetch<{ ok: boolean }>('/api/auth/mfa/disable', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Could not disable two-factor authentication.',
    };
  }
}

export async function changePassword(input: {
  currentPassword: string;
  newPassword: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const res = await apiFetch<{ ok: boolean; token: string }>('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    if (res.token) setAuthToken(res.token);
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Could not update password.',
    };
  }
}

export async function requestPasswordReset(
  email: string
): Promise<{ ok: true; message: string } | { ok: false; error: string }> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes('@')) {
    return { ok: false, error: 'Please enter a valid email address.' };
  }
  try {
    const res = await apiFetch<{ ok: boolean; message: string }>('/api/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email: cleanEmail }),
    });
    return {
      ok: true,
      message:
        res.message || "If an account exists for that email, we've sent a password reset link.",
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Could not send reset link right now.',
    };
  }
}

export async function confirmPasswordReset(input: {
  token: string;
  newPassword: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!input.token.trim()) {
    return { ok: false, error: 'Reset token is missing or invalid.' };
  }
  if (input.newPassword.length < MIN_PASSWORD_LENGTH) {
    return {
      ok: false,
      error: `Password must be at least ${MIN_PASSWORD_LENGTH} characters long.`,
    };
  }
  try {
    await apiFetch<{ ok: boolean }>('/api/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ token: input.token.trim(), newPassword: input.newPassword }),
    });
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Could not reset password.',
    };
  }
}

export async function loginWithGoogleIdToken(
  idToken: string
): Promise<{ ok: true; session: AuthSession } | { ok: false; error: string }> {
  try {
    const res = await apiFetch<{ token: string; user: AuthSession }>('/api/auth/google', {
      method: 'POST',
      body: JSON.stringify({ idToken }),
    });
    setAuthToken(res.token);
    notify(res.user);
    return { ok: true, session: res.user };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Google sign-in failed. Please try again.',
    };
  }
}

export async function logoutUser(): Promise<void> {
  try {
    if (getAuthToken()) {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    }
  } catch {
    // Local sign-out still completes even if the server is unreachable.
  }
  setAuthToken(null);
  try {
    const keysToClear: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith('passflow_offline_queue_v1_')) keysToClear.push(key);
    }
    keysToClear.forEach((key) => localStorage.removeItem(key));
  } catch {
    // Ignore storage errors during sign-out.
  }
  notify(null);
}
