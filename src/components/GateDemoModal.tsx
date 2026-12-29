import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  QrCode,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';

interface GateDemoModalProps {
  open: boolean;
  isDark: boolean;
  isAuthenticated: boolean;
  onClose: () => void;
  onCreateAccount: () => void;
}

type GateMode = 'departure' | 'return';
type DemoOutcome = 'verified' | 'duplicate' | 'invalid';

interface DemoScanResult {
  id: string;
  outcome: DemoOutcome;
  title: string;
  subtitle: string;
  badge?: string;
  token: string;
  mode: GateMode;
  time: string;
}

function formatNowTime(): string {
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function GateDemoModal({
  open,
  isDark,
  isAuthenticated,
  onClose,
  onCreateAccount,
}: GateDemoModalProps) {
  const [mode, setMode] = useState<GateMode>('departure');
  const [boardedCount, setBoardedCount] = useState(28);
  const [returnedCount, setReturnedCount] = useState(26);
  const [sophiaDeparted, setSophiaDeparted] = useState(false);
  const [sophiaReturned, setSophiaReturned] = useState(false);
  const [lastResult, setLastResult] = useState<DemoScanResult | null>(null);
  const [history, setHistory] = useState<DemoScanResult[]>([]);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  const pushResult = (entry: DemoScanResult) => {
    setLastResult(entry);
    setHistory((prev) => [entry, ...prev].slice(0, 8));
  };

  const handleScanValid = () => {
    const now = formatNowTime();
    if (mode === 'departure') {
      if (sophiaDeparted) {
        pushResult({
          id: `${Date.now()}-dup-sophia`,
          outcome: 'duplicate',
          title: 'Duplicate Blocked — Sophia Chen',
          subtitle: `Already boarded on Departure Gate at ${now}.`,
          token: 'PF-LAKE-6N2V5Q',
          mode,
          time: now,
        });
        return;
      }
      setSophiaDeparted(true);
      setBoardedCount((c) => Math.min(30, c + 1));
      pushResult({
        id: `${Date.now()}-valid-dep`,
        outcome: 'verified',
        title: 'Verified — Sophia Chen',
        subtitle: 'Paid · Seat B4 · Cleared for Departure',
        badge: 'HMAC-SHA256 verified',
        token: 'PF-LAKE-6N2V5Q',
        mode,
        time: now,
      });
      return;
    }

    if (sophiaReturned) {
      pushResult({
        id: `${Date.now()}-dup-sophia-ret`,
        outcome: 'duplicate',
        title: 'Duplicate Blocked — Sophia Chen',
        subtitle: `Already scanned on Return Gate at ${now}.`,
        token: 'PF-LAKE-6N2V5Q',
        mode,
        time: now,
      });
      return;
    }
    setSophiaReturned(true);
    setReturnedCount((c) => Math.min(28, c + 1));
    pushResult({
      id: `${Date.now()}-valid-ret`,
      outcome: 'verified',
      title: 'Return Verified — Sophia Chen',
      subtitle: 'Paid · Seat B4 · Checked in for Return',
      badge: 'HMAC-SHA256 verified',
      token: 'PF-LAKE-6N2V5Q',
      mode,
      time: now,
    });
  };

  const handleScanDuplicate = () => {
    const now = formatNowTime();
    pushResult({
      id: `${Date.now()}-dup-amara`,
      outcome: 'duplicate',
      title: 'Duplicate Blocked — Amara Okafor',
      subtitle: 'Reused screenshot — originally scanned at 07:18 AM.',
      token: 'PF-LAKE-4M8P2K',
      mode,
      time: now,
    });
  };

  const handleScanTampered = () => {
    const now = formatNowTime();
    pushResult({
      id: `${Date.now()}-invalid`,
      outcome: 'invalid',
      title: 'Invalid Signature — Blocked',
      subtitle: 'HMAC-SHA256 mismatch · Payload or seat was altered.',
      token: 'TAMPERED-QR',
      mode,
      time: now,
    });
  };

  const handleReset = () => {
    setMode('departure');
    setBoardedCount(28);
    setReturnedCount(26);
    setSophiaDeparted(false);
    setSophiaReturned(false);
    setLastResult(null);
    setHistory([]);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 backdrop-blur-xs sm:p-5"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="gate-demo-title"
        onClick={(e) => e.stopPropagation()}
        className={`animate-enter max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl border shadow-2xl ${
          isDark
            ? 'border-[#313131] bg-[#141414] text-white/90'
            : 'border-zinc-200 bg-white text-zinc-950'
        }`}
      >
        {/* Modal Header */}
        <div
          className={`flex items-start justify-between gap-3 border-b px-4 py-4 sm:px-6 ${
            isDark ? 'border-white/[0.08]' : 'border-zinc-200'
          }`}
        >
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                  isDark
                    ? 'border-white/15 bg-white/[0.04] text-white/75'
                    : 'border-zinc-200 bg-zinc-50 text-zinc-700'
                }`}
              >
                <QrCode className="h-3 w-3" />
                Interactive Gate Simulator
              </span>
            </div>
            <h2
              id="gate-demo-title"
              className="mt-2 text-base font-medium tracking-tight sm:text-lg"
              style={{ fontFamily: '"Outfit", "Inter", sans-serif' }}
            >
              Lake Naivasha Weekend Trip (Round-Trip)
            </h2>
            <div
              className={`mt-1.5 flex flex-wrap items-center gap-3 font-mono-code text-xs ${
                isDark ? 'text-white/60' : 'text-zinc-600'
              }`}
            >
              <span>{boardedCount}/30 Boarded</span>
              <span aria-hidden="true">·</span>
              <span>{returnedCount}/28 Returned</span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close gate simulator"
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border transition ${
              isDark
                ? 'border-white/15 bg-[#191919] text-white/70 hover:border-white/30 hover:text-white'
                : 'border-zinc-200 bg-white text-zinc-500 hover:bg-zinc-50 hover:text-zinc-900'
            }`}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-4 sm:p-6">
          {/* Mode Toggle */}
          <div
            className={`grid grid-cols-2 gap-1.5 rounded-xl border p-1 ${
              isDark ? 'border-white/[0.08] bg-[#191919]' : 'border-zinc-200 bg-zinc-50'
            }`}
          >
            {(
              [
                { id: 'departure', label: 'Departure Gate' },
                { id: 'return', label: 'Return Gate' },
              ] as const
            ).map((tab) => {
              const active = mode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setMode(tab.id)}
                  className={`min-h-[40px] rounded-lg px-3 text-xs font-medium transition ${
                    active
                      ? isDark
                        ? 'bg-white text-[#121212]'
                        : 'bg-zinc-950 text-white'
                      : isDark
                        ? 'text-white/65 hover:text-white'
                        : 'text-zinc-600 hover:text-zinc-950'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* 3 One-Click Simulated Scans */}
          <div className="space-y-2">
            <p
              className={`text-[11px] font-medium uppercase tracking-wider ${
                isDark ? 'text-white/45' : 'text-zinc-500'
              }`}
            >
              Simulate a QR scan
            </p>
            <div className="grid gap-2">
              <button
                type="button"
                onClick={handleScanValid}
                className={`flex min-h-[44px] w-full items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-left text-xs font-medium transition ${
                  isDark
                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200 hover:bg-emerald-500/15'
                    : 'border-emerald-200 bg-emerald-50 text-emerald-900 hover:bg-emerald-100/70'
                }`}
              >
                <span>Scan Valid Pass (PF-LAKE-6N2V5Q — Sophia Chen)</span>
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
              </button>

              <button
                type="button"
                onClick={handleScanDuplicate}
                className={`flex min-h-[44px] w-full items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-left text-xs font-medium transition ${
                  isDark
                    ? 'border-amber-500/30 bg-amber-500/10 text-amber-200 hover:bg-amber-500/15'
                    : 'border-amber-200 bg-amber-50 text-amber-900 hover:bg-amber-100/70'
                }`}
              >
                <span>Scan Reused Screenshot (Amara Okafor)</span>
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-500" />
              </button>

              <button
                type="button"
                onClick={handleScanTampered}
                className={`flex min-h-[44px] w-full items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-left text-xs font-medium transition ${
                  isDark
                    ? 'border-rose-500/30 bg-rose-500/10 text-rose-200 hover:bg-rose-500/15'
                    : 'border-rose-200 bg-rose-50 text-rose-900 hover:bg-rose-100/70'
                }`}
              >
                <span>Scan Tampered QR Payload</span>
                <ShieldAlert className="h-4 w-4 shrink-0 text-rose-500" />
              </button>
            </div>
          </div>

          {/* Live Scan Result Banner */}
          {lastResult && (
            <div
              role="status"
              className={`rounded-xl border p-3.5 ${
                lastResult.outcome === 'verified'
                  ? isDark
                    ? 'border-emerald-500/40 bg-emerald-500/10'
                    : 'border-emerald-200 bg-emerald-50'
                  : lastResult.outcome === 'duplicate'
                    ? isDark
                      ? 'border-amber-500/40 bg-amber-500/10'
                      : 'border-amber-200 bg-amber-50'
                    : isDark
                      ? 'border-rose-500/40 bg-rose-500/10'
                      : 'border-rose-200 bg-rose-50'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p
                  className={`text-sm font-semibold ${
                    lastResult.outcome === 'verified'
                      ? isDark
                        ? 'text-emerald-200'
                        : 'text-emerald-900'
                      : lastResult.outcome === 'duplicate'
                        ? isDark
                          ? 'text-amber-200'
                          : 'text-amber-900'
                        : isDark
                          ? 'text-rose-200'
                          : 'text-rose-900'
                  }`}
                >
                  {lastResult.title}
                </p>
                {lastResult.badge && (
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono-code text-[10px] font-medium ${
                      isDark
                        ? 'bg-emerald-500/20 text-emerald-200'
                        : 'bg-emerald-100 text-emerald-800'
                    }`}
                  >
                    <ShieldCheck className="h-3 w-3" />
                    {lastResult.badge}
                  </span>
                )}
              </div>
              <p
                className={`mt-1 text-xs ${
                  isDark ? 'text-white/75' : 'text-zinc-700'
                }`}
              >
                {lastResult.subtitle}
              </p>
            </div>
          )}

          {/* Live Scan History */}
          <div
            className={`rounded-xl border p-3.5 ${
              isDark ? 'border-white/[0.08] bg-[#191919]' : 'border-zinc-200 bg-zinc-50/70'
            }`}
          >
            <div className="flex items-center justify-between">
              <p
                className={`text-[11px] font-medium uppercase tracking-wider ${
                  isDark ? 'text-white/45' : 'text-zinc-500'
                }`}
              >
                Live scan history
              </p>
              <button
                type="button"
                onClick={handleReset}
                className={`inline-flex items-center gap-1 text-[11px] font-medium transition ${
                  isDark
                    ? 'text-white/60 hover:text-white'
                    : 'text-zinc-500 hover:text-zinc-950'
                }`}
              >
                <RotateCcw className="h-3 w-3" />
                Reset demo
              </button>
            </div>

            {history.length === 0 ? (
              <p
                className={`mt-2.5 text-xs ${
                  isDark ? 'text-white/45' : 'text-zinc-500'
                }`}
              >
                Click any scan button above to test instant gate verification.
              </p>
            ) : (
              <ul className="mt-2.5 space-y-2">
                {history.map((item) => (
                  <li
                    key={item.id}
                    className={`flex items-center justify-between gap-2 border-t pt-2 text-xs ${
                      isDark ? 'border-white/[0.06]' : 'border-zinc-200/70'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium">{item.title}</p>
                      <p
                        className={`truncate text-[11px] ${
                          isDark ? 'text-white/50' : 'text-zinc-500'
                        }`}
                      >
                        {item.mode === 'departure' ? 'Departure' : 'Return'} · {item.token}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 font-mono-code text-[11px] ${
                        isDark ? 'text-white/45' : 'text-zinc-400'
                      }`}
                    >
                      {item.time}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Primary CTA */}
          <button
            type="button"
            onClick={() => {
              onClose();
              onCreateAccount();
            }}
            className={`flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-medium transition sm:text-sm ${
              isDark
                ? 'bg-white text-[#121212] hover:bg-white/90'
                : 'bg-zinc-950 text-white hover:bg-zinc-800'
            }`}
          >
            <span>
              {isAuthenticated ? 'Open your live console' : 'Create free account to run your own gate'}
            </span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
