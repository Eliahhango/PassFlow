import { supabase } from '../lib/supabase';
import type {
  AppState,
  EventItem,
  EventType,
  Participant,
  PaymentStatus,
  ScanLogEntry,
  ScanMode,
  ScanOutcome,
} from '../types';

interface EventRow {
  id: string;
  user_id: string;
  name: string;
  type: EventType;
  date: string;
  time: string;
  origin: string;
  destination: string;
  capacity: number | null;
  ticket_price: number | string;
  currency: string;
  welcome_message: string;
  signing_secret: string;
  notes: string | null;
  created_at: string;
}

interface ParticipantRow {
  id: string;
  user_id: string;
  event_id: string;
  name: string;
  phone: string;
  seat_or_group: string;
  payment_status: PaymentStatus;
  amount_paid: number | string;
  qr_token: string;
  qr_payload: string;
  departed_at: string | null;
  returned_at: string | null;
  created_at: string;
}

interface ScanLogRow {
  id: string;
  user_id: string;
  event_id: string;
  participant_id: string | null;
  participant_name: string | null;
  qr_token: string;
  mode: ScanMode;
  outcome: ScanOutcome;
  message: string;
  timestamp: string;
}

function mapEventRow(row: EventRow): EventItem {
  return {
    id: row.id,
    name: row.name,
    type: row.type,
    date: row.date,
    time: row.time,
    origin: row.origin,
    destination: row.destination ?? '',
    capacity: row.capacity ?? undefined,
    ticketPrice: Number(row.ticket_price ?? 0),
    currency: row.currency || 'TSH',
    welcomeMessage: row.welcome_message ?? '',
    signingSecret: row.signing_secret,
    notes: row.notes ?? undefined,
    createdAt: row.created_at,
  };
}

function mapParticipantRow(row: ParticipantRow): Participant {
  return {
    id: row.id,
    eventId: row.event_id,
    name: row.name,
    phone: row.phone ?? '',
    seatOrGroup: row.seat_or_group ?? '',
    paymentStatus: row.payment_status,
    amountPaid: Number(row.amount_paid ?? 0),
    qrToken: row.qr_token,
    qrPayload: row.qr_payload,
    createdAt: row.created_at,
    departedAt: row.departed_at,
    returnedAt: row.returned_at,
  };
}

function mapScanLogRow(row: ScanLogRow): ScanLogEntry {
  return {
    id: row.id,
    eventId: row.event_id,
    participantId: row.participant_id,
    participantName: row.participant_name,
    qrToken: row.qr_token,
    mode: row.mode,
    outcome: row.outcome,
    message: row.message,
    timestamp: row.timestamp,
  };
}

export async function fetchUserWorkspace(userId: string): Promise<AppState> {
  const [eventsRes, participantsRes, logsRes] = await Promise.all([
    supabase
      .from('passflow_events')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false }),
    supabase
      .from('passflow_participants')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false }),
    supabase
      .from('passflow_scan_logs')
      .select('*')
      .eq('user_id', userId)
      .order('timestamp', { ascending: false })
      .limit(200),
  ]);

  if (eventsRes.error) throw eventsRes.error;
  if (participantsRes.error) throw participantsRes.error;
  if (logsRes.error) throw logsRes.error;

  const events = ((eventsRes.data ?? []) as EventRow[]).map(mapEventRow);
  const participants = ((participantsRes.data ?? []) as ParticipantRow[]).map(mapParticipantRow);
  const scanLogs = ((logsRes.data ?? []) as ScanLogRow[]).map(mapScanLogRow);

  return {
    events,
    participants,
    scanLogs,
    activeEventId: events[0]?.id ?? null,
    soundEnabled: true,
  };
}

export async function insertEventInDb(
  userId: string,
  data: Omit<EventItem, 'id' | 'createdAt'>
): Promise<EventItem> {
  const { data: row, error } = await supabase
    .from('passflow_events')
    .insert({
      user_id: userId,
      name: data.name,
      type: data.type,
      date: data.date,
      time: data.time,
      origin: data.origin,
      destination: data.destination ?? '',
      capacity: data.capacity ?? null,
      ticket_price: data.ticketPrice,
      currency: data.currency,
      welcome_message: data.welcomeMessage,
      signing_secret: data.signingSecret,
      notes: data.notes ?? null,
    })
    .select('*')
    .single();

  if (error || !row) throw error ?? new Error('Failed to create event');
  return mapEventRow(row as EventRow);
}

