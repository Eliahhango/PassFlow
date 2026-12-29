import crypto from 'node:crypto';

export interface QrPayloadClaims {
  t: string;
  e: string;
  p: string;
  n: string;
  iat: number;
}

export type VerifyScannedQrResult =
  | { valid: true; token: string; claims: QrPayloadClaims | null; isSigned: boolean }
  | { valid: false; reason: string; token: string; claimedName?: string };

function fromBase64Url(str: string): Buffer | null {
  try {
    const b64 = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
    return Buffer.from(b64, 'base64');
  } catch {
    return null;
  }
}

function safeEqualString(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function signClaims(encodedClaims: string, signingSecret: string): string {
  return crypto
    .createHmac('sha256', signingSecret)
    .update(encodedClaims)
    .digest()
    .subarray(0, 16)
    .toString('base64url');
}

export function verifyScannedQrInput(
  rawInput: string,
  signingSecret: string
): VerifyScannedQrResult {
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
        reason:
          'This QR code does not look like a valid PassFlow ticket. Please ask the traveler to open their original ticket link.',
        token: trimmed.slice(0, 64),
      };
    }
    const [, encodedClaims, providedSig] = parts;
    let claimedName: string | undefined;
    let claimedToken = trimmed.slice(0, 24);
    try {
      const decoded = fromBase64Url(encodedClaims);
      if (decoded) {
        const parsed = JSON.parse(decoded.toString('utf8')) as Partial<QrPayloadClaims>;
        if (parsed.n) claimedName = String(parsed.n);
        if (parsed.t) claimedToken = String(parsed.t);
      }
    } catch {
      // Ignore unparseable claims
    }

    if (!signingSecret) {
      return {
        valid: false,
        reason: 'This event is missing its verification key. Recreate the pass before boarding.',
        token: claimedToken,
        claimedName,
      };
    }

    const expectedSig = signClaims(encodedClaims, signingSecret);
    if (!safeEqualString(providedSig, expectedSig)) {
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
      const decoded = fromBase64Url(encodedClaims);
      if (!decoded) throw new Error('Invalid encoding');
      const claims = JSON.parse(decoded.toString('utf8')) as QrPayloadClaims;
      if (!claims || typeof claims.t !== 'string' || !claims.t) {
        throw new Error('Missing token claim');
      }
      return { valid: true, token: claims.t, claims, isSigned: true };
    } catch {
      return {
        valid: false,
        reason:
          'This QR code could not be read properly. Please ask the traveler to refresh their ticket or use their ticket number.',
        token: trimmed.slice(0, 24),
      };
    }
  }

  // Manual short-code entry (e.g. PF-LAKE-XXXX-XXXX-...)
  const normalized = trimmed.toUpperCase();
  if (!/^PF-[A-Z0-9]{4}-(?:[A-Z0-9]{6}|[A-Z0-9]{4}(?:-[A-Z0-9]{4}){0,6})$/.test(normalized)) {
    return {
      valid: false,
      reason: 'That does not look like a PassFlow ticket number. Check the code and try again.',
      token: normalized.slice(0, 64),
    };
  }
  return { valid: true, token: normalized, claims: null, isSigned: false };
}
