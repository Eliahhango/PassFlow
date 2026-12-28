import { useEffect, useState } from 'react';
import {
  CalendarRange,
  ChevronDown,
  ClipboardList,
  LayoutDashboard,
  QrCode,
  RotateCcw,
  ScanLine,
  Users,
} from 'lucide-react';
import { DashboardView } from './components/DashboardView';
import { EventsView } from './components/EventsView';
import { LogsView } from './components/LogsView';
import { ParticipantsView } from './components/ParticipantsView';
import { QrPassModal } from './components/QrPassModal';
import { ScannerView, type ScanFeedback } from './components/ScannerView';
import { TravellerTicketView } from './components/TravellerTicketView';
import type {
  AppState,
  AppView,
  EventItem,
  Participant,
  PaymentStatus,
  ScanLogEntry,
  ScanMode,
  SharedTicketData,
} from './types';
import {
  createSignedQrPayload,
  decodeShareTicket,
  encodeShareTicket,
  generateSigningSecret,
  verifyScannedQrInput,
} from './utils/cryptoTicket';
import { playDuplicateSound, playErrorSound, playSuccessSound } from './utils/sound';
import {
  createSeedState,
  generateId,
  generateQrToken,
  loadState,
  saveState,
} from './utils/storage';

function getInitialSharedTicket(): SharedTicketData | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const encoded = params.get('ticket');
  if (!encoded) return null;
  return decodeShareTicket(encoded);
}

