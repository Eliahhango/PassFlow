import { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  ChevronRight,
  QrCode,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';

interface LandingPageProps {
  isAuthenticated: boolean;
  onNavigate: (path: string) => void;
  onTryDemo: () => void;
}

type PillarKey = 'events' | 'passes' | 'scanner';

const PILLARS: {
  key: PillarKey;
  title: string;
  description: string;
}[] = [
  {
    key: 'events',
    title: 'Event & Trip Setup',
    description:
      'Create single-entry events or round-trip journeys with custom ticket pricing, capacity limits, and welcome messages for travellers.',
  },
  {
    key: 'passes',
    title: 'Signed QR Passes',
    description:
      'Every registered participant receives a unique, tamper-evident QR pass and a shareable ticket link they can open on any phone.',
  },
  {
    key: 'scanner',
    title: 'Departure & Return Gate',
    description:
      'Scan passes with your mobile camera, block unpaid or fake tickets, hear instant duplicate alerts, and track who has not yet returned.',
  },
];

export function LandingPage({ isAuthenticated, onNavigate, onTryDemo }: LandingPageProps) {
  const [activePillar, setActivePillar] = useState<PillarKey>('events');

  return (
    <div className="min-h-screen bg-[#121212] text-white/90 selection:bg-indigo-400/30 selection:text-white">
      {/* Top Navigation */}
      <header className="sticky top-0 z-40 border-b border-white/[0.08] bg-[#121212]/75 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5 sm:px-8">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="flex items-center gap-2.5 text-left"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-md border border-white/15 bg-[#1B1D22] text-white">
              <QrCode className="h-4 w-4" />
            </span>
            <span className="text-[15px] font-medium tracking-tight text-white">PassFlow</span>
          </button>

          <nav className="hidden items-center gap-8 text-[13px] text-white/75 md:flex">
            <a href="#workflow" className="transition hover:text-white">
              Workflow
            </a>
            <a href="#verification" className="transition hover:text-white">
              Verification
            </a>
            {!isAuthenticated && (
              <button
                type="button"
                onClick={() => onNavigate('/login')}
                className="transition hover:text-white"
              >
                Sign in
              </button>
            )}
          </nav>

          <div className="flex items-center gap-2.5">
            {!isAuthenticated && (
              <button
                type="button"
                onClick={() => onNavigate('/login')}
                className="rounded-md px-3 py-1.5 text-[13px] text-white/80 transition hover:text-white md:hidden"
              >
                Sign in
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate(isAuthenticated ? '/app' : '/signup')}
              className="inline-flex items-center gap-2 rounded-lg bg-white/95 py-1.5 pr-1.5 pl-3.5 text-[13px] font-medium text-[#121212] transition hover:bg-white"
            >
              <span>{isAuthenticated ? 'Open Console' : 'Get started'}</span>
              <span className="flex h-6 w-6 items-center justify-center rounded bg-[#181A20] text-white">
                <ChevronRight className="h-3.5 w-3.5" />
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Atmospheric Hero Section */}
      <section className="relative overflow-hidden border-b border-white/[0.08]">
        {/* Soft twilight sky + ridge gradient backdrop (never flat black) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 90% 65% at 50% -5%, rgba(79, 102, 156, 0.42) 0%, rgba(36, 48, 72, 0.28) 42%, rgba(18, 18, 18, 0.96) 85%, #121212 100%)',
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-[#121212] to-transparent"
        />

        <div className="relative mx-auto flex min-h-[74vh] max-w-5xl flex-col items-center justify-center px-5 py-24 text-center sm:px-8 sm:py-32">
          <h1
            className="max-w-3xl text-4xl font-normal tracking-[-0.03em] text-white/95 sm:text-6xl sm:leading-[1.14]"
            style={{ fontFamily: '"Outfit", "Inter", sans-serif' }}
          >
            Event check-in and trip boarding, verified by QR.
          </h1>
          <p className="mt-6 max-w-xl text-base leading-relaxed text-slate-300/80 sm:text-lg">
            Register participants, issue tamper-proof digital passes, and manage departure and
            return boarding from any mobile browser.
          </p>

          <div className="mt-10 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate(isAuthenticated ? '/app' : '/signup')}
              className="inline-flex items-center gap-2.5 rounded-lg bg-white/95 py-2.5 pr-2.5 pl-5 text-sm font-medium text-[#121212] transition hover:bg-white"
            >
              <span>{isAuthenticated ? 'Go to Dashboard' : 'Create free account'}</span>
              <span className="flex h-6 w-6 items-center justify-center rounded bg-[#181A20] text-white">
                <ArrowRight className="h-3.5 w-3.5" />
              </span>
            </button>
            <button
              type="button"
              onClick={onTryDemo}
              className="rounded-lg border border-white/15 bg-white/[0.06] px-5 py-2.5 text-sm font-medium text-white/90 backdrop-blur-xs transition hover:border-white/30 hover:bg-white/[0.1]"
            >
              Explore Demo Trip
            </button>
          </div>
        </div>
      </section>

      {/* Interactive 2-Column Product Showcase */}
      <section id="workflow" className="mx-auto max-w-6xl px-5 py-24 sm:px-8 sm:py-32">
        <div className="mx-auto max-w-2xl text-center">
          <h2
            className="text-3xl font-medium tracking-[-0.025em] text-white/95 sm:text-5xl"
            style={{ fontFamily: '"Outfit", "Inter", sans-serif' }}
          >
            Built for live boarding gates
          </h2>
          <p className="mt-4 text-sm leading-relaxed text-slate-300/70 sm:text-base">
            One fast workspace for organizers and one clean ticket link for every traveller.
          </p>
        </div>

        <div className="mt-16 grid items-center gap-10 lg:grid-cols-12 lg:gap-12">
          {/* Left Interactive List */}
          <div className="divide-y divide-white/[0.08] border-y border-white/[0.08] lg:col-span-5">
            {PILLARS.map((pillar) => {
              const isActive = activePillar === pillar.key;
              return (
                <button
                  key={pillar.key}
                  type="button"
                  onClick={() => setActivePillar(pillar.key)}
                  className="block w-full py-6 text-left transition"
                >
                  <div className="flex items-center justify-between gap-4">
                    <span
                      className={`text-xl font-normal tracking-tight sm:text-2xl ${
                        isActive ? 'text-white' : 'text-white/40 hover:text-white/75'
                      }`}
                      style={{ fontFamily: '"Outfit", "Inter", sans-serif' }}
                    >
                      {pillar.title}
                    </span>
                    <ChevronRight
                      className={`h-5 w-5 transition ${
                        isActive ? 'text-indigo-300' : 'text-white/25'
                      }`}
                    />
                  </div>
                  {isActive && (
                    <p className="mt-3 text-sm leading-relaxed text-slate-300/75">
                      {pillar.description}
                    </p>
                  )}
                </button>
              );
            })}
          </div>

          {/* Right Architectural Preview Card */}
          <div className="lg:col-span-7">
            <div className="border border-[#2E323B] bg-[#181A1F] p-6 sm:p-8">
              {activePillar === 'events' && (
                <div className="space-y-5">
                  <div className="flex items-center justify-between border-b border-white/[0.08] pb-4">
                    <div>
                      <p className="text-[11px] uppercase tracking-wider text-slate-400">
                        Active Trip
                      </p>
                      <p className="mt-1 text-base font-medium text-white">
                        Lake Naivasha Weekend Trip
                      </p>
                    </div>
                    <span className="border border-sky-400/25 bg-sky-400/10 px-2.5 py-1 text-xs text-sky-300">
                      Round-Trip
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
                    <div className="border border-white/[0.08] bg-[#121418] p-3">
                      <p className="text-slate-400">Registered</p>
                      <p className="mt-1 text-lg font-medium text-white tabular-nums">32</p>
                    </div>
                    <div className="border border-white/[0.08] bg-[#121418] p-3">
                      <p className="text-slate-400">Paid</p>
                      <p className="mt-1 text-lg font-medium text-emerald-400 tabular-nums">30</p>
                    </div>
                    <div className="border border-white/[0.08] bg-[#121418] p-3">
                      <p className="text-slate-400">Boarded</p>
                      <p className="mt-1 text-lg font-medium text-indigo-300 tabular-nums">28</p>
                    </div>
                    <div className="border border-white/[0.08] bg-[#121418] p-3">
                      <p className="text-slate-400">Returned</p>
                      <p className="mt-1 text-lg font-medium text-sky-300 tabular-nums">26</p>
                    </div>
                  </div>
                  <p className="text-xs text-slate-400">
                    Each organizer account manages its own isolated events, pricing, and live logs.
                  </p>
                </div>
              )}

              {activePillar === 'passes' && (
                <div className="space-y-5">
                  <div className="flex items-start justify-between border-b border-white/[0.08] pb-4">
                    <div>
                      <p className="text-[11px] uppercase tracking-wider text-slate-400">
                        Digital Boarding Pass
                      </p>
                      <p className="mt-1 text-base font-medium text-white">Sophia Chen · Seat B1</p>
                      <p className="mt-0.5 text-xs text-slate-400">KES 4,500 · Lake Naivasha Trip</p>
                    </div>
                    <span className="inline-flex items-center gap-1.5 border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-xs font-medium text-emerald-400">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Verified
                    </span>
                  </div>
                  <div className="flex items-center gap-5">
                    <div className="flex h-24 w-24 shrink-0 items-center justify-center border border-white/15 bg-white p-2 text-zinc-950">
                      <QrCode className="h-16 w-16" />
                    </div>
                    <div className="space-y-2 text-xs text-slate-300/80">
                      <p className="font-mono-code text-white">PF-LAKE-6N2V5Q</p>
                      <p>
                        Signed with HMAC-SHA256 so screenshots or edited codes from outside the
                        event are rejected at the gate.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {activePillar === 'scanner' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between border-b border-white/[0.08] pb-4">
                    <div className="flex items-center gap-2 text-xs font-medium text-slate-200">
                      <RotateCcw className="h-3.5 w-3.5 text-sky-400" />
                      Return Journey Mode
                    </div>
                    <span className="font-mono-code text-xs text-slate-400">26 / 28 Returned</span>
                  </div>
                  <div className="border-l-4 border-emerald-500 bg-[#121418] p-4">
                    <div className="flex items-center gap-2.5">
                      <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                      <p className="text-sm font-medium text-white">
                        Return Verified — Daniel Mwangi
                      </p>
                    </div>
                    <p className="mt-1 text-xs text-slate-400">
                      Checked back in for return journey · Seat A2
                    </p>
                  </div>
                  <div className="border-l-4 border-amber-500 bg-[#121418] p-4">
                    <p className="text-sm font-medium text-amber-300">
                      Already Checked In — Amara Okafor
                    </p>
                    <p className="mt-1 text-xs text-slate-400">
                      Duplicate scan alert with audio warning · First scanned at 07:32 AM
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Atmospheric Editorial Statement Break */}
      <section
        className="border-y border-white/[0.08] px-5 py-16 text-center sm:py-20"
        style={{
          background:
            'linear-gradient(135deg, rgba(45, 58, 88, 0.35) 0%, rgba(24, 26, 32, 0.92) 50%, rgba(30, 58, 74, 0.3) 100%)',
        }}
      >
        <p
          className="mx-auto max-w-3xl text-2xl font-normal tracking-[-0.02em] text-white/95 sm:text-4xl"
          style={{ fontFamily: '"Outfit", "Inter", sans-serif' }}
        >
          Every traveller accounted for, from departure to return.
        </p>
      </section>

      {/* 3-Column Architectural Proof Cards */}
      <section id="verification" className="mx-auto max-w-6xl px-5 py-24 sm:px-8 sm:py-32">
        <div className="mx-auto max-w-2xl text-center">
          <h2
            className="text-3xl font-medium tracking-[-0.025em] text-white/95 sm:text-5xl"
            style={{ fontFamily: '"Outfit", "Inter", sans-serif' }}
          >
            Reliable gate verification
          </h2>
          <p className="mt-4 text-sm leading-relaxed text-slate-300/70 sm:text-base">
            Designed for fast boarding lines, offline-capable PWA use, and clear non-technical alerts.
          </p>
        </div>

        <div className="mt-14 grid gap-5 md:grid-cols-3">
          <div className="flex flex-col justify-between border border-[#2E323B] bg-[#181A1F] p-6">
            <div>
              <h3 className="text-xl font-medium text-white">Tamper-Proof QR</h3>
              <p className="mt-2 text-xs leading-relaxed text-slate-400">
                Each pass carries a signed payload verified at scan time to block fake or edited
                tickets immediately.
              </p>
              <div className="mt-6 space-y-3 border-t border-white/[0.08] pt-4 text-xs">
                <div>
                  <div className="flex items-center justify-between text-slate-200">
                    <span>Signed Pass Check</span>
                    <span className="font-mono-code text-emerald-400">100%</span>
                  </div>
                  <div className="mt-1.5 h-1 w-full bg-white/[0.07]">
                    <div className="h-full w-full bg-emerald-400" />
                  </div>
                </div>
                <div>
                  <div className="flex items-center justify-between text-slate-200">
                    <span>Unpaid Ticket Block</span>
                    <span className="font-mono-code text-indigo-300">Instant</span>
                  </div>
                  <div className="mt-1.5 h-1 w-full bg-white/[0.07]">
                    <div className="h-full w-4/5 bg-indigo-400" />
                  </div>
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate(isAuthenticated ? '/app' : '/signup')}
              className="mt-6 w-full border border-white/10 bg-[#121418] py-2 text-xs font-medium text-slate-200 transition hover:border-white/25 hover:text-white"
            >
              Issue passes →
            </button>
          </div>

          <div className="flex flex-col justify-between border border-[#2E323B] bg-[#181A1F] p-6">
            <div>
              <h3 className="text-xl font-medium text-white">Duplicate Detection</h3>
              <p className="mt-2 text-xs leading-relaxed text-slate-400">
                Reused tickets trigger an unmistakable warning sound and show the exact person and
                first scan time.
              </p>
              <div className="mt-6 space-y-3 border-t border-white/[0.08] pt-4 text-xs">
                <div>
                  <div className="flex items-center justify-between text-slate-200">
                    <span>Audio Alert Tone</span>
                    <span className="font-mono-code text-amber-300">Offline Ready</span>
                  </div>
                  <div className="mt-1.5 h-1 w-full bg-white/[0.07]">
                    <div className="h-full w-full bg-amber-400" />
                  </div>
                </div>
                <div>
                  <div className="flex items-center justify-between text-slate-200">
                    <span>Audit Log Retention</span>
                    <span className="font-mono-code text-slate-300">Per Event</span>
                  </div>
                  <div className="mt-1.5 h-1 w-full bg-white/[0.07]">
                    <div className="h-full w-5/6 bg-slate-400" />
                  </div>
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onTryDemo}
              className="mt-6 w-full border border-white/10 bg-[#121418] py-2 text-xs font-medium text-slate-200 transition hover:border-white/25 hover:text-white"
            >
              Test scanner →
            </button>
          </div>

          <div className="flex flex-col justify-between border border-[#2E323B] bg-[#181A1F] p-6">
            <div>
              <h3 className="text-xl font-medium text-white">Return Headcount</h3>
              <p className="mt-2 text-xs leading-relaxed text-slate-400">
                Switch to Return mode on the way back and immediately see who has not yet scanned
                back onto the bus.
              </p>
              <div className="mt-6 space-y-3 border-t border-white/[0.08] pt-4 text-xs">
                <div>
                  <div className="flex items-center justify-between text-slate-200">
                    <span>Departure vs Return</span>
                    <span className="font-mono-code text-sky-300">2 Legs</span>
                  </div>
                  <div className="mt-1.5 h-1 w-full bg-white/[0.07]">
                    <div className="h-full w-full bg-sky-400" />
                  </div>
                </div>
                <div>
                  <div className="flex items-center justify-between text-slate-200">
                    <span>Missing Returnees</span>
                    <span className="font-mono-code text-slate-300">Live List</span>
                  </div>
                  <div className="mt-1.5 h-1 w-full bg-white/[0.07]">
                    <div className="h-full w-4/5 bg-indigo-400" />
                  </div>
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate(isAuthenticated ? '/app' : '/signup')}
              className="mt-6 w-full border border-white/10 bg-[#121418] py-2 text-xs font-medium text-slate-200 transition hover:border-white/25 hover:text-white"
            >
              Create trip →
            </button>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-white/[0.08] bg-[#121212] px-5 pt-20 pb-10 sm:px-8">
        <div className="mx-auto max-w-6xl">
          <div className="text-center">
            <h2
              className="text-3xl font-normal tracking-[-0.025em] text-white/95 sm:text-5xl"
              style={{ fontFamily: '"Outfit", "Inter", sans-serif' }}
            >
              Ready for your next departure.
            </h2>
            <div className="mt-8 flex justify-center">
              <button
                type="button"
                onClick={() => onNavigate(isAuthenticated ? '/app' : '/signup')}
                className="inline-flex items-center gap-2.5 rounded-lg bg-white/95 py-2.5 pr-2.5 pl-5 text-sm font-medium text-[#121212] transition hover:bg-white"
              >
                <span>{isAuthenticated ? 'Open Console' : 'Get started'}</span>
                <span className="flex h-6 w-6 items-center justify-center rounded bg-[#181A20] text-white">
                  <ChevronRight className="h-3.5 w-3.5" />
                </span>
              </button>
            </div>
          </div>

          <div className="mt-20 grid gap-8 border-t border-white/[0.08] pt-10 text-xs text-slate-400 sm:grid-cols-3">
            <div>
              <p className="font-semibold text-white">PassFlow</p>
              <p className="mt-2 max-w-xs leading-relaxed">
                QR registration, boarding verification, and return-journey tracking for trips and
                events.
              </p>
            </div>
            <div className="space-y-2">
              <p className="font-medium text-white/85">Platform</p>
              <div>
                <button type="button" onClick={() => onNavigate('/signup')} className="hover:text-white">
                  Create account
                </button>
              </div>
              <div>
                <button type="button" onClick={() => onNavigate('/login')} className="hover:text-white">
                  Sign in
                </button>
              </div>
            </div>
            <div className="space-y-2">
              <p className="font-medium text-white/85">Quick Access</p>
              <div>
                <button type="button" onClick={onTryDemo} className="hover:text-white">
                  Demo Trip Console
                </button>
              </div>
              <div>
                <a href="#workflow" className="hover:text-white">
                  How it works
                </a>
              </div>
            </div>
          </div>

          <div className="mt-12 select-none overflow-hidden text-center">
            <p
              className="text-[18vw] font-semibold leading-none tracking-[-0.04em] text-white/[0.04] sm:text-[130px]"
              style={{ fontFamily: '"Outfit", "Inter", sans-serif' }}
            >
              PassFlow
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
