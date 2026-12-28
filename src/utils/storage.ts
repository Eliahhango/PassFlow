import type { AppState } from '../types';

export function generateQrToken(eventName: string): string {
  const slug = eventName
    .replace(/[^a-zA-Z0-9]/g, '')
    .toUpperCase()
    .slice(0, 4)
    .padEnd(4, 'X');
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return `PF-${slug}-${code}`;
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
