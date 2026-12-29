import { useEffect, useRef, useState } from 'react';
import {
  CalendarRange,
  ClipboardList,
  KeyRound,
  LayoutDashboard,
  LogOut,
  QrCode,
  RefreshCw,
  ScanLine,
  Users,
} from 'lucide-react';
import { AccountModal } from './components/AccountModal';
import {
  ForgotPasswordPage,
  LoginPage,
  ResetPasswordPage,
  SignupPage,
} from './components/AuthPages';
import { DashboardView } from './components/DashboardView';
import { EventsView } from './components/EventsView';
import { GuideLogoIcon } from './components/GuideLogoIcon';
import { HelpAssistantDrawer } from './components/HelpAssistantDrawer';
import { InfoPage, type InfoRoute } from './components/InfoPages';
import { LandingPage } from './components/LandingPage';
import { LogsView } from './components/LogsView';
import { ParticipantsView, type ParticipantDraft } from './components/ParticipantsView';
import { QrPassModal } from './components/QrPassModal';
import { ScannerView, type ScanFeedback } from './components/ScannerView';
import { SelectDropdown } from './components/SelectDropdown';
import { NotFoundPage } from './components/StatusPages';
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
  getActiveSession,
  logoutUser,
  onAuthChange,
  type AuthSession,
} from './utils/auth';
import {
  createSignedQrPayload,
  generateSigningSecret,
  verifyScannedQrInput,
} from './utils/cryptoTicket';
import {
  bulkInsertParticipantsInDb,
  clearEventLogsInDb,
  deleteEventInDb,
  deleteParticipantInDb,
  fetchPublicTicket,
  fetchUserWorkspace,
  insertEventInDb,
  insertParticipantInDb,
  insertScanLogInDb,
  scanTicketInDb,
  updateEventInDb,
  updateParticipantInDb,
  updateParticipantPaymentInDb,
  updateParticipantScanInDb,
  type ServerScanResult,
} from './utils/db';
import { enqueueOfflineOp, flushOfflineQueue, loadOfflineQueue } from './utils/offlineQueue';
import { playDuplicateSound, playErrorSound, playSuccessSound } from './utils/sound';
import { createEmptyState, generateQrToken } from './utils/storage';

function normalizePath(pathname: string): string {
  if (pathname.length > 1 && pathname.endsWith('/')) {
    return pathname.slice(0, -1);
  }
  return pathname || '/';
}

function isOrganizerRoute(path: string): boolean {
  return (
    path === '/app' ||
    path.startsWith('/app/') ||
    path === '/dashboard' ||
    path.startsWith('/dashboard/')
  );
}

function sanitizeNextPath(rawNext: string | null | undefined): string {
  if (!rawNext) return '/app';
  const trimmed = rawNext.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.startsWith('/\\')) {
    return '/app';
  }
  if (trimmed.includes('\\') || /^\/[a-zA-Z][a-zA-Z\d+.-]*:/.test(trimmed)) {
    return '/app';
  }
  return trimmed;
}

