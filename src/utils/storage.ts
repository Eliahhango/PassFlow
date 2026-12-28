import type { AppState, EventItem, Participant } from '../types';
import { createSignedQrPayload, generateSigningSecret } from './cryptoTicket';

const STORAGE_KEY = 'passflow_qr_state_v1';

export function generateId(prefix = 'id'): string {
  const rand = Math.random().toString(36).slice(2, 8);
  const time = Date.now().toString(36).slice(-4);
  return `${prefix}_${time}${rand}`;
}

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

export function createSeedState(): AppState {
  const eventId = 'evt_naivasha_demo';
  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  const signingSecret = generateSigningSecret();

  const demoEvent: EventItem = {
    id: eventId,
    name: 'Lake Naivasha Weekend Trip',
    type: 'round-trip',
    date: today,
    time: '07:30',
    origin: 'City Centre Bus Bay 4',
    destination: 'Naivasha Crescent Camp',
    capacity: 32,
    ticketPrice: 4500,
    currency: 'KES',
    welcomeMessage:
      'Welcome aboard! Please arrive 20 minutes before departure with your digital QR pass ready for scanning at Coach #12.',
    signingSecret,
    notes: 'Coach #12 — Verify payment before boarding & run return headcount at 17:00.',
    createdAt: now.toISOString(),
  };

  const twoHoursAgo = new Date(now.getTime() - 2 * 60 * 60 * 1000).toISOString();
  const iat = Math.floor(now.getTime() / 1000);

  const rawParticipants = [
    {
      id: 'pax_1',
      name: 'Amara Okafor',
      phone: '+254 712 340 112',
      seatOrGroup: 'Seat A1',
      paymentStatus: 'paid' as const,
      amountPaid: 4500,
      qrToken: 'PF-LAKE-8K4M2P',
      departedAt: twoHoursAgo,
      returnedAt: null,
    },
    {
      id: 'pax_2',
      name: 'Daniel Mwangi',
      phone: '+254 722 891 403',
      seatOrGroup: 'Seat A2',
      paymentStatus: 'paid' as const,
      amountPaid: 4500,
      qrToken: 'PF-LAKE-3R9T7W',
      departedAt: twoHoursAgo,
      returnedAt: null,
    },
    {
      id: 'pax_3',
      name: 'Sophia Chen',
      phone: '+254 733 510 298',
      seatOrGroup: 'Seat B1',
      paymentStatus: 'paid' as const,
      amountPaid: 4500,
      qrToken: 'PF-LAKE-6N2V5Q',
      departedAt: null,
      returnedAt: null,
    },
    {
      id: 'pax_4',
      name: 'Marcus Vance',
      phone: '+254 701 442 870',
      seatOrGroup: 'Seat B2',
      paymentStatus: 'unpaid' as const,
      amountPaid: 0,
      qrToken: 'PF-LAKE-9H4X1Z',
      departedAt: null,
      returnedAt: null,
    },
    {
      id: 'pax_5',
      name: 'Fatima Al-Mansoor',
      phone: '+254 798 223 614',
      seatOrGroup: 'Seat C1',
      paymentStatus: 'paid' as const,
      amountPaid: 4500,
      qrToken: 'PF-LAKE-5D7J3K',
      departedAt: twoHoursAgo,
      returnedAt: null,
    },
  ];

  const demoParticipants: Participant[] = rawParticipants.map((p) => ({
    ...p,
    eventId,
    qrPayload: createSignedQrPayload(
      { t: p.qrToken, e: eventId, p: p.id, n: p.name, iat },
      signingSecret
    ),
    createdAt: twoHoursAgo,
  }));

  return {
    events: [demoEvent],
    participants: demoParticipants,
    scanLogs: [
      {
        id: 'log_1',
        eventId,
        participantId: 'pax_1',
        participantName: 'Amara Okafor',
        qrToken: 'PF-LAKE-8K4M2P',
        mode: 'departure',
        outcome: 'verified',
        message: 'Departure verified (Seat A1)',
        timestamp: twoHoursAgo,
      },
      {
        id: 'log_2',
        eventId,
        participantId: 'pax_2',
        participantName: 'Daniel Mwangi',
        qrToken: 'PF-LAKE-3R9T7W',
        mode: 'departure',
        outcome: 'verified',
        message: 'Departure verified (Seat A2)',
        timestamp: twoHoursAgo,
      },
      {
        id: 'log_3',
        eventId,
        participantId: 'pax_5',
        participantName: 'Fatima Al-Mansoor',
        qrToken: 'PF-LAKE-5D7J3K',
        mode: 'departure',
        outcome: 'verified',
        message: 'Departure verified (Seat C1)',
        timestamp: twoHoursAgo,
      },
    ],
    activeEventId: eventId,
    soundEnabled: true,
  };
}

export function loadState(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createSeedState();
    const parsed = JSON.parse(raw) as AppState;
    if (!Array.isArray(parsed.events) || !Array.isArray(parsed.participants)) {
      return createSeedState();
    }

    // Migrate older stored events/participants seamlessly
    const events: EventItem[] = parsed.events.map((evt) => ({
      ...evt,
      ticketPrice: typeof evt.ticketPrice === 'number' ? evt.ticketPrice : 0,
      currency: evt.currency || 'USD',
      welcomeMessage:
        evt.welcomeMessage ||
        'Welcome! Please keep this digital pass ready to present at check-in.',
      signingSecret: evt.signingSecret || generateSigningSecret(),
    }));

    const eventMap = new Map(events.map((e) => [e.id, e]));

    const participants: Participant[] = parsed.participants.map((p) => {
      const evt = eventMap.get(p.eventId);
      const secret = evt?.signingSecret || 'fallback-secret';
      const qrPayload =
        p.qrPayload ||
        createSignedQrPayload(
          {
            t: p.qrToken,
            e: p.eventId,
            p: p.id,
            n: p.name,
            iat: Math.floor(new Date(p.createdAt || Date.now()).getTime() / 1000),
          },
          secret
        );
      return {
        ...p,
        amountPaid:
          typeof p.amountPaid === 'number'
            ? p.amountPaid
            : p.paymentStatus === 'paid'
              ? evt?.ticketPrice ?? 0
              : 0,
        qrPayload,
      };
    });

    return {
      events,
      participants,
      scanLogs: Array.isArray(parsed.scanLogs) ? parsed.scanLogs : [],
      activeEventId: parsed.activeEventId ?? events[0]?.id ?? null,
      soundEnabled: parsed.soundEnabled ?? true,
    };
  } catch {
    return createSeedState();
  }
}

export function saveState(state: AppState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota errors
  }
}