export async function updateEventInDb(
  userId: string,
  eventId: string,
  updates: Omit<EventItem, 'id' | 'createdAt' | 'signingSecret'>
): Promise<EventItem> {
  const { data: row, error } = await supabase
    .from('passflow_events')
    .update({
      name: updates.name,
      type: updates.type,
      date: updates.date,
      time: updates.time,
      origin: updates.origin,
      destination: updates.destination ?? '',
      capacity: updates.capacity ?? null,
      ticket_price: updates.ticketPrice,
      currency: updates.currency,
      welcome_message: updates.welcomeMessage,
      notes: updates.notes ?? null,
    })
    .eq('id', eventId)
    .eq('user_id', userId)
    .select('*')
    .single();

  if (error || !row) throw error ?? new Error('Failed to update event');
  return mapEventRow(row as EventRow);
}

export async function deleteEventInDb(userId: string, eventId: string): Promise<void> {
  const { error } = await supabase
    .from('passflow_events')
    .delete()
    .eq('id', eventId)
    .eq('user_id', userId);
  if (error) throw error;
}

export async function insertParticipantInDb(
  userId: string,
  data: {
    id: string;
    eventId: string;
    name: string;
    phone: string;
    seatOrGroup: string;
    paymentStatus: PaymentStatus;
    amountPaid: number;
    qrToken: string;
    qrPayload: string;
  }
): Promise<Participant> {
  const { data: row, error } = await supabase
    .from('passflow_participants')
    .insert({
      id: data.id,
      user_id: userId,
      event_id: data.eventId,
      name: data.name,
      phone: data.phone,
      seat_or_group: data.seatOrGroup,
      payment_status: data.paymentStatus,
      amount_paid: data.amountPaid,
      qr_token: data.qrToken,
      qr_payload: data.qrPayload,
    })
    .select('*')
    .single();

  if (error || !row) throw error ?? new Error('Failed to register participant');
  return mapParticipantRow(row as ParticipantRow);
}

export async function updateParticipantPaymentInDb(
  userId: string,
  participantId: string,
  paymentStatus: PaymentStatus,
  amountPaid: number
): Promise<void> {
  const { error } = await supabase
    .from('passflow_participants')
    .update({ payment_status: paymentStatus, amount_paid: amountPaid })
    .eq('id', participantId)
    .eq('user_id', userId);
  if (error) throw error;
}

export async function updateParticipantScanInDb(
  userId: string,
  participantId: string,
  field: 'departed_at' | 'returned_at',
  timestampIso: string
): Promise<void> {
  const { error } = await supabase
    .from('passflow_participants')
    .update({ [field]: timestampIso })
    .eq('id', participantId)
    .eq('user_id', userId);
  if (error) throw error;
}

export async function deleteParticipantInDb(userId: string, participantId: string): Promise<void> {
  const { error } = await supabase
    .from('passflow_participants')
    .delete()
    .eq('id', participantId)
    .eq('user_id', userId);
  if (error) throw error;
}

export async function insertScanLogInDb(
  userId: string,
  entry: Omit<ScanLogEntry, 'id' | 'timestamp'> & { timestamp: string }
): Promise<ScanLogEntry> {
  const { data: row, error } = await supabase
    .from('passflow_scan_logs')
    .insert({
      user_id: userId,
      event_id: entry.eventId,
      participant_id: entry.participantId,
      participant_name: entry.participantName,
      qr_token: entry.qrToken,
      mode: entry.mode,
      outcome: entry.outcome,
      message: entry.message,
      timestamp: entry.timestamp,
    })
    .select('*')
    .single();

  if (error || !row) throw error ?? new Error('Failed to save scan log');
  return mapScanLogRow(row as ScanLogRow);
}

export async function clearEventLogsInDb(userId: string, eventId: string): Promise<void> {
  const { error } = await supabase
    .from('passflow_scan_logs')
    .delete()
    .eq('event_id', eventId)
    .eq('user_id', userId);
  if (error) throw error;
}