export function App() {
  const [routePath, setRoutePath] = useState<string>(() =>
    typeof window !== 'undefined' ? normalizePath(window.location.pathname) : '/'
  );
  const [session, setSession] = useState<AuthSession | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [workspaceLoading, setWorkspaceLoading] = useState(false);
  const [dbError, setDbError] = useState<string | null>(null);
  const [state, setState] = useState<AppState>(() => createEmptyState());
  const [view, setView] = useState<AppView>('dashboard');
  const [scanMode, setScanMode] = useState<ScanMode>('departure');
  const [selectedPass, setSelectedPass] = useState<Participant | null>(null);
  const [showAccountModal, setShowAccountModal] = useState(false);
  const [showAssistant, setShowAssistant] = useState(false);
  const lastAssistantEventRef = useRef<EventItem | null>(null);
  const [offlinePendingCount, setOfflinePendingCount] = useState(0);
  const [hasTicketParam, setHasTicketParam] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).has('t');
  });
  const [ticketLoading, setTicketLoading] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).has('t');
  });
  const [sharedTicket, setSharedTicket] = useState<SharedTicketData | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const shortToken = new URLSearchParams(window.location.search).get('t');
    if (!shortToken) return;
    let cancelled = false;
    void fetchPublicTicket(shortToken)
      .then((ticket) => {
        if (!cancelled) {
          setSharedTicket(ticket);
          setTicketLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setSharedTicket(null);
          setTicketLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let mounted = true;
    void getActiveSession().then((initial) => {
      if (!mounted) return;
      setSession(initial);
      setAuthReady(true);
    });

    const unsub = onAuthChange((next) => {
      if (!mounted) return;
      setSession(next);
      setAuthReady(true);
    });

    return () => {
      mounted = false;
      unsub();
    };
  }, []);

  useEffect(() => {
    if (!session) {
      setState(createEmptyState());
      return;
    }

    let cancelled = false;
    setWorkspaceLoading(true);
    setDbError(null);
    setOfflinePendingCount(loadOfflineQueue(session.userId).length);

    void flushOfflineQueue(session.userId)
      .then((remaining) => {
        if (!cancelled) setOfflinePendingCount(remaining);
        return fetchUserWorkspace(session.userId);
      })
      .then((loaded) => {
        if (!cancelled) {
          setState(loaded);
          setWorkspaceLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setDbError(err instanceof Error ? err.message : 'Unable to load your workspace.');
          setWorkspaceLoading(false);
        }
      });

    const handleOnline = () => {
      void flushOfflineQueue(session.userId).then((remaining) => {
        if (!cancelled) setOfflinePendingCount(remaining);
      });
    };
    window.addEventListener('online', handleOnline);

    return () => {
      cancelled = true;
      window.removeEventListener('online', handleOnline);
    };
  }, [session?.userId]);

  useEffect(() => {
    const handlePopState = () => {
      setRoutePath(normalizePath(window.location.pathname));
      const token = new URLSearchParams(window.location.search).get('t');
      setHasTicketParam(Boolean(token));
      if (!token) {
        setSharedTicket(null);
        setTicketLoading(false);
        return;
      }
      setTicketLoading(true);
      void fetchPublicTicket(token)
        .then((ticket) => {
          setSharedTicket(ticket);
          setTicketLoading(false);
        })
        .catch(() => {
          setSharedTicket(null);
          setTicketLoading(false);
        });
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    if (!authReady || session) return;
    if (isOrganizerRoute(routePath)) {
      const fullPath =
        typeof window !== 'undefined'
          ? `${window.location.pathname}${window.location.search}`
          : routePath;
      const target = `/login?next=${encodeURIComponent(fullPath)}`;
      window.history.replaceState({}, '', target);
      setRoutePath('/login');
    }
  }, [authReady, session, routePath]);

  const navigateRoute = (path: string) => {
    const normalized = normalizePath(path);
    if (window.location.pathname !== normalized || window.location.search) {
      window.history.pushState({}, '', normalized);
    }
    setRoutePath(normalized);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  const handleAuthSuccess = (nextSession: AuthSession) => {
    setSession(nextSession);
    setView('dashboard');
    const rawNext =
      typeof window !== 'undefined'
        ? new URLSearchParams(window.location.search).get('next')
        : null;
    navigateRoute(sanitizeNextPath(rawNext));
  };

  const handleLogout = () => {
    void logoutUser().then(() => {
      setSession(null);
      setState(createEmptyState());
      setSelectedPass(null);
      navigateRoute('/');
    });
  };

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

  const buildShareLink = (participant: Participant): string => {
    return `${window.location.origin}/?t=${encodeURIComponent(participant.qrToken)}`;
  };

  // Public ticket routes (no login required)
  if (hasTicketParam && ticketLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FAFAFA] p-4 text-xs text-zinc-500">
        Loading your ticket...
      </div>
    );
  }

  if (hasTicketParam && !sharedTicket) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FAFAFA] p-4 text-zinc-950">
        <div className="w-full max-w-sm rounded-2xl border border-zinc-200 bg-white p-6 text-center shadow-sm">
          <p className="text-sm font-semibold text-rose-600">We couldn&apos;t open this ticket</p>
          <p className="mt-1.5 text-xs leading-relaxed text-zinc-500">
            This ticket link seems incomplete or damaged. Please ask the trip organizer to send you a
            fresh link.
          </p>
          <button
            type="button"
            onClick={() => {
              window.history.replaceState({}, '', '/');
              setHasTicketParam(false);
              setRoutePath('/');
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
          const target = session ? '/app' : '/';
          window.history.replaceState({}, '', target);
          setHasTicketParam(false);
          setSharedTicket(null);
          setRoutePath(target);
        }}
      />
    );
  }

  // Public marketing, legal & auth routes
  if (routePath === '/') {
    return (
      <LandingPage
        isAuthenticated={Boolean(session)}
        onNavigate={navigateRoute}
        onTryDemo={() => navigateRoute(session ? '/app' : '/login')}
      />
    );
  }

  const infoRoutes: InfoRoute[] = [
    '/how-it-works',
    '/privacy',
    '/terms',
    '/cookies',
    '/security',
    '/help',
  ];
  if (infoRoutes.includes(routePath as InfoRoute)) {
    return (
      <InfoPage
        route={routePath as InfoRoute}
        isAuthenticated={Boolean(session)}
        onNavigate={navigateRoute}
      />
    );
  }

  if (routePath === '/login') {
    if (session) {
      return (
        <LandingPage
          isAuthenticated
          onNavigate={navigateRoute}
          onTryDemo={() => navigateRoute('/app')}
        />
      );
    }
    const resetBanner =
      typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).get('reset') === 'success'
        ? 'Your password has been updated. Please sign in with your new password.'
        : null;
    return <LoginPage onSuccess={handleAuthSuccess} onNavigate={navigateRoute} banner={resetBanner} />;
  }

  if (routePath === '/forgot-password') {
    return <ForgotPasswordPage onNavigate={navigateRoute} />;
  }

  if (routePath === '/reset-password') {
    return <ResetPasswordPage onNavigate={navigateRoute} />;
  }

  if (routePath === '/signup') {
    if (session) {
      return (
        <LandingPage
          isAuthenticated
          onNavigate={navigateRoute}
          onTryDemo={() => navigateRoute('/app')}
        />
      );
    }
    return <SignupPage onSuccess={handleAuthSuccess} onNavigate={navigateRoute} />;
  }

  if (!isOrganizerRoute(routePath)) {
    return <NotFoundPage onNavigate={navigateRoute} isAuthenticated={Boolean(session)} />;
  }

  if (!authReady || !session) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FAFAFA] text-xs text-zinc-500">
        {authReady ? 'Redirecting to sign in...' : 'Loading PassFlow...'}
      </div>
    );
  }

  const handleNavigate = (nextView: AppView, nextScanMode?: ScanMode) => {
    if (nextScanMode) setScanMode(nextScanMode);
    setView(nextView);
  };

  const handleCreateEventAsync = async (
    data: Omit<EventItem, 'id' | 'createdAt' | 'signingSecret'>
  ): Promise<EventItem> => {
    const secret = generateSigningSecret();
    setDbError(null);
    const created = await insertEventInDb(session.userId, { ...data, signingSecret: secret });
    lastAssistantEventRef.current = created;
    setState((prev) => ({
      ...prev,
      events: [created, ...prev.events],
      activeEventId: created.id,
    }));
    return created;
  };

  const handleCreateEvent = (data: Omit<EventItem, 'id' | 'createdAt' | 'signingSecret'>) => {
    void handleCreateEventAsync(data).catch((err) => {
      setDbError(err instanceof Error ? err.message : 'Failed to create event.');
    });
  };

  const handleUpdateEvent = (
    id: string,
    updates: Omit<EventItem, 'id' | 'createdAt' | 'signingSecret'>
  ) => {
    setDbError(null);
    void updateEventInDb(session.userId, id, updates)
      .then((updated) => {
        setState((prev) => ({
          ...prev,
          events: prev.events.map((evt) => (evt.id === id ? updated : evt)),
        }));
      })
      .catch((err) => {
        setDbError(err instanceof Error ? err.message : 'Failed to update event.');
      });
  };

  const handleDeleteEvent = (id: string) => {
    setDbError(null);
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
    void deleteEventInDb(session.userId, id).catch((err) => {
      setDbError(err instanceof Error ? err.message : 'Failed to delete event.');
    });
  };

  const handleAddParticipant = (data: ParticipantDraft) => {
    if (!activeEvent) return;
    setDbError(null);
    const id = crypto.randomUUID();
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

    void insertParticipantInDb(session.userId, {
      id,
      eventId: activeEvent.id,
      name: data.name,
      phone: data.phone,
      seatOrGroup: data.seatOrGroup,
      paymentStatus: data.paymentStatus,
      amountPaid: data.amountPaid,
      qrToken,
      qrPayload,
    })
      .then((created) => {
        setState((prev) => ({
          ...prev,
          participants: [created, ...prev.participants],
        }));
      })
      .catch((err) => {
        setDbError(err instanceof Error ? err.message : 'Failed to register participant.');
      });
  };

  const handleBulkImportParticipants = (items: ParticipantDraft[]) => {
    if (!activeEvent || items.length === 0) return;
    setDbError(null);
    const iat = Math.floor(Date.now() / 1000);
    const prepared = items.map((item) => {
      const id = crypto.randomUUID();
      const qrToken = generateQrToken(activeEvent.name);
      const qrPayload = createSignedQrPayload(
        { t: qrToken, e: activeEvent.id, p: id, n: item.name, iat },
        activeEvent.signingSecret
      );
      return {
        id,
        name: item.name,
        phone: item.phone,
        seatOrGroup: item.seatOrGroup,
        paymentStatus: item.paymentStatus,
        amountPaid: item.amountPaid,
        qrToken,
        qrPayload,
      };
    });

    void bulkInsertParticipantsInDb(session.userId, activeEvent.id, prepared)
      .then((createdList) => {
        setState((prev) => ({
          ...prev,
          participants: [...createdList, ...prev.participants],
        }));
      })
      .catch((err) => {
        setDbError(err instanceof Error ? err.message : 'Bulk CSV import failed.');
      });
  };

  const handleAddParticipantsFromAssistant = async (
    names: string[],
    paymentStatus: 'paid' | 'unpaid'
  ): Promise<number> => {
    const targetEvent =
      lastAssistantEventRef.current ??
      state.events.find((e) => e.id === state.activeEventId) ??
      state.events[0] ??
      null;
    if (!targetEvent || names.length === 0) {
      throw new Error('Please create or select an event first.');
    }
    const iat = Math.floor(Date.now() / 1000);
    const amount = paymentStatus === 'paid' ? Number(targetEvent.ticketPrice ?? 0) : 0;
    const prepared = names.map((personName) => {
      const id = crypto.randomUUID();
      const qrToken = generateQrToken(targetEvent.name);
      const qrPayload = createSignedQrPayload(
        { t: qrToken, e: targetEvent.id, p: id, n: personName, iat },
        targetEvent.signingSecret
      );
      return {
        id,
        name: personName,
        phone: '',
        seatOrGroup: '',
        paymentStatus,
        amountPaid: amount,
        qrToken,
        qrPayload,
      };
    });
    const createdList = await bulkInsertParticipantsInDb(session.userId, targetEvent.id, prepared);
    setState((prev) => ({
      ...prev,
      participants: [...createdList, ...prev.participants],
    }));
    return createdList.length;
  };

  const handleUpdateParticipant = (participantId: string, data: ParticipantDraft) => {
    setDbError(null);
    void updateParticipantInDb(session.userId, participantId, data)
      .then((updated) => {
        setState((prev) => ({
          ...prev,
          participants: prev.participants.map((p) => (p.id === participantId ? updated : p)),
        }));
      })
      .catch((err) => {
        setDbError(err instanceof Error ? err.message : 'Failed to update participant.');
      });
  };

  const handleTogglePayment = (participantId: string) => {
    const target = state.participants.find((p) => p.id === participantId);
    if (!target) return;
    const nextStatus: PaymentStatus = target.paymentStatus === 'paid' ? 'unpaid' : 'paid';
    const evt = state.events.find((e) => e.id === target.eventId);
    const nextAmount = nextStatus === 'paid' ? target.amountPaid || evt?.ticketPrice || 0 : 0;

    setState((prev) => ({
      ...prev,
      participants: prev.participants.map((p) =>
        p.id === participantId ? { ...p, paymentStatus: nextStatus, amountPaid: nextAmount } : p
      ),
    }));
    void updateParticipantPaymentInDb(session.userId, participantId, nextStatus, nextAmount).catch(
      (err) => {
        setDbError(err instanceof Error ? err.message : 'Failed to update payment status.');
      }
    );
  };

  const handleDeleteParticipant = (participantId: string) => {
    setState((prev) => ({
      ...prev,
      participants: prev.participants.filter((p) => p.id !== participantId),
    }));
    void deleteParticipantInDb(session.userId, participantId).catch((err) => {
      setDbError(err instanceof Error ? err.message : 'Failed to delete participant.');
    });
  };

  const handleProcessScan = async (rawInput: string, mode: ScanMode): Promise<ScanFeedback> => {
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

    const playOutcome = (outcome: ScanFeedback['outcome']) => {
      if (!state.soundEnabled) return;
      if (outcome === 'verified') playSuccessSound();
      else if (outcome === 'duplicate') playDuplicateSound();
      else playErrorSound();
    };

    const formatScanTime = (iso: string | null): string =>
      iso ? new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';

    const feedbackFromServer = (res: ServerScanResult): ScanFeedback => {
      const p = res.participant;
      const name = p?.name ?? 'Traveler';
      const seatSuffix = p?.seatOrGroup ? ` (${p.seatOrGroup})` : '';
      if (res.kind === 'fake') {
        return {
          outcome: 'invalid',
          title: 'Fake or Invalid Ticket',
          subtitle: res.reason ?? res.message,
          token: res.token || 'INVALID',
          mode,
          timestamp: res.timestamp,
        };
      }
      if (res.kind === 'not_found') {
        return {
          outcome: 'invalid',
          title: 'Ticket Not Found',
          subtitle: `No ticket with code "${res.token}" was found for ${activeEvent.name}. It may be fake or for a different trip.`,
          token: res.token,
          mode,
          timestamp: res.timestamp,
        };
      }
      if (res.kind === 'unpaid') {
        return {
          outcome: 'unpaid',
          title: `Payment Needed — ${name}`,
          subtitle: `${name} has not paid yet. Please collect payment and mark them as Paid before boarding.`,
          token: res.token,
          mode,
          timestamp: res.timestamp,
        };
      }
      if (res.kind === 'duplicate') {
        const firstTime = formatScanTime(res.firstScanAt);
        if (mode === 'departure') {
          return {
            outcome: 'duplicate',
            title: `Already Checked In — ${name}`,
            subtitle: `${name}'s ticket${seatSuffix} was already scanned for departure at ${firstTime}.`,
            token: res.token,
            mode,
            timestamp: res.timestamp,
          };
        }
        return {
          outcome: 'duplicate',
          title: `Already Checked Back In — ${name}`,
          subtitle: `${name}'s ticket${seatSuffix} was already scanned for return at ${firstTime}.`,
          token: res.token,
          mode,
          timestamp: res.timestamp,
        };
      }
      if (mode === 'departure') {
        return {
          outcome: 'verified',
          title: `Verified — ${name}`,
          subtitle: `Paid & cleared for boarding${p?.seatOrGroup ? ` • ${p.seatOrGroup}` : ''}.`,
          token: res.token,
          mode,
          timestamp: res.timestamp,
        };
      }
      return {
        outcome: 'verified',
        title: `Return Verified — ${name}`,
        subtitle: p?.departedAt
          ? 'Checked back in for return journey.'
          : 'Checked in for return (note: no prior departure scan).',
        token: res.token,
        mode,
        timestamp: res.timestamp,
      };
    };

    if (typeof navigator === 'undefined' || navigator.onLine !== false) {
      try {
        const result = await scanTicketInDb(activeEvent.id, rawInput, mode);
        playOutcome(result.outcome);
        if (result.participant || result.log) {
          setState((prev) => ({
            ...prev,
            participants: result.participant
              ? prev.participants.map((p) =>
                  p.id === result.participant!.id ? result.participant! : p
                )
              : prev.participants,
            scanLogs: result.log ? [result.log, ...prev.scanLogs].slice(0, 200) : prev.scanLogs,
          }));
        }
        return feedbackFromServer(result);
      } catch (err) {
        if (!(err instanceof TypeError)) {
          playOutcome('invalid');
          return {
            outcome: 'invalid',
            title: 'Scan Not Processed',
            subtitle:
              err instanceof Error
                ? err.message
                : 'The verification server could not process this scan. Please try again.',
            token: rawInput.trim().slice(0, 64),
            mode,
            timestamp: nowIso,
          };
        }
      }
    }

    // Offline fallback: verify locally and queue the result for sync once back online.
    const recordLog = (entry: Omit<ScanLogEntry, 'id' | 'timestamp'>) => {
      const tempId = crypto.randomUUID();
      const logItem: ScanLogEntry = {
        ...entry,
        id: tempId,
        timestamp: nowIso,
      };
      setState((prev) => ({
        ...prev,
        scanLogs: [logItem, ...prev.scanLogs].slice(0, 200),
      }));
      void insertScanLogInDb(session.userId, { ...entry, timestamp: nowIso }).catch(() => {
        const count = enqueueOfflineOp(session.userId, {
          kind: 'log',
          entry: { ...entry, timestamp: nowIso },
        });
        setOfflinePendingCount(count);
      });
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
      }));
      void updateParticipantScanInDb(session.userId, match.id, 'departed_at', nowIso).catch(
        () => {
          const count = enqueueOfflineOp(session.userId, {
            kind: 'scan',
            participantId: match.id,
            field: 'departed_at',
            timestamp: nowIso,
          });
          setOfflinePendingCount(count);
        }
      );
      recordLog({
        eventId: activeEvent.id,
        participantId: match.id,
        participantName: match.name,
        qrToken: match.qrToken,
        mode,
        outcome: 'verified',
        message: `Departure verified${match.seatOrGroup ? ` (${match.seatOrGroup})` : ''}`,
      });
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
    }));
    void updateParticipantScanInDb(session.userId, match.id, 'returned_at', nowIso).catch(() => {
      const count = enqueueOfflineOp(session.userId, {
        kind: 'scan',
        participantId: match.id,
        field: 'returned_at',
        timestamp: nowIso,
      });
      setOfflinePendingCount(count);
    });
    recordLog({
      eventId: activeEvent.id,
      participantId: match.id,
      participantName: match.name,
      qrToken: match.qrToken,
      mode,
      outcome: 'verified',
      message: match.departedAt
        ? 'Return journey verified'
        : 'Return verified (no prior departure scan)',
    });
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
          <button
            type="button"
            onClick={() => navigateRoute('/')}
            className="flex w-full items-center gap-2.5 px-2.5 py-1 text-left"
          >
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-zinc-950 text-white">
              <QrCode className="h-4 w-4" />
            </div>
            <span
              className="text-[15px] font-medium tracking-tight text-zinc-950"
              style={{ fontFamily: '"Outfit", "Inter", sans-serif' }}
            >
              PassFlow
            </span>
          </button>

          {/* Quick Event Switcher */}
          {state.events.length > 0 && (
            <div className="mt-4 px-1">
              <SelectDropdown
                ariaLabel="Active Event"
                variant="subtle"
                value={activeEvent?.id ?? ''}
                onChange={(id) => setState((prev) => ({ ...prev, activeEventId: id }))}
                options={state.events.map((evt) => ({
                  value: evt.id,
                  label: evt.name,
                  hint: evt.type === 'round-trip' ? 'Round-Trip' : 'Single-Entry',
                }))}
              />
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
                      ? 'bg-zinc-950 font-medium text-white shadow-2xs'
                      : 'font-medium text-zinc-600 hover:bg-zinc-100/80 hover:text-zinc-950'
                  }`}
                >
                  <Icon className={`h-4 w-4 ${active ? 'text-white' : 'text-zinc-400'}`} />
                  {item.label}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Account Footer */}
        <div className="border-t border-zinc-100 pt-3">
          <div className="flex items-center justify-between gap-2 rounded-lg bg-zinc-50 px-2.5 py-2">
            <button
              type="button"
              onClick={() => setShowAccountModal(true)}
              className="min-w-0 flex-1 text-left"
              title="Account settings & password"
            >
              <p className="truncate text-xs font-semibold text-zinc-900 hover:underline">
                {session.name}
              </p>
              <p className="truncate text-[11px] text-zinc-500">{session.email}</p>
            </button>
            <button
              type="button"
              onClick={handleLogout}
              title="Sign out"
              aria-label="Sign out"
              className="rounded-md p-1.5 text-zinc-400 transition hover:bg-zinc-200/70 hover:text-zinc-900"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className={`flex min-w-0 flex-1 flex-col ${selectedPass ? 'print:hidden' : ''}`}>
        {/* Sticky Top Bar */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-zinc-200/80 bg-white/90 px-4 backdrop-blur-md sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => navigateRoute('/')}
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-zinc-950 text-white md:hidden"
              aria-label="Home"
            >
              <QrCode className="h-3.5 w-3.5" />
            </button>
            <div className="flex min-w-0 items-center gap-2 text-sm">
              {state.events.length > 1 ? (
                <SelectDropdown
                  ariaLabel="Switch active event"
                  variant="subtle"
                  className="w-[155px] md:hidden"
                  menuClassName="w-56"
                  value={activeEvent?.id ?? ''}
                  onChange={(id) => setState((prev) => ({ ...prev, activeEventId: id }))}
                  options={state.events.map((evt) => ({
                    value: evt.id,
                    label: evt.name,
                    hint: evt.type === 'round-trip' ? 'Round-Trip' : 'Single-Entry',
                  }))}
                />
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
            {offlinePendingCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  void flushOfflineQueue(session.userId).then(setOfflinePendingCount);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-medium text-amber-800"
                title="Click to retry syncing offline scans"
              >
                <RefreshCw className="h-3 w-3" />
                {offlinePendingCount} pending sync
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowAccountModal(true)}
              title="Account settings"
              aria-label="Account settings"
              className="rounded-lg border border-zinc-200 bg-white p-1.5 text-zinc-600 transition hover:bg-zinc-50 md:hidden"
            >
              <KeyRound className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={handleLogout}
              title="Sign out"
              aria-label="Sign out"
              className="rounded-lg border border-zinc-200 bg-white p-1.5 text-zinc-600 transition hover:bg-zinc-50 md:hidden"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setShowAssistant(true)}
              aria-label="Ask PassFlow Guide"
              title="Ask PassFlow Guide for hints"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 transition hover:border-zinc-300 hover:bg-zinc-50 hover:text-zinc-950"
            >
              <GuideLogoIcon className="h-3.5 w-3.5 text-zinc-800" />
              <span className="hidden sm:inline">Ask Guide</span>
            </button>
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
          {dbError && (
            <div
              role="alert"
              className="mb-4 flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-700"
            >
              <span>{dbError}</span>
              <button
                type="button"
                onClick={() => setDbError(null)}
                className="font-medium underline"
              >
                Dismiss
              </button>
            </div>
          )}

          {workspaceLoading ? (
            <div className="rounded-xl border border-zinc-200/80 bg-white p-10 text-center text-xs text-zinc-500">
              Syncing your events and passes...
            </div>
          ) : (
            <>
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
                  onUpdateEvent={handleUpdateEvent}
                  onDeleteEvent={handleDeleteEvent}
                />
              )}
              {view === 'participants' && (
                <ParticipantsView
                  event={activeEvent}
                  participants={eventParticipants}
                  onAddParticipant={handleAddParticipant}
                  onBulkImport={handleBulkImportParticipants}
                  onUpdateParticipant={handleUpdateParticipant}
                  onTogglePayment={handleTogglePayment}
                  onDeleteParticipant={handleDeleteParticipant}
                  onViewPass={(p) => setSelectedPass(p)}
                  onBuildShareLink={buildShareLink}
                  onGoToEvents={() => handleNavigate('events')}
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
                  onGoToEvents={() => handleNavigate('events')}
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
                    void clearEventLogsInDb(session.userId, activeEvent.id).catch((err) => {
                      setDbError(err instanceof Error ? err.message : 'Failed to clear logs.');
                    });
                  }}
                  onGoToEvents={() => handleNavigate('events')}
                  onOpenScanner={() => handleNavigate('scanner')}
                />
              )}
            </>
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
            const token = selectedPass.qrToken;
            window.history.replaceState({}, '', `/?t=${encodeURIComponent(token)}`);
            setSelectedPass(null);
            setHasTicketParam(true);
            setTicketLoading(true);
            setSharedTicket(null);
            void fetchPublicTicket(token)
              .then((ticket) => {
                setSharedTicket(ticket);
                setTicketLoading(false);
              })
              .catch(() => {
                setSharedTicket(null);
                setTicketLoading(false);
              });
          }}
          onClose={() => setSelectedPass(null)}
        />
      )}

      {/* Account Settings Modal */}
      {showAccountModal && (
        <AccountModal session={session} onClose={() => setShowAccountModal(false)} />
      )}

      {/* TryHackMe-style Context-Aware AI Hint Assistant */}
      <HelpAssistantDrawer
        open={showAssistant}
        onClose={() => setShowAssistant(false)}
        currentView={view}
        onCreateEventFromAssistant={handleCreateEventAsync}
        onAddParticipantsFromAssistant={handleAddParticipantsFromAssistant}
        onNavigateView={(nextView) => setView(nextView)}
        context={{
          view,
          eventName: activeEvent?.name,
          eventType: activeEvent?.type,
          participantCount: eventParticipants.length,
          unpaidCount: eventParticipants.filter((p) => p.paymentStatus === 'unpaid').length,
          boardedCount: eventParticipants.filter((p) => Boolean(p.departedAt)).length,
          returnedCount: eventParticipants.filter((p) => Boolean(p.returnedAt)).length,
        }}
      />
    </div>
  );
}

export default App;