export function App() {
  const [state, setState] = useState<AppState>(() => loadState());
  const [view, setView] = useState<AppView>('dashboard');
  const [scanMode, setScanMode] = useState<ScanMode>('departure');
  const [selectedPass, setSelectedPass] = useState<Participant | null>(null);
  const [hasTicketParam, setHasTicketParam] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).has('ticket');
  });
  const [sharedTicket, setSharedTicket] = useState<SharedTicketData | null>(() =>
    getInitialSharedTicket()
  );

  useEffect(() => {
    saveState(state);
  }, [state]);

  const activeEvent: EventItem | null =
    state.events.find((e) => e.id === state.activeEventId) ?? state.events[0] ?? null;

  useEffect(() => {
    if (activeEvent?.type === 'single-entry' && scanMode === 'return') {
      setScanMode('departure');
    }
  }, [activeEvent?.id, activeEvent?.type, scanMode]);

  const eventParticipants = activeEvent
    ? state.participants.filter((p) => p.eventId === activeEvent.id)
    : [];

  const eventLogs = activeEvent
    ? state.scanLogs.filter((l) => l.eventId === activeEvent.id)
    : [];

  const buildShareData = (participant: Participant, event: EventItem): SharedTicketData => ({
    v: 1,
    token: participant.qrToken,
    qrPayload: participant.qrPayload,
    eventName: event.name,
    eventType: event.type,
    date: event.date,
    time: event.time,
    origin: event.origin,
    destination: event.destination,
    welcomeMessage: event.welcomeMessage,
    participantName: participant.name,
    seatOrGroup: participant.seatOrGroup,
    paymentStatus: participant.paymentStatus,
    amountPaid: participant.amountPaid,
    currency: event.currency,
  });

  const buildShareLink = (participant: Participant): string => {
    if (!activeEvent) return window.location.origin;
    const encoded = encodeShareTicket(buildShareData(participant, activeEvent));
    return `${window.location.origin}/?ticket=${encoded}`;
  };

  if (hasTicketParam && !sharedTicket) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FAFAFA] p-4 text-zinc-950">
        <div className="w-full max-w-sm rounded-2xl border border-zinc-200 bg-white p-6 text-center shadow-sm">
          <p className="text-sm font-semibold text-rose-600">We couldn&apos;t open this ticket</p>
          <p className="mt-1.5 text-xs leading-relaxed text-zinc-500">
            This ticket link seems incomplete or damaged. Please ask the trip organizer to send you a fresh link.
          </p>
          <button
            type="button"
            onClick={() => {
              window.history.replaceState({}, '', window.location.pathname);
              setHasTicketParam(false);
            }}
            className="mt-4 rounded-lg bg-zinc-950 px-4 py-2 text-xs font-medium text-white hover:bg-zinc-800"
          >
            Back to Home
          </button>
        </div>
      </div>
    );
  }

  if (sharedTicket) {
    return (
      <TravellerTicketView
        ticket={sharedTicket}
        onExitPreview={() => {
          window.history.replaceState({}, '', window.location.pathname);
          setHasTicketParam(false);
          setSharedTicket(null);
        }}
      />
    );
  }

  const handleNavigate = (nextView: AppView, nextScanMode?: ScanMode) => {
    if (nextScanMode) setScanMode(nextScanMode);
    setView(nextView);
  };

  const handleCreateEvent = (data: Omit<EventItem, 'id' | 'createdAt' | 'signingSecret'>) => {
    const newEvent: EventItem = {
      ...data,
      id: generateId('evt'),
      signingSecret: generateSigningSecret(),
      createdAt: new Date().toISOString(),
    };
    setState((prev) => ({
      ...prev,
      events: [newEvent, ...prev.events],
      activeEventId: newEvent.id,
    }));
  };

  const handleDeleteEvent = (id: string) => {
    setState((prev) => {
      const remaining = prev.events.filter((e) => e.id !== id);
      return {
        ...prev,
        events: remaining,
        participants: prev.participants.filter((p) => p.eventId !== id),
        scanLogs: prev.scanLogs.filter((l) => l.eventId !== id),
        activeEventId: prev.activeEventId === id ? (remaining[0]?.id ?? null) : prev.activeEventId,
      };
    });
  };

  const handleAddParticipant = (data: {
    name: string;
    phone: string;
    seatOrGroup: string;
    paymentStatus: PaymentStatus;
    amountPaid: number;
  }) => {
    if (!activeEvent) return;
    const id = generateId('pax');
    const qrToken = generateQrToken(activeEvent.name);
    const now = new Date();
    const qrPayload = createSignedQrPayload(
      {
        t: qrToken,
        e: activeEvent.id,
        p: id,
        n: data.name,
        iat: Math.floor(now.getTime() / 1000),
      },
      activeEvent.signingSecret
    );

    const participant: Participant = {
      id,
      eventId: activeEvent.id,
      name: data.name,
      phone: data.phone,
      seatOrGroup: data.seatOrGroup,
      paymentStatus: data.paymentStatus,
      amountPaid: data.amountPaid,
      qrToken,
      qrPayload,
      createdAt: now.toISOString(),
      departedAt: null,
      returnedAt: null,
    };
    setState((prev) => ({
      ...prev,
      participants: [participant, ...prev.participants],
    }));
  };

  const handleTogglePayment = (participantId: string) => {
    setState((prev) => ({
      ...prev,
      participants: prev.participants.map((p) => {
        if (p.id !== participantId) return p;
        const nextStatus = p.paymentStatus === 'paid' ? 'unpaid' : 'paid';
        const evt = prev.events.find((e) => e.id === p.eventId);
        return {
          ...p,
          paymentStatus: nextStatus,
          amountPaid: nextStatus === 'paid' ? (p.amountPaid || evt?.ticketPrice || 0) : 0,
        };
      }),
    }));
  };

  const handleDeleteParticipant = (participantId: string) => {
    setState((prev) => ({
      ...prev,
      participants: prev.participants.filter((p) => p.id !== participantId),
    }));
  };

  const handleProcessScan = (rawInput: string, mode: ScanMode): ScanFeedback => {
    const nowIso = new Date().toISOString();

    if (!activeEvent) {
      if (state.soundEnabled) playErrorSound();
      return {
        outcome: 'invalid',
        title: 'No Active Event',
        subtitle: 'Select an event before scanning.',
        token: rawInput.trim(),
        mode,
        timestamp: nowIso,
      };
    }

    const recordLog = (entry: Omit<ScanLogEntry, 'id' | 'timestamp'>) => {
      const logItem: ScanLogEntry = {
        ...entry,
        id: generateId('log'),
        timestamp: nowIso,
      };
      setState((prev) => ({
        ...prev,
        scanLogs: [logItem, ...prev.scanLogs].slice(0, 200),
      }));
    };

    const verification = verifyScannedQrInput(rawInput, activeEvent.signingSecret);
    if (!verification.valid) {
      if (state.soundEnabled) playErrorSound();
      recordLog({
        eventId: activeEvent.id,
        participantId: null,
        participantName: verification.claimedName ?? null,
        qrToken: verification.token || 'INVALID',
        mode,
        outcome: 'invalid',
        message: `Blocked fake or edited pass — ${verification.reason}`,
      });
      return {
        outcome: 'invalid',
        title: 'Fake or Invalid Ticket',
        subtitle: verification.reason,
        token: verification.token || 'INVALID',
        mode,
        timestamp: nowIso,
      };
    }

    const normalizedToken = verification.token.toUpperCase();
    const match = state.participants.find(
      (p) => p.eventId === activeEvent.id && p.qrToken.toUpperCase() === normalizedToken
    );

    if (!match) {
      if (state.soundEnabled) playErrorSound();
      recordLog({
        eventId: activeEvent.id,
        participantId: null,
        participantName: null,
        qrToken: normalizedToken,
        mode,
        outcome: 'invalid',
        message: 'Ticket not found for this trip',
      });
      return {
        outcome: 'invalid',
        title: 'Ticket Not Found',
        subtitle: `No ticket with code "${normalizedToken}" was found for ${activeEvent.name}. It may be fake or for a different trip.`,
        token: normalizedToken,
        mode,
        timestamp: nowIso,
      };
    }

    if (match.paymentStatus !== 'paid') {
      if (state.soundEnabled) playErrorSound();
      recordLog({
        eventId: activeEvent.id,
        participantId: match.id,
        participantName: match.name,
        qrToken: match.qrToken,
        mode,
        outcome: 'unpaid',
        message: 'Blocked — payment not completed',
      });
      return {
        outcome: 'unpaid',
        title: `Payment Needed — ${match.name}`,
        subtitle: `${match.name} has not paid yet. Please collect payment and mark them as Paid before boarding.`,
        token: match.qrToken,
        mode,
        timestamp: nowIso,
      };
    }

    if (mode === 'departure') {
      if (match.departedAt) {
        if (state.soundEnabled) playDuplicateSound();
        const firstTime = new Date(match.departedAt).toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        });
        recordLog({
          eventId: activeEvent.id,
          participantId: match.id,
          participantName: match.name,
          qrToken: match.qrToken,
          mode,
          outcome: 'duplicate',
          message: `Reused ticket — ${match.name} already scanned at ${firstTime}`,
        });
        return {
          outcome: 'duplicate',
          title: `Already Checked In — ${match.name}`,
          subtitle: `${match.name}'s ticket${match.seatOrGroup ? ` (${match.seatOrGroup})` : ''} was already scanned for departure at ${firstTime}.`,
          token: match.qrToken,
          mode,
          timestamp: nowIso,
        };
      }

      if (state.soundEnabled) playSuccessSound();
      setState((prev) => ({
        ...prev,
        participants: prev.participants.map((p) =>
          p.id === match.id ? { ...p, departedAt: nowIso } : p
        ),
        scanLogs: [
          {
            id: generateId('log'),
            eventId: activeEvent.id,
            participantId: match.id,
            participantName: match.name,
            qrToken: match.qrToken,
            mode,
            outcome: 'verified' as const,
            message: `Departure verified${match.seatOrGroup ? ` (${match.seatOrGroup})` : ''}`,
            timestamp: nowIso,
          },
          ...prev.scanLogs,
        ].slice(0, 200),
      }));
      return {
        outcome: 'verified',
        title: `Verified — ${match.name}`,
        subtitle: `Paid & cleared for boarding${match.seatOrGroup ? ` • ${match.seatOrGroup}` : ''}.`,
        token: match.qrToken,
        mode,
        timestamp: nowIso,
      };
    }

    // Return mode
    if (match.returnedAt) {
      if (state.soundEnabled) playDuplicateSound();
      const firstReturn = new Date(match.returnedAt).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      });
      recordLog({
        eventId: activeEvent.id,
        participantId: match.id,
        participantName: match.name,
        qrToken: match.qrToken,
        mode,
        outcome: 'duplicate',
        message: `Reused return ticket — ${match.name} already scanned at ${firstReturn}`,
      });
      return {
        outcome: 'duplicate',
        title: `Already Checked Back In — ${match.name}`,
        subtitle: `${match.name}'s ticket${match.seatOrGroup ? ` (${match.seatOrGroup})` : ''} was already scanned for return at ${firstReturn}.`,
        token: match.qrToken,
        mode,
        timestamp: nowIso,
      };
    }

    if (state.soundEnabled) playSuccessSound();
    setState((prev) => ({
      ...prev,
      participants: prev.participants.map((p) =>
        p.id === match.id ? { ...p, returnedAt: nowIso } : p
      ),
      scanLogs: [
        {
          id: generateId('log'),
          eventId: activeEvent.id,
          participantId: match.id,
          participantName: match.name,
          qrToken: match.qrToken,
          mode,
          outcome: 'verified' as const,
          message: match.departedAt
            ? 'Return journey verified'
            : 'Return verified (no prior departure scan)',
          timestamp: nowIso,
        },
        ...prev.scanLogs,
      ].slice(0, 200),
    }));
    return {
      outcome: 'verified',
      title: `Return Verified — ${match.name}`,
      subtitle: match.departedAt
        ? 'Checked back in for return journey.'
        : 'Checked in for return (note: no prior departure scan).',
      token: match.qrToken,
      mode,
      timestamp: nowIso,
    };
  };

  const navItems: { id: AppView; label: string; icon: typeof LayoutDashboard }[] = [
    { id: 'dashboard', label: 'Overview', icon: LayoutDashboard },
    { id: 'participants', label: 'People', icon: Users },
    { id: 'scanner', label: 'Scanner', icon: ScanLine },
    { id: 'events', label: 'Events', icon: CalendarRange },
    { id: 'logs', label: 'Audit Log', icon: ClipboardList },
  ];

  const currentLabel = navItems.find((n) => n.id === view)?.label ?? 'Overview';

  return (
    <div className="min-h-screen overflow-x-hidden bg-[#FAFAFA] text-zinc-950 pb-20 md:flex md:pb-0">
      {/* Desktop Sidebar */}
      <aside className="hidden w-60 shrink-0 flex-col justify-between border-r border-zinc-200/80 bg-white px-3 py-4 md:flex print:hidden">
        <div>
          {/* Brand */}
          <div className="flex items-center gap-2.5 px-2.5 py-1">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-zinc-950 text-white">
              <QrCode className="h-4 w-4" />
            </div>
            <span className="text-[14px] font-semibold tracking-tight text-zinc-950">PassFlow</span>
          </div>

          {/* Quick Event Switcher */}
          {state.events.length > 0 && (
            <div className="mt-4 px-1">
              <label htmlFor="sidebar-event-select" className="sr-only">
                Active Event
              </label>
              <div className="relative">
                <select
                  id="sidebar-event-select"
                  value={activeEvent?.id ?? ''}
                  onChange={(e) => setState((prev) => ({ ...prev, activeEventId: e.target.value }))}
                  className="w-full appearance-none truncate rounded-lg border border-zinc-200 bg-zinc-50/70 py-1.5 pr-7 pl-2.5 text-xs font-medium text-zinc-800 outline-none transition hover:border-zinc-300 focus:border-zinc-400"
                >
                  {state.events.map((evt) => (
                    <option key={evt.id} value={evt.id}>
                      {evt.name}
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute top-1/2 right-2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
              </div>
            </div>
          )}

          {/* Nav */}
          <nav className="mt-5 space-y-0.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = view === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavigate(item.id)}
                  className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] transition ${
                    active
                      ? 'bg-zinc-100 font-semibold text-zinc-950'
                      : 'font-medium text-zinc-600 hover:bg-zinc-50 hover:text-zinc-900'
                  }`}
                >
                  <Icon className={`h-4 w-4 ${active ? 'text-zinc-950' : 'text-zinc-400'}`} />
                  {item.label}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="border-t border-zinc-100 pt-3">
          <button
            type="button"
            onClick={() => {
              const seed = createSeedState();
              setState(seed);
              setView('dashboard');
            }}
            className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-600 transition hover:bg-zinc-50 hover:text-zinc-900"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Demo Data
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className={`flex min-w-0 flex-1 flex-col ${selectedPass ? 'print:hidden' : ''}`}>
        {/* Sticky Top Bar */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-zinc-200/80 bg-white/90 px-4 backdrop-blur-md sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-zinc-950 text-white md:hidden">
              <QrCode className="h-3.5 w-3.5" />
            </div>
            <div className="flex min-w-0 items-center gap-2 text-sm">
              {state.events.length > 1 ? (
                <select
                  aria-label="Switch active event"
                  value={activeEvent?.id ?? ''}
                  onChange={(e) => setState((prev) => ({ ...prev, activeEventId: e.target.value }))}
                  className="max-w-[160px] truncate rounded-md border border-zinc-200 bg-zinc-50 px-2 py-1 text-xs font-semibold text-zinc-950 outline-none md:hidden"
                >
                  {state.events.map((evt) => (
                    <option key={evt.id} value={evt.id}>
                      {evt.name}
                    </option>
                  ))}
                </select>
              ) : null}
              <span
                className={`truncate font-semibold text-zinc-950 ${
                  state.events.length > 1 ? 'hidden md:inline' : ''
                }`}
              >
                {activeEvent ? activeEvent.name : 'PassFlow'}
              </span>
              <span className="hidden text-zinc-300 sm:inline">/</span>
              <span className="hidden text-zinc-500 sm:inline">{currentLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleNavigate('scanner')}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-zinc-950 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-zinc-800"
            >
              <ScanLine className="h-3.5 w-3.5" />
              Open Scanner
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-5xl flex-1 p-4 sm:p-6">
          {view === 'dashboard' && (
            <DashboardView
              event={activeEvent}
              participants={eventParticipants}
              scanLogs={eventLogs}
              onNavigate={handleNavigate}
            />
          )}
          {view === 'events' && (
            <EventsView
              events={state.events}
              participants={state.participants}
              activeEventId={activeEvent?.id ?? null}
              onSelectEvent={(id) => setState((prev) => ({ ...prev, activeEventId: id }))}
              onCreateEvent={handleCreateEvent}
              onDeleteEvent={handleDeleteEvent}
            />
          )}
          {view === 'participants' && (
            <ParticipantsView
              event={activeEvent}
              participants={eventParticipants}
              onAddParticipant={handleAddParticipant}
              onTogglePayment={handleTogglePayment}
              onDeleteParticipant={handleDeleteParticipant}
              onViewPass={(p) => setSelectedPass(p)}
              onBuildShareLink={buildShareLink}
            />
          )}
          {view === 'scanner' && (
            <ScannerView
              event={activeEvent}
              participants={eventParticipants}
              scanMode={scanMode}
              soundEnabled={state.soundEnabled}
              onChangeMode={setScanMode}
              onToggleSound={() =>
                setState((prev) => ({ ...prev, soundEnabled: !prev.soundEnabled }))
              }
              onProcessScan={handleProcessScan}
            />
          )}
          {view === 'logs' && (
            <LogsView
              event={activeEvent}
              logs={eventLogs}
              onClearLogs={() => {
                if (!activeEvent) return;
                setState((prev) => ({
                  ...prev,
                  scanLogs: prev.scanLogs.filter((l) => l.eventId !== activeEvent.id),
                }));
              }}
            />
          )}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="fixed right-0 bottom-0 left-0 z-40 grid grid-cols-5 border-t border-zinc-200 bg-white/95 px-1 py-1.5 backdrop-blur-md md:hidden print:hidden">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = view === item.id;
          const isScan = item.id === 'scanner';
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavigate(item.id)}
              className={`flex flex-col items-center justify-center gap-0.5 rounded-lg py-1 text-[11px] font-medium transition ${
                active ? 'text-zinc-950' : 'text-zinc-500'
              }`}
            >
              <div
                className={`flex h-7 w-7 items-center justify-center rounded-lg ${
                  isScan
                    ? 'bg-zinc-950 text-white'
                    : active
                      ? 'bg-zinc-100 text-zinc-950'
                      : ''
                }`}
              >
                <Icon className="h-4 w-4" />
              </div>
              <span className="truncate">{item.id === 'logs' ? 'Logs' : item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Digital QR Pass Modal */}
      {selectedPass && activeEvent && (
        <QrPassModal
          participant={selectedPass}
          event={activeEvent}
          shareUrl={buildShareLink(selectedPass)}
          onOpenTicketPage={() => {
            const data = buildShareData(selectedPass, activeEvent);
            const encoded = encodeShareTicket(data);
            window.history.replaceState({}, '', `?ticket=${encoded}`);
            setSelectedPass(null);
            setHasTicketParam(true);
            setSharedTicket(data);
          }}
          onClose={() => setSelectedPass(null)}
        />
      )}
    </div>
  );
}

export default App;
