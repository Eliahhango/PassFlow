import type { User } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';

export interface AuthSession {
  userId: string;
  name: string;
  email: string;
  organization?: string;
}

function mapSupabaseUser(user: User | null): AuthSession | null {
  if (!user || !user.email) return null;
  const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
  const name =
    (typeof meta.full_name === 'string' && meta.full_name.trim()) ||
    (typeof meta.name === 'string' && meta.name.trim()) ||
    user.email.split('@')[0];
  const organization =
    typeof meta.organization === 'string' && meta.organization.trim()
      ? meta.organization.trim()
      : undefined;

  return {
    userId: user.id,
    name,
    email: user.email,
    organization,
  };
}

export async function getActiveSession(): Promise<AuthSession | null> {
  const { data } = await supabase.auth.getSession();
  return mapSupabaseUser(data.session?.user ?? null);
}

export function onAuthChange(callback: (session: AuthSession | null) => void): () => void {
  const { data } = supabase.auth.onAuthStateChange((_event, session) => {
    callback(mapSupabaseUser(session?.user ?? null));
  });
  return () => data.subscription.unsubscribe();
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

  const { data, error } = await supabase.auth.signUp({
    email: cleanEmail,
    password: input.password,
    options: {
      data: {
        full_name: cleanName,
        organization: cleanOrg ?? '',
      },
      emailRedirectTo: `${window.location.origin}/app`,
    },
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  if (!data.session || !data.user) {
    return { ok: true, needsConfirmation: true, email: cleanEmail };
  }

  const session = mapSupabaseUser(data.user);
  if (!session) {
    return { ok: false, error: 'Could not start your session. Please try signing in.' };
  }
  return { ok: true, session };
}

export async function loginUser(input: {
  email: string;
  password: string;
}): Promise<{ ok: true; session: AuthSession } | { ok: false; error: string }> {
  const cleanEmail = input.email.trim().toLowerCase();
  if (!cleanEmail || !input.password) {
    return { ok: false, error: 'Please enter both your email and password.' };
  }

  const { data, error } = await supabase.auth.signInWithPassword({
    email: cleanEmail,
    password: input.password,
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  const session = mapSupabaseUser(data.user);
  if (!session) {
    return { ok: false, error: 'Could not load your account details. Please try again.' };
  }
  return { ok: true, session };
}

export async function loginWithGoogle(): Promise<{ ok: true } | { ok: false; error: string }> {
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: `${window.location.origin}/app`,
    },
  });
  if (error) {
    return { ok: false, error: error.message };
  }
  return { ok: true };
}

export async function logoutUser(): Promise<void> {
  await supabase.auth.signOut();
}
