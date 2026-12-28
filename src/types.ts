export type EventType = 'round-trip' | 'single-entry';

export interface EventItem {
  id: string;
  name: string;
  type: EventType;
  date: string;
  time: string;
  origin: string;
  destination: string;
  capacity?: number;
  ticketPrice: number;
  currency: string;
  welcomeMessage: string;
  signingSecret: string;
  notes?: string;
  createdAt: string;
}

export type PaymentStatus = 'paid' | 'unpaid';

export interface Participant {
  id: string;
  eventId: string;
  name: string;
  phone: string;
  seatOrGroup: string;
  paymentStatus: PaymentStatus;
  amountPaid: number;
  qrToken: string;
  qrPayload: string;
  createdAt: string;
  departedAt: string | null;
  returnedAt: string | null;
}

export type ScanMode = 'departure' | 'return';

export type ScanOutcome = 'verified' | 'duplicate' | 'unpaid' | 'invalid';

export interface ScanLogEntry {
  id: string;
  eventId: string;
  participantId: string | null;
  participantName: string | null;
  qrToken: string;
  mode: ScanMode;
  outcome: ScanOutcome;
  message: string;
  timestamp: string;
}

export type AppView = 'dashboard' | 'events' | 'participants' | 'scanner' | 'logs';

export interface AppState {
  events: EventItem[];
  participants: Participant[];
  scanLogs: ScanLogEntry[];
  activeEventId: string | null;
  soundEnabled: boolean;
}

export interface SharedTicketData {
  v: 1;
  token: string;
  qrPayload: string;
  eventName: string;
  eventType: EventType;
  date: string;
  time: string;
  origin: string;
  destination: string;
  welcomeMessage: string;
  participantName: string;
  seatOrGroup: string;
  paymentStatus: PaymentStatus;
  amountPaid: number;
  currency: string;
}
