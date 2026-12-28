import type { SharedTicketData } from '../types';

// Compact synchronous SHA-256 + HMAC-SHA256 for tamper-evident QR payloads
// Works reliably across https, localhost, and http LAN mobile testing.

const K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function rotr(x: number, n: number): number {
  return (x >>> n) | (x << (32 - n));
}

function sha256Bytes(data: Uint8Array): Uint8Array {
  const h = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ]);

  const bitLen = data.length * 8;
  const paddedLen = Math.ceil((data.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(data);
  padded[data.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);

  const w = new Uint32Array(64);
  for (let i = 0; i < paddedLen; i += 64) {
    for (let t = 0; t < 16; t++) {
      w[t] = view.getUint32(i + t * 4, false);
    }
    for (let t = 16; t < 64; t++) {
      const s0 = rotr(w[t - 15], 7) ^ rotr(w[t - 15], 18) ^ (w[t - 15] >>> 3);
      const s1 = rotr(w[t - 2], 17) ^ rotr(w[t - 2], 19) ^ (w[t - 2] >>> 10);
      w[t] = (w[t - 16] + s0 + w[t - 7] + s1) >>> 0;
    }

    let [a, b, c, d, e, f, g, hh] = h;
    for (let t = 0; t < 64; t++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (hh + S1 + ch + K[t] + w[t]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      hh = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h[0] = (h[0] + a) >>> 0;
    h[1] = (h[1] + b) >>> 0;
    h[2] = (h[2] + c) >>> 0;
    h[3] = (h[3] + d) >>> 0;
    h[4] = (h[4] + e) >>> 0;
    h[5] = (h[5] + f) >>> 0;
    h[6] = (h[6] + g) >>> 0;
    h[7] = (h[7] + hh) >>> 0;
  }

  const out = new Uint8Array(32);
  const outView = new DataView(out.buffer);
  for (let i = 0; i < 8; i++) outView.setUint32(i * 4, h[i], false);
  return out;
}

function hmacSha256(secret: string, message: string): Uint8Array {
  const enc = new TextEncoder();
  let keyBytes: Uint8Array = enc.encode(secret);
  if (keyBytes.length > 64) keyBytes = sha256Bytes(keyBytes);

  const keyBlock = new Uint8Array(64);
  keyBlock.set(keyBytes);

  const oPad = new Uint8Array(64);
  const iPad = new Uint8Array(64);
  for (let i = 0; i < 64; i++) {
    oPad[i] = keyBlock[i] ^ 0x5c;
    iPad[i] = keyBlock[i] ^ 0x36;
  }

  const msgBytes = enc.encode(message);
  const inner = new Uint8Array(64 + msgBytes.length);
  inner.set(iPad);
  inner.set(msgBytes, 64);
  const innerHash = sha256Bytes(inner);

  const outer = new Uint8Array(64 + 32);
  outer.set(oPad);
  outer.set(innerHash, 64);
  return sha256Bytes(outer);
}

function toBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(str: string): Uint8Array {
  const b64 = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function generateSigningSecret(): string {
  const bytes = new Uint8Array(18);
  crypto.getRandomValues(bytes);
  return toBase64Url(bytes);
}

export interface QrPayloadClaims {
  t: string; // qrToken
  e: string; // eventId
  p: string; // participantId
  n: string; // participantName
  iat: number; // issued-at unix seconds
}

/**
 * Generates a high-entropy, HMAC-SHA256 signed QR payload:
 * PF1.<base64url(claims)>.<base64url(hmac_128bit)>
 */
export function createSignedQrPayload(
  claims: QrPayloadClaims,
  signingSecret: string
): string {
  const json = JSON.stringify(claims);
  const encodedClaims = toBase64Url(new TextEncoder().encode(json));
  const sigBytes = hmacSha256(signingSecret, encodedClaims).slice(0, 16);
  const sig = toBase64Url(sigBytes);
  return `PF1.${encodedClaims}.${sig}`;
}

export type VerifyQrResult =
  | { valid: true; token: string; claims: QrPayloadClaims | null; isSigned: boolean }
  | { valid: false; reason: string; token: string; claimedName?: string };

/**
 * Verifies either a signed `PF1.<claims>.<sig>` QR payload (enforcing HMAC-SHA256)
 * or a manual short pass token (`PF-...`).
 */
export function verifyScannedQrInput(
  rawInput: string,
  signingSecret: string
): VerifyQrResult {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return {
      valid: false,
      reason: 'No ticket code was entered. Please scan a QR code or type the ticket number.',
      token: '',
    };
  }

  if (trimmed.startsWith('PF1.')) {
    const parts = trimmed.split('.');
    if (parts.length !== 3) {
      return {
        valid: false,
        reason: 'This QR code does not look like a valid PassFlow ticket. Please ask the traveller to open their original ticket link.',
        token: trimmed,
      };
    }
    const [, encodedClaims, providedSig] = parts;
    let claimedName: string | undefined;
    let claimedToken = trimmed.slice(0, 24);
    try {
      const parsed = JSON.parse(new TextDecoder().decode(fromBase64Url(encodedClaims))) as Partial<QrPayloadClaims>;
      if (parsed.n) claimedName = String(parsed.n);
      if (parsed.t) claimedToken = String(parsed.t);
    } catch {
      // Ignore unparseable claims
    }

    const expectedSig = toBase64Url(hmacSha256(signingSecret, encodedClaims).slice(0, 16));
    if (providedSig !== expectedSig) {
      return {
        valid: false,
        reason: claimedName
          ? `This pass looks fake or edited (it shows the name ${claimedName}, but its security check failed). Do not allow boarding.`
          : 'This pass looks fake or edited and failed our security check. Do not allow boarding.',
        token: claimedToken,
        claimedName,
      };
    }
    try {
      const claims = JSON.parse(new TextDecoder().decode(fromBase64Url(encodedClaims))) as QrPayloadClaims;
      return { valid: true, token: claims.t, claims, isSigned: true };
    } catch {
      return {
        valid: false,
        reason: 'This QR code could not be read properly. Please ask the traveller to refresh their ticket or use their ticket number.',
        token: trimmed.slice(0, 24),
      };
    }
  }

  // Fallback for manual short-code entry (e.g. PF-LAKE-6N2V5Q)
  return {
    valid: true,
    token: trimmed.toUpperCase(),
    claims: null,
    isSigned: false,
  };
}

export function encodeShareTicket(data: SharedTicketData): string {
  const bytes = new TextEncoder().encode(JSON.stringify(data));
  return toBase64Url(bytes);
}

export function decodeShareTicket(encoded: string): SharedTicketData | null {
  try {
    const bytes = fromBase64Url(encoded);
    const parsed = JSON.parse(new TextDecoder().decode(bytes)) as SharedTicketData;
    if (parsed && parsed.v === 1 && parsed.token && parsed.qrPayload) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}
