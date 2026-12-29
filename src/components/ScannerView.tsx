import { useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import {
  AlertTriangle,
  CalendarRange,
  Camera,
  CameraOff,
  CheckCircle2,
  Keyboard,
  RotateCcw,
  Volume2,
  VolumeX,
  XCircle,
} from 'lucide-react';
import type { EventItem, Participant, ScanMode, ScanOutcome } from '../types';
import { unlockAudio } from '../utils/sound';
import { EmptyState } from './EmptyState';

export interface ScanFeedback {
  outcome: ScanOutcome;
  title: string;
  subtitle: string;
  token: string;
  mode: ScanMode;
  timestamp: string;
}

interface ScannerViewProps {
  event: EventItem | null;
  participants: Participant[];
  scanMode: ScanMode;
  soundEnabled: boolean;
  onChangeMode: (mode: ScanMode) => void;
  onToggleSound: () => void;
  onProcessScan: (token: string, mode: ScanMode) => ScanFeedback | Promise<ScanFeedback>;
  onGoToEvents: () => void;
}

const SCANNER_ELEMENT_ID = 'passflow-qr-reader';

export function ScannerView({
  event,
  participants,
  scanMode,
  soundEnabled,
  onChangeMode,
  onToggleSound,
  onProcessScan,
  onGoToEvents,
}: ScannerViewProps) {
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [manualCode, setManualCode] = useState('');
  const [feedback, setFeedback] = useState<ScanFeedback | null>(null);
  const [sessionHistory, setSessionHistory] = useState<ScanFeedback[]>([]);

  const scannerRef = useRef<Html5Qrcode | null>(null);
  const lastFrameRef = useRef<{ token: string; time: number }>({ token: '', time: 0 });
  const busyRef = useRef(false);
  const onProcessScanRef = useRef(onProcessScan);
  const scanModeRef = useRef(scanMode);

  useEffect(() => {
    onProcessScanRef.current = onProcessScan;
  }, [onProcessScan]);

  useEffect(() => {
    scanModeRef.current = scanMode;
  }, [scanMode]);

  useEffect(() => {
    if (!feedback) return;
    const durationMs = feedback.outcome === 'verified' ? 4000 : 6000;
    const timer = window.setTimeout(() => {
      setFeedback(null);
    }, durationMs);
    return () => window.clearTimeout(timer);
  }, [feedback]);

  const stopCamera = async () => {
    const instance = scannerRef.current;
    if (instance) {
      try {
        if (instance.isScanning) {
          await instance.stop();
        }
        instance.clear();
      } catch {
        // Ignore cleanup errors
      }
      scannerRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    return () => {
      void stopCamera();
    };
  }, []);

  const recordOutcome = (result: ScanFeedback) => {
    setFeedback(result);
    setSessionHistory((prev) => [result, ...prev].slice(0, 4));
  };

  const processScan = (token: string, mode: ScanMode) => {
    if (busyRef.current) return;
    busyRef.current = true;
    void Promise.resolve()
      .then(() => onProcessScanRef.current(token, mode))
      .then((result) => recordOutcome(result))
      .catch(() => {
        recordOutcome({
          outcome: 'invalid',
          title: 'Scan Not Processed',
          subtitle: 'Could not verify this ticket right now. Please try again.',
          token: token.slice(0, 64),
          mode,
          timestamp: new Date().toISOString(),
        });
      })
      .finally(() => {
        busyRef.current = false;
      });
  };

  const startCamera = async () => {
    unlockAudio();
    setCameraError(null);

    try {
      await stopCamera();
      const html5Qr = new Html5Qrcode(SCANNER_ELEMENT_ID);
      scannerRef.current = html5Qr;

      await html5Qr.start(
        { facingMode: 'environment' },
        {
          fps: 10,
          qrbox: { width: 230, height: 230 },
          aspectRatio: 1,
        },
        (decodedText) => {
          const clean = decodedText.trim();
          const now = Date.now();
          if (clean === lastFrameRef.current.token && now - lastFrameRef.current.time < 2500) {
            return;
          }
          lastFrameRef.current = { token: clean, time: now };
          processScan(clean, scanModeRef.current);
        },
        () => {}
      );

      setCameraActive(true);
    } catch {
      setCameraError(
        "We couldn't open your camera. Please allow camera access in your browser settings, or type the ticket number below instead."
      );
      setCameraActive(false);
    }
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    unlockAudio();
    const clean = manualCode.trim();
    if (!clean) return;
    processScan(clean, scanMode);
    setManualCode('');
  };

  if (!event) {
    return (
      <EmptyState
        icon={<CalendarRange className="h-5 w-5" />}
        title="No active event to scan"
        description="Create or select an event first so the gate scanner knows which participant list and security key to verify against."
        actionLabel="Go to Events"
        onAction={onGoToEvents}
      />
    );
  }

  const paidCount = participants.filter((p) => p.paymentStatus === 'paid').length;
  const boardedCount = participants.filter((p) => Boolean(p.departedAt)).length;
  const returnedCount = participants.filter((p) => Boolean(p.returnedAt)).length;
  const missingReturnees = participants.filter((p) => Boolean(p.departedAt) && !p.returnedAt);

  const isReturn = scanMode === 'return';

  return (
    <div className="mx-auto max-w-xl space-y-4">
      {/* Mode Switcher & Sound */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-zinc-200/80 bg-white p-2.5">
        <div className="flex w-full min-w-0 items-center gap-1 rounded-lg bg-zinc-100 p-1 sm:w-auto sm:flex-1">
          <button
            type="button"
            onClick={() => {
              unlockAudio();
              onChangeMode('departure');
              setFeedback(null);
            }}
            className={`flex-1 rounded-md px-3 py-1.5 text-xs font-medium transition ${
              !isReturn
                ? 'bg-white text-zinc-950 shadow-2xs'
                : 'text-zinc-600 hover:text-zinc-900'
            }`}
          >
            {event.type === 'round-trip' ? 'Departure' : 'Check-In'}
          </button>

          {event.type === 'round-trip' && (
            <button
              type="button"
              onClick={() => {
                unlockAudio();
                onChangeMode('return');
                setFeedback(null);
              }}
              className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition ${
                isReturn
                  ? 'bg-white text-sky-700 shadow-2xs'
                  : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              <RotateCcw className="h-3 w-3" />
              Return Leg
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => {
            unlockAudio();
            onToggleSound();
          }}
          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
            soundEnabled
              ? 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50'
              : 'border-amber-200 bg-amber-50 text-amber-800'
          }`}
        >
          {soundEnabled ? <Volume2 className="h-3.5 w-3.5 text-zinc-600" /> : <VolumeX className="h-3.5 w-3.5" />}
          {soundEnabled ? 'Sound On' : 'Muted'}
        </button>
      </div>

      {/* Compact Live Tally Strip */}
      <div className="flex items-center justify-between rounded-xl border border-zinc-200/80 bg-white px-4 py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            className={`h-2 w-2 shrink-0 rounded-full ${isReturn ? 'bg-sky-500' : 'bg-zinc-950'}`}
          />
          <div className="min-w-0">
            <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
              {isReturn ? 'Return Journey' : 'Departure Boarding'}
            </p>
            <p className="truncate text-xs font-semibold text-zinc-900">{event.name}</p>
          </div>
        </div>
        <div className="text-right tabular-nums">
          <p className="text-lg font-semibold leading-none text-zinc-950">
            {isReturn ? `${returnedCount} / ${boardedCount}` : `${boardedCount} / ${paidCount}`}
          </p>
          <p className="mt-1 text-[11px] text-zinc-500">
            {isReturn ? 'Returned' : 'Boarded'}
          </p>
        </div>
      </div>

      {/* Scan Result Banner (auto-hides after 4s–6s) */}
      {feedback && (
        <div
          key={feedback.timestamp + feedback.token}
          role="status"
          className={`animate-enter overflow-hidden rounded-xl border border-l-4 bg-white shadow-xs ${
            feedback.outcome === 'verified'
              ? 'border-zinc-200 border-l-emerald-500'
              : feedback.outcome === 'duplicate'
                ? 'border-amber-200 border-l-amber-500 bg-amber-50/40'
                : 'border-rose-200 border-l-rose-500 bg-rose-50/40'
          }`}
        >
          <div className="flex items-start justify-between gap-3 p-4">
            <div className="flex items-start gap-3">
              {feedback.outcome === 'verified' && (
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
              )}
              {feedback.outcome === 'duplicate' && (
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
              )}
              {(feedback.outcome === 'unpaid' || feedback.outcome === 'invalid') && (
                <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
              )}
              <div>
                <p className="text-sm font-semibold text-zinc-950">{feedback.title}</p>
                <p className="mt-0.5 text-xs text-zinc-600">{feedback.subtitle}</p>
                <p className="mt-1 font-mono-code text-[11px] text-zinc-400">
                  {feedback.token} · {new Date(feedback.timestamp).toLocaleTimeString()}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="rounded px-2 py-1 text-xs font-medium text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900"
            >
              Dismiss
            </button>
          </div>
          <div className="h-0.5 w-full bg-zinc-100">
            <div
              className={`h-full origin-left ${
                feedback.outcome === 'verified'
                  ? 'bg-emerald-500'
                  : feedback.outcome === 'duplicate'
                    ? 'bg-amber-500'
                    : 'bg-rose-500'
              }`}
              style={{
                animation: `shrink-x ${feedback.outcome === 'verified' ? 4 : 6}s linear forwards`,
              }}
            />
          </div>
        </div>
      )}

      {/* Camera Viewfinder */}
      <div className="overflow-hidden rounded-xl border border-zinc-200/80 bg-zinc-950 text-white">
        <div className="relative flex min-h-[260px] flex-col items-center justify-center p-4">
          <div id={SCANNER_ELEMENT_ID} className="w-full max-w-sm overflow-hidden rounded-lg" />

          {!cameraActive && (
            <div className="relative flex flex-col items-center px-8 py-6 text-center">
              {/* Subtle Corner Reticle */}
              <span className="pointer-events-none absolute top-0 left-0 h-4 w-4 rounded-tl-md border-t-2 border-l-2 border-zinc-700" />
              <span className="pointer-events-none absolute top-0 right-0 h-4 w-4 rounded-tr-md border-t-2 border-r-2 border-zinc-700" />
              <span className="pointer-events-none absolute bottom-0 left-0 h-4 w-4 rounded-bl-md border-b-2 border-l-2 border-zinc-700" />
              <span className="pointer-events-none absolute right-0 bottom-0 h-4 w-4 rounded-br-md border-r-2 border-b-2 border-zinc-700" />

              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/10 text-zinc-200">
                <Camera className="h-5 w-5" />
              </div>
              <p className="mt-3 text-sm font-medium">Camera Scanner</p>
              <p className="mt-1 max-w-xs text-xs text-zinc-400">
                Activate your device&apos;s rear camera to scan participant QR passes.
              </p>
              <button
                type="button"
                onClick={startCamera}
                className="mt-4 inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-zinc-200"
              >
                <Camera className="h-3.5 w-3.5" />
                Start Camera
              </button>
            </div>
          )}

          {cameraError && (
            <p className="mt-3 max-w-md rounded-lg bg-rose-500/15 px-3 py-2 text-center text-xs text-rose-200">
              {cameraError}
            </p>
          )}
        </div>

        {cameraActive && (
          <div className="flex items-center justify-between border-t border-white/10 bg-zinc-900 px-4 py-2.5">
            <span className="flex items-center gap-2 text-xs text-zinc-300">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              Listening for {isReturn ? 'Return' : 'Departure'} QR
            </span>
            <button
              type="button"
              onClick={() => void stopCamera()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1 text-xs font-medium text-white hover:bg-white/20"
            >
              <CameraOff className="h-3.5 w-3.5" />
              Stop
            </button>
          </div>
        )}
      </div>

      {/* Manual Code Entry */}
      <form
        onSubmit={handleManualSubmit}
        className="flex flex-col gap-2 rounded-xl border border-zinc-200/80 bg-white p-3 sm:flex-row sm:items-center"
      >
        <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-500 sm:shrink-0">
          <Keyboard className="h-3.5 w-3.5 text-zinc-400" />
          Ticket #:
        </div>
        <input
          type="text"
          value={manualCode}
          onChange={(e) => setManualCode(e.target.value)}
          placeholder="Type ticket number (e.g., PF-LAKE-ABCD-EFGH-JKLM-NPQR)"
          className="flex-1 rounded-lg border border-zinc-200 bg-zinc-50/70 px-3 py-1.5 font-mono-code text-xs uppercase outline-none focus:border-zinc-400 focus:bg-white"
        />
        <button
          type="submit"
          className="rounded-lg bg-zinc-950 px-3.5 py-1.5 text-xs font-medium text-white transition hover:bg-zinc-800"
        >
          Check
        </button>
      </form>

      {/* Session Gate Mini-Feed */}
      {sessionHistory.length > 0 && (
        <div className="rounded-xl border border-zinc-200/80 bg-white">
          <div className="border-b border-zinc-100 px-4 py-2.5">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              Recent Gate Scans
            </h3>
          </div>
          <ul className="divide-y divide-zinc-100">
            {sessionHistory.map((item, idx) => (
              <li key={`${item.timestamp}-${idx}`} className="flex items-center justify-between gap-2 px-4 py-2 text-xs">
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                      item.outcome === 'verified'
                        ? 'bg-emerald-500'
                        : item.outcome === 'duplicate'
                          ? 'bg-amber-500'
                          : 'bg-rose-500'
                    }`}
                  />
                  <span className="truncate font-medium text-zinc-900">{item.title}</span>
                </div>
                <span className="shrink-0 font-mono-code text-[11px] text-zinc-400">
                  {new Date(item.timestamp).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                  })}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Missing Returnees (Return Mode) */}
      {isReturn && (
        <div className="rounded-xl border border-zinc-200/80 bg-white p-4">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-700">
              Awaiting Return Scan ({missingReturnees.length})
            </h3>
            <span className="text-xs text-zinc-400">Boarded on departure</span>
          </div>
          {missingReturnees.length === 0 ? (
            <p className="mt-2 text-xs text-emerald-700">
              {boardedCount === 0
                ? 'No departure scans recorded yet.'
                : 'All boarded travelers have returned.'}
            </p>
          ) : (
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {missingReturnees.map((p) => (
                <span
                  key={p.id}
                  className="inline-flex items-center gap-1 rounded-md border border-amber-200/80 bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800"
                >
                  {p.name}
                  {p.seatOrGroup ? <span className="text-amber-600">({p.seatOrGroup})</span> : null}
                </span>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
