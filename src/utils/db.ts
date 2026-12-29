import { API_BASE_URL, ApiError, apiFetch, getAuthToken } from '../lib/api';
import type {
  AppState,
  EventItem,
  EventType,
  Participant,
  PaymentStatus,
  ScanLogEntry,
  ScanMode,
  ScanOutcome,
  SharedTicketData,
} from '../types';

interface EventRow {
  id: string;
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

export async function fetchUserWorkspace(_userId: string): Promise<AppState> {
  const res = await apiFetch<{
    events: EventRow[];
    participants: ParticipantRow[];
    scanLogs: ScanLogRow[];
  }>('/api/workspace');

  const events = res.events.map(mapEventRow);
  const participants = res.participants.map(mapParticipantRow);
  const scanLogs = res.scanLogs.map(mapScanLogRow);

  return {
    events,
    participants,
    scanLogs,
    activeEventId: events[0]?.id ?? null,
    soundEnabled: true,
  };
}

export async function insertEventInDb(
  _userId: string,
  data: Omit<EventItem, 'id' | 'createdAt'>
): Promise<EventItem> {
  const res = await apiFetch<{ event: EventRow }>('/api/events', {
    method: 'POST',
    body: JSON.stringify(data),
  });
  return mapEventRow(res.event);
}

export async function updateEventInDb(
  _userId: string,
  eventId: string,
  updates: Omit<EventItem, 'id' | 'createdAt' | 'signingSecret'>
): Promise<EventItem> {
  const res = await apiFetch<{ event: EventRow }>(`/api/events/${eventId}`, {
    method: 'PATCH',
    body: JSON.stringify(updates),
  });
  return mapEventRow(res.event);
}

export async function deleteEventInDb(_userId: string, eventId: string): Promise<void> {
  await apiFetch(`/api/events/${eventId}`, { method: 'DELETE' });
}

export interface NewParticipantInput {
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

export async function insertParticipantInDb(
  _userId: string,
  data: NewParticipantInput
): Promise<Participant> {
  const res = await apiFetch<{ participant: ParticipantRow }>('/api/participants', {
    method: 'POST',
    body: JSON.stringify(data),
  });
  return mapParticipantRow(res.participant);
}

export async function bulkInsertParticipantsInDb(
  _userId: string,
  eventId: string,
  items: Omit<NewParticipantInput, 'eventId'>[]
): Promise<Participant[]> {
  const res = await apiFetch<{ participants: ParticipantRow[] }>('/api/participants/bulk', {
    method: 'POST',
    body: JSON.stringify({ eventId, items }),
  });
  return res.participants.map(mapParticipantRow);
}

export async function updateParticipantInDb(
  _userId: string,
  participantId: string,
  updates: {
    name: string;
    phone: string;
    seatOrGroup: string;
    paymentStatus: PaymentStatus;
    amountPaid: number;
  }
): Promise<Participant> {
  const res = await apiFetch<{ participant: ParticipantRow }>(
    `/api/participants/${participantId}`,
    {
      method: 'PATCH',
      body: JSON.stringify(updates),
    }
  );
  return mapParticipantRow(res.participant);
}

export async function updateParticipantPaymentInDb(
  _userId: string,
  participantId: string,
  paymentStatus: PaymentStatus,
  amountPaid: number
): Promise<void> {
  await apiFetch(`/api/participants/${participantId}/payment`, {
    method: 'PATCH',
    body: JSON.stringify({ paymentStatus, amountPaid }),
  });
}

export async function updateParticipantScanInDb(
  _userId: string,
  participantId: string,
  field: 'departed_at' | 'returned_at',
  timestampIso: string
): Promise<void> {
  await apiFetch(`/api/participants/${participantId}/scan`, {
    method: 'PATCH',
    body: JSON.stringify({ field, timestamp: timestampIso }),
  });
}

export async function deleteParticipantInDb(_userId: string, participantId: string): Promise<void> {
  await apiFetch(`/api/participants/${participantId}`, { method: 'DELETE' });
}

export async function insertScanLogInDb(
  _userId: string,
  entry: Omit<ScanLogEntry, 'id' | 'timestamp'> & { timestamp: string }
): Promise<ScanLogEntry> {
  const res = await apiFetch<{ log: ScanLogRow }>('/api/scan-logs', {
    method: 'POST',
    body: JSON.stringify(entry),
  });
  return mapScanLogRow(res.log);
}

export async function clearEventLogsInDb(_userId: string, eventId: string): Promise<void> {
  await apiFetch(`/api/scan-logs/event/${eventId}`, { method: 'DELETE' });
}

export async function fetchPublicTicket(token: string): Promise<SharedTicketData> {
  const res = await apiFetch<{ ticket: SharedTicketData }>(
    `/api/public/ticket/${encodeURIComponent(token.trim())}`
  );
  return res.ticket;
}

export type ScanResultKind = 'verified' | 'duplicate' | 'unpaid' | 'fake' | 'not_found';

export interface ServerScanResult {
  outcome: ScanOutcome;
  kind: ScanResultKind;
  token: string;
  mode: ScanMode;
  timestamp: string;
  message: string;
  reason: string | null;
  participant: Participant | null;
  firstScanAt: string | null;
  log: ScanLogEntry | null;
}

interface ServerScanResponse {
  outcome: ScanOutcome;
  kind: ScanResultKind;
  token: string;
  mode: ScanMode;
  timestamp: string;
  message: string;
  reason: string | null;
  participant: ParticipantRow | null;
  firstScanAt: string | null;
  log: ScanLogRow | null;
}

export async function scanTicketInDb(
  eventId: string,
  rawInput: string,
  mode: ScanMode
): Promise<ServerScanResult> {
  const res = await apiFetch<ServerScanResponse>(
    `/api/events/${encodeURIComponent(eventId)}/scan`,
    {
      method: 'POST',
      body: JSON.stringify({ rawInput, mode }),
    }
  );
  return {
    outcome: res.outcome,
    kind: res.kind,
    token: res.token,
    mode: res.mode,
    timestamp: res.timestamp,
    message: res.message,
    reason: res.reason,
    participant: res.participant ? mapParticipantRow(res.participant) : null,
    firstScanAt: res.firstScanAt,
    log: res.log ? mapScanLogRow(res.log) : null,
  };
}

export async function parseNamesWithAi(
  text: string
): Promise<{ names: string[]; source: 'openrouter' | 'local' }> {
  return apiFetch<{ names: string[]; source: 'openrouter' | 'local' }>('/api/ai/parse-names', {
    method: 'POST',
    body: JSON.stringify({ text }),
  });
}

export interface AssistContextPayload {
  view: string;
  eventName?: string;
  eventType?: string;
  participantCount?: number;
  unpaidCount?: number;
  boardedCount?: number;
  returnedCount?: number;
}

export interface AssistantProposedEventAction {
  type: 'create_event';
  event: {
    name: string;
    eventType: 'round-trip' | 'single-entry';
    date: string;
    time: string;
    origin: string;
    destination: string;
    capacity: number | null;
    ticketPrice: number;
    currency: string;
    welcomeMessage: string;
    initialTravelers?: string[];
  };
}

export async function askPassFlowAssistant(input: {
  message: string;
  context: AssistContextPayload;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
}): Promise<{
  reply: string;
  source: 'openrouter' | 'local';
  proposedAction?: AssistantProposedEventAction | null;
}> {
  return apiFetch<{
    reply: string;
    source: 'openrouter' | 'local';
    proposedAction?: AssistantProposedEventAction | null;
  }>('/api/ai/assist', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export interface AiConversation {
  id: string;
  title: string;
  created_at: string;
  updated_at: string;
}

export interface AiMessageRecord {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  feedback?: 'up' | 'down' | null;
  proposed_action?: AssistantProposedAction | null;
  action_status?: 'pending' | 'creating' | 'created' | 'dismissed' | null;
  created_at: string;
}

export async function listAiConversations(): Promise<AiConversation[]> {
  const res = await apiFetch<{ conversations: AiConversation[] }>('/api/ai/conversations');
  return res.conversations;
}

export async function createAiConversation(title?: string): Promise<AiConversation> {
  const res = await apiFetch<{ conversation: AiConversation }>('/api/ai/conversations', {
    method: 'POST',
    body: JSON.stringify({ title }),
  });
  return res.conversation;
}

export async function renameAiConversation(id: string, title: string): Promise<AiConversation> {
  const res = await apiFetch<{ conversation: AiConversation }>(`/api/ai/conversations/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({ title }),
  });
  return res.conversation;
}

export async function deleteAiConversation(id: string): Promise<void> {
  await apiFetch(`/api/ai/conversations/${id}`, { method: 'DELETE' });
}

export async function fetchAiMessages(conversationId: string): Promise<AiMessageRecord[]> {
  const res = await apiFetch<{ messages: AiMessageRecord[] }>(
    `/api/ai/conversations/${conversationId}/messages`
  );
  return res.messages;
}

export async function clearAiConversationMessages(conversationId: string): Promise<void> {
  await apiFetch(`/api/ai/conversations/${conversationId}/messages`, { method: 'DELETE' });
}

export async function updateAiMessageFeedback(
  messageId: string,
  feedback: 'up' | 'down' | null
): Promise<void> {
  await apiFetch(`/api/ai/messages/${messageId}/feedback`, {
    method: 'PATCH',
    body: JSON.stringify({ feedback }),
  });
}

export async function updateAiMessageActionStatus(
  messageId: string,
  actionStatus: 'pending' | 'created' | 'dismissed'
): Promise<void> {
  await apiFetch(`/api/ai/messages/${messageId}/action-status`, {
    method: 'PATCH',
    body: JSON.stringify({ actionStatus }),
  });
}

export interface AssistantProposedParticipantsAction {
  type: 'add_participants';
  eventName: string;
  names: string[];
  paymentStatus: 'paid' | 'unpaid';
}

export type AssistantProposedAction =
  | AssistantProposedEventAction
  | AssistantProposedParticipantsAction;

export interface StreamDonePayload {
  conversationId: string;
  conversationTitle?: string;
  userMessageId: string | null;
  assistantMessageId: string | null;
  reply: string;
  source: 'openrouter' | 'local';
  proposedAction?: AssistantProposedAction | null;
}

export async function streamPassFlowAssistant(input: {
  message: string;
  conversationId?: string | null;
  truncateFromMessageId?: string | null;
  skipUserInsert?: boolean;
  context: AssistContextPayload;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  signal?: AbortSignal;
  onDelta: (delta: string) => void;
  onDone: (payload: StreamDonePayload) => void;
}): Promise<void> {
  const token = getAuthToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}/api/ai/assist/stream`, {
      method: 'POST',
      headers,
      signal: input.signal,
      body: JSON.stringify({
        message: input.message,
        conversationId: input.conversationId ?? undefined,
        truncateFromMessageId: input.truncateFromMessageId ?? undefined,
        skipUserInsert: input.skipUserInsert ?? false,
        context: input.context,
        history: input.history,
      }),
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    throw new ApiError(
      'Unable to reach PassFlow Guide. Please check your internet connection.',
      0,
      {}
    );
  }

  if (!res.ok || !res.body) {
    let errMsg = `Request failed (${res.status})`;
    try {
      const json = (await res.json()) as { error?: string };
      if (json.error) errMsg = json.error;
    } catch {
      // ignore
    }
    throw new ApiError(errMsg, res.status, {});
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let currentEvent = 'message';
  let doneReceived = false;

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';

    for (const rawLine of lines) {
      const line = rawLine.trimEnd();
      if (!line) {
        currentEvent = 'message';
        continue;
      }
      if (line.startsWith('event:')) {
        currentEvent = line.slice(6).trim();
      } else if (line.startsWith('data:')) {
        const dataStr = line.slice(5).trim();
        if (!dataStr) continue;
        try {
          const parsed = JSON.parse(dataStr) as Record<string, unknown>;
          if (currentEvent === 'delta' && typeof parsed.delta === 'string') {
            input.onDelta(parsed.delta);
          } else if (currentEvent === 'done') {
            doneReceived = true;
            input.onDone(parsed as unknown as StreamDonePayload);
          }
        } catch {
          // ignore malformed SSE chunk
        }
      }
    }
  }

  if (!doneReceived && !input.signal?.aborted) {
    throw new ApiError('Response stream ended unexpectedly. Please retry.', 0, {});
  }
}
