import crypto from 'node:crypto';

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const STEP_SECONDS = 30;
const DIGITS = 6;
const MODULO = 10 ** DIGITS;

export function generateMfaSecret(): string {
  const bytes = crypto.randomBytes(20);
  let bits = 0;
  let value = 0;
  let output = '';
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

function base32Decode(input: string): Buffer {
  const clean = input.toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const ch of clean) {
    const idx = BASE32_ALPHABET.indexOf(ch);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

export function totpAt(secret: string, step: number): string {
  const key = base32Decode(secret);
  if (key.length === 0) return '';
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step), 0);
  const hmac = crypto.createHmac('sha1', key).update(counter).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const code =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(code % MODULO).padStart(DIGITS, '0');
}

export function verifyTotp(
  secret: string,
  token: string,
  lastUsedStep?: number | null,
  nowMs: number = Date.now()
): { valid: boolean; step?: number } {
  const normalized = String(token ?? '').replace(/\s+/g, '');
  if (!secret || !/^\d{6}$/.test(normalized)) return { valid: false };
  const currentStep = Math.floor(nowMs / 1000 / STEP_SECONDS);
  const candidates: number[] = [];
  for (const delta of [0, -1, 1]) {
    const step = currentStep + delta;
    if (lastUsedStep != null && step <= lastUsedStep) continue;
    candidates.push(step);
  }
  const provided = Buffer.from(normalized, 'utf8');
  for (const step of candidates) {
    const expected = totpAt(secret, step);
    if (!expected) continue;
    const expectedBuf = Buffer.from(expected, 'utf8');
    if (
      provided.length === expectedBuf.length &&
      crypto.timingSafeEqual(provided, expectedBuf)
    ) {
      return { valid: true, step };
    }
  }
  return { valid: false };
}

export function buildOtpAuthUrl(email: string, secret: string, issuer = 'PassFlow'): string {
  return `otpauth://totp/${encodeURIComponent(issuer)}:${encodeURIComponent(email)}?secret=${secret}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=${DIGITS}&period=${STEP_SECONDS}`;
}
