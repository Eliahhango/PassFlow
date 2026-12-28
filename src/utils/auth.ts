export interface UserAccount {
  id: string;
  name: string;
  email: string;
  organization?: string;
  passwordHash: string;
  createdAt: string;
}

export interface AuthSession {
  userId: string;
  name: string;
  email: string;
  organization?: string;
  signedInAt: string;
}

const USERS_KEY = 'passflow_users_v1';
const SESSION_KEY = 'passflow_session_v1';
export const DEMO_USER_ID = 'usr_demo_planner';

function hashPasswordSync(password: string, salt: string): string {
  // Deterministic salted hash for client-side multi-user isolation
  const input = `${salt}::${password}`;
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

function getDemoAccount(): UserAccount {
  return {
    id: DEMO_USER_ID,
    name: 'Demo Organizer',
    email: 'demo@passflow.app',
    organization: 'PassFlow Demo Trips',
    passwordHash: hashPasswordSync('passflow123', 'demo@passflow.app'),
    createdAt: '2026-01-01T00:00:00.000Z',
  };
}

export function loadUsers(): UserAccount[] {
  try {
    const raw = localStorage.getItem(USERS_KEY);
    const demo = getDemoAccount();
    if (!raw) {
      localStorage.setItem(USERS_KEY, JSON.stringify([demo]));
      return [demo];
    }
    const parsed = JSON.parse(raw) as UserAccount[];
    if (!Array.isArray(parsed)) return [demo];
    if (!parsed.some((u) => u.id === DEMO_USER_ID)) {
      const updated = [demo, ...parsed];
      localStorage.setItem(USERS_KEY, JSON.stringify(updated));
      return updated;
    }
    return parsed;
  } catch {
    return [getDemoAccount()];
  }
}

function saveUsers(users: UserAccount[]): void {
  try {
    localStorage.setItem(USERS_KEY, JSON.stringify(users));
  } catch {
    // Ignore storage quota errors
  }
}

export function getActiveSession(): AuthSession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthSession;
    if (!parsed || !parsed.userId || !parsed.email) return null;
    return parsed;
  } catch {
    return null;
  }
}

function setActiveSession(session: AuthSession | null): void {
  try {
    if (!session) {
      localStorage.removeItem(SESSION_KEY);
    } else {
      localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    }
  } catch {
    // Ignore storage errors
  }
}

export function registerUser(input: {
  name: string;
  email: string;
  organization?: string;
  password: string;
}): { ok: true; session: AuthSession } | { ok: false; error: string } {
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

  const users = loadUsers();
  if (users.some((u) => u.email.toLowerCase() === cleanEmail)) {
    return {
      ok: false,
      error: 'An account with this email already exists. Please sign in instead.',
    };
  }

  const newUser: UserAccount = {
    id: `usr_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    name: cleanName,
    email: cleanEmail,
    organization: cleanOrg,
    passwordHash: hashPasswordSync(input.password, cleanEmail),
    createdAt: new Date().toISOString(),
  };

  saveUsers([...users, newUser]);

  const session: AuthSession = {
    userId: newUser.id,
    name: newUser.name,
    email: newUser.email,
    organization: newUser.organization,
    signedInAt: new Date().toISOString(),
  };
  setActiveSession(session);
  return { ok: true, session };
}

export function loginUser(input: {
  email: string;
  password: string;
}): { ok: true; session: AuthSession } | { ok: false; error: string } {
  const cleanEmail = input.email.trim().toLowerCase();
  if (!cleanEmail || !input.password) {
    return { ok: false, error: 'Please enter both your email and password.' };
  }

  const users = loadUsers();
  const match = users.find((u) => u.email.toLowerCase() === cleanEmail);
  if (!match) {
    return { ok: false, error: 'No account found with that email address.' };
  }

  const expectedHash = hashPasswordSync(input.password, cleanEmail);
  if (match.passwordHash !== expectedHash) {
    return { ok: false, error: 'Incorrect password. Please try again.' };
  }

  const session: AuthSession = {
    userId: match.id,
    name: match.name,
    email: match.email,
    organization: match.organization,
    signedInAt: new Date().toISOString(),
  };
  setActiveSession(session);
  return { ok: true, session };
}

export function loginWithGoogleAccount(input: {
  email: string;
  name: string;
}): AuthSession {
  const cleanEmail = input.email.trim().toLowerCase();
  const cleanName = input.name.trim() || cleanEmail.split('@')[0] || 'Google User';
  const users = loadUsers();
  let match = users.find((u) => u.email.toLowerCase() === cleanEmail);

  if (!match) {
    match = {
      id: `usr_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
      name: cleanName,
      email: cleanEmail,
      passwordHash: hashPasswordSync(`google-oauth::${cleanEmail}`, cleanEmail),
      createdAt: new Date().toISOString(),
    };
    saveUsers([...users, match]);
  }

  const session: AuthSession = {
    userId: match.id,
    name: match.name,
    email: match.email,
    organization: match.organization,
    signedInAt: new Date().toISOString(),
  };
  setActiveSession(session);
  return session;
}

export function logoutUser(): void {
  setActiveSession(null);
}
