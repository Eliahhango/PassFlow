import type { AppState } from '../types';

const TOKEN_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateQrToken(eventName: string): string {
  const slug = eventName
    .replace(/[^a-zA-Z0-9]/g, '')
    .toUpperCase()
    .slice(0, 4)
    .padEnd(4, 'X');
  const bytes = new Uint8Array(28);
  crypto.getRandomValues(bytes);
  let raw = '';
  for (let i = 0; i < bytes.length; i++) {
    raw += TOKEN_ALPHABET[bytes[i] % TOKEN_ALPHABET.length];
  }
  const groups = raw.match(/.{4}/g) ?? [raw];
  return `PF-${slug}-${groups.join('-')}`;
}

export function createEmptyState(): AppState {
  return {
    events: [],
    participants: [],
    scanLogs: [],
    activeEventId: null,
    soundEnabled: true,
  };
}
