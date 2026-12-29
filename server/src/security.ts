import crypto from 'node:crypto';

export const MIN_PASSWORD_LENGTH = 12;
export const MAX_PASSWORD_LENGTH = 128;

export function passwordPolicyError(password: string): string | null {
  if (password.length < MIN_PASSWORD_LENGTH || password.length > MAX_PASSWORD_LENGTH) {
    return `Password must be between ${MIN_PASSWORD_LENGTH} and ${MAX_PASSWORD_LENGTH} characters.`;
  }
  return null;
}

export class BreachCheckUnavailableError extends Error {
  constructor() {
    super('Password breach check is temporarily unavailable.');
    this.name = 'BreachCheckUnavailableError';
  }
}

export async function isBreachedPassword(password: string): Promise<boolean> {
  const digest = crypto.createHash('sha1').update(password).digest('hex').toUpperCase();
  const prefix = digest.slice(0, 5);
  const suffix = digest.slice(5);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);
  try {
    const res = await fetch(`https://api.pwnedpasswords.com/range/${prefix}`, {
      headers: { 'Add-Padding': 'true', 'User-Agent': 'PassFlow-Password-Check' },
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new BreachCheckUnavailableError();
    }
    const body = await res.text();
    for (const line of body.split('\n')) {
      const [hashSuffix, count] = line.trim().split(':');
      if (hashSuffix && hashSuffix.toUpperCase() === suffix) {
        return Number(count ?? 0) > 0;
      }
    }
    return false;
  } catch (err) {
    if (err instanceof BreachCheckUnavailableError) throw err;
    throw new BreachCheckUnavailableError();
  } finally {
    clearTimeout(timer);
  }
}

export const BREACHED_PASSWORD_ERROR =
  'This password has appeared in a known data breach. Please choose a different password.';

export const BREACH_CHECK_UNAVAILABLE_ERROR =
  'We could not verify your password right now. Please try again in a moment.';
