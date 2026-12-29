import { useEffect, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  ChevronRight,
  Menu,
  Moon,
  QrCode,
  RotateCcw,
  ShieldCheck,
  Sun,
  X,
} from 'lucide-react';
import { GateDemoModal } from './GateDemoModal';

interface LandingPageProps {
  isAuthenticated: boolean;
  onNavigate: (path: string) => void;
  onTryDemo: () => void;
}

type PillarKey = 'events' | 'passes' | 'scanner';
type LandingTheme = 'light' | 'dark';

const PILLARS: {
  key: PillarKey;
  title: string;
  description: string;
}[] = [
  {
    key: 'events',
    title: 'Event & Trip Setup',
    description:
      'Create single-entry events or round-trip journeys with custom ticket pricing, capacity limits, and welcome messages for travelers.',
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

export function LandingPage({ isAuthenticated, onNavigate, onTryDemo: _onTryDemo }: LandingPageProps) {
  const [activePillar, setActivePillar] = useState<PillarKey>('events');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [gateDemoOpen, setGateDemoOpen] = useState(false);
  const [theme, setTheme] = useState<LandingTheme>(() => {
    if (typeof window === 'undefined') return 'dark';
    const saved = localStorage.getItem('passflow_landing_theme');
    return saved === 'light' ? 'light' : 'dark';
  });

  const isDark = theme === 'dark';

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [mobileMenuOpen]);

  const handleMobileNavigate = (path: string) => {
    setMobileMenuOpen(false);
    onNavigate(path);
  };

  const toggleTheme = () => {
    const next: LandingTheme = isDark ? 'light' : 'dark';
    setTheme(next);
    try {
      localStorage.setItem('passflow_landing_theme', next);
    } catch {
      // Ignore storage errors
    }
  };

  return (
    <div
      className={`min-h-screen overflow-x-hidden transition-colors duration-200 ${
        isDark
          ? 'bg-[#121212] text-white/90 selection:bg-white/20 selection:text-white'
          : 'bg-[#FAFAFA] text-zinc-950 selection:bg-zinc-900/10 selection:text-zinc-950'
      }`}
    >
      {/* Top Navigation */}
      <header
        className={`sticky top-0 z-40 border-b backdrop-blur-md transition-colors ${
          isDark
            ? 'border-white/[0.08] bg-[#121212]/80'
            : 'border-zinc-200/80 bg-[#FAFAFA]/85'
        }`}
      >
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5 sm:px-8">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="flex items-center gap-2.5 text-left"
          >
            <span
              className={`flex h-7 w-7 items-center justify-center rounded-md border ${
                isDark
                  ? 'border-white/15 bg-[#191919] text-white'
                  : 'border-zinc-200 bg-zinc-950 text-white'
              }`}
            >
              <QrCode className="h-4 w-4" />
            </span>
            <span className="text-[15px] font-medium tracking-tight">PassFlow</span>
          </button>

          <nav
            className={`hidden items-center gap-8 text-[13px] md:flex ${
              isDark ? 'text-white/70' : 'text-zinc-600'
            }`}
          >
            <button
              type="button"
              onClick={() => onNavigate('/how-it-works')}
              className={`transition ${isDark ? 'hover:text-white' : 'hover:text-zinc-950'}`}
            >
              How it works
            </button>
            <a
              href="#workflow"
              className={`transition ${isDark ? 'hover:text-white' : 'hover:text-zinc-950'}`}
            >
              Workflow
            </a>
            <a
              href="#verification"
              className={`transition ${isDark ? 'hover:text-white' : 'hover:text-zinc-950'}`}
            >
              Verification
            </a>
            {!isAuthenticated && (
              <button
                type="button"
                onClick={() => onNavigate('/login')}
                className={`transition ${isDark ? 'hover:text-white' : 'hover:text-zinc-950'}`}
              >
                Sign in
              </button>
            )}
          </nav>

          <div className="flex items-center gap-2">
            {/* White / Dark Mode Switch */}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              title={isDark ? 'Light mode' : 'Dark mode'}
              className={`flex h-8 w-8 items-center justify-center rounded-lg border transition ${
                isDark
                  ? 'border-white/15 bg-[#191919] text-white/80 hover:border-white/30 hover:text-white'
                  : 'border-zinc-200 bg-white text-zinc-600 hover:border-zinc-300 hover:text-zinc-950'
              }`}
            >
              {isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            </button>

            {!isAuthenticated && (
              <button
                type="button"
                onClick={() => onNavigate('/login')}
                className={`rounded-md px-2.5 py-1.5 text-[13px] transition md:hidden ${
                  isDark ? 'text-white/80 hover:text-white' : 'text-zinc-600 hover:text-zinc-950'
                }`}
              >
                Sign in
              </button>
            )}

            <button
              type="button"
              onClick={() => onNavigate(isAuthenticated ? '/app' : '/signup')}
              className={`inline-flex items-center gap-2 rounded-lg py-1.5 pr-1.5 pl-3.5 text-[13px] font-medium transition ${
                isDark
                  ? 'bg-white/95 text-[#121212] hover:bg-white'
                  : 'bg-zinc-950 text-white hover:bg-zinc-800'
              }`}
            >
              <span>{isAuthenticated ? 'Open Console' : 'Get started'}</span>
              <span
                className={`flex h-6 w-6 items-center justify-center rounded ${
                  isDark ? 'bg-[#121212] text-white' : 'bg-white/15 text-white'
                }`}
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </span>
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-nav-drawer"
              aria-label="Toggle navigation menu"
              className={`flex h-10 w-10 items-center justify-center rounded-lg border transition md:hidden ${
                isDark
                  ? 'border-white/15 bg-[#191919] text-white/80 hover:border-white/30 hover:text-white'
                  : 'border-zinc-200 bg-white text-zinc-700 hover:border-zinc-300 hover:text-zinc-950'
              }`}
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 top-16 z-30 md:hidden">
          <div
            aria-hidden="true"
            onClick={() => setMobileMenuOpen(false)}
            className="absolute inset-0 bg-black/50 backdrop-blur-xs"
          />
          <nav
            id="mobile-nav-drawer"
            aria-label="Mobile navigation"
            className={`relative z-10 max-h-[calc(100vh-4rem)] overflow-y-auto border-b px-5 py-5 shadow-lg ${
              isDark
                ? 'border-white/[0.08] bg-[#121212] text-white/90'
                : 'border-zinc-200 bg-[#FAFAFA] text-zinc-950'
            }`}
          >
            <div className="flex flex-col gap-1">
              <button
                type="button"
                onClick={() => handleMobileNavigate('/how-it-works')}
                className={`flex min-h-[44px] w-full items-center justify-between rounded-lg px-3 text-left text-sm font-medium transition ${
                  isDark ? 'text-white/85 hover:bg-white/[0.06]' : 'text-zinc-800 hover:bg-zinc-100'
                }`}
              >
                <span>How it works</span>
                <ChevronRight className="h-4 w-4 opacity-40" />
              </button>
              <a
                href="#workflow"
                onClick={() => setMobileMenuOpen(false)}
                className={`flex min-h-[44px] w-full items-center justify-between rounded-lg px-3 text-sm font-medium transition ${
                  isDark ? 'text-white/85 hover:bg-white/[0.06]' : 'text-zinc-800 hover:bg-zinc-100'
                }`}
              >
                <span>Workflow</span>
                <ChevronRight className="h-4 w-4 opacity-40" />
              </a>
              <a
                href="#verification"
                onClick={() => setMobileMenuOpen(false)}
                className={`flex min-h-[44px] w-full items-center justify-between rounded-lg px-3 text-sm font-medium transition ${
                  isDark ? 'text-white/85 hover:bg-white/[0.06]' : 'text-zinc-800 hover:bg-zinc-100'
                }`}
              >
                <span>Verification</span>
                <ChevronRight className="h-4 w-4 opacity-40" />
              </a>
              <button
                type="button"
                onClick={() => handleMobileNavigate('/security')}
                className={`flex min-h-[44px] w-full items-center justify-between rounded-lg px-3 text-left text-sm font-medium transition ${
                  isDark ? 'text-white/85 hover:bg-white/[0.06]' : 'text-zinc-800 hover:bg-zinc-100'
                }`}
              >
                <span>Security</span>
                <ChevronRight className="h-4 w-4 opacity-40" />
              </button>
              <button
                type="button"
                onClick={() => handleMobileNavigate('/help')}
                className={`flex min-h-[44px] w-full items-center justify-between rounded-lg px-3 text-left text-sm font-medium transition ${
                  isDark ? 'text-white/85 hover:bg-white/[0.06]' : 'text-zinc-800 hover:bg-zinc-100'
                }`}
              >
                <span>Help &amp; FAQ</span>
                <ChevronRight className="h-4 w-4 opacity-40" />
              </button>
            </div>

            <div
              className={`mt-4 flex flex-col gap-2.5 border-t pt-4 ${
                isDark ? 'border-white/[0.08]' : 'border-zinc-200'
              }`}
            >
              {isAuthenticated ? (
                <button
                  type="button"
                  onClick={() => handleMobileNavigate('/app')}
                  className={`flex min-h-[44px] w-full items-center justify-center rounded-lg px-4 text-sm font-medium transition ${
                    isDark
                      ? 'bg-white/95 text-[#121212] hover:bg-white'
                      : 'bg-zinc-950 text-white hover:bg-zinc-800'
                  }`}
                >
                  Open Console
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => handleMobileNavigate('/login')}
                    className={`flex min-h-[44px] w-full items-center justify-center rounded-lg border px-4 text-sm font-medium transition ${
                      isDark
                        ? 'border-white/15 bg-[#191919] text-white/90 hover:border-white/30'
                        : 'border-zinc-200 bg-white text-zinc-900 hover:bg-zinc-50'
                    }`}
                  >
                    Sign in
                  </button>
                  <button
                    type="button"
                    onClick={() => handleMobileNavigate('/signup')}
                    className={`flex min-h-[44px] w-full items-center justify-center rounded-lg px-4 text-sm font-medium transition ${
                      isDark
                        ? 'bg-white/95 text-[#121212] hover:bg-white'
                        : 'bg-zinc-950 text-white hover:bg-zinc-800'
                    }`}
                  >
                    Create free account
                  </button>
                </>
              )}
            </div>
          </nav>
        </div>
      )}

      {/* Atmospheric Hero Section with Generated Landscape Art */}
      <section
        className={`relative overflow-hidden border-b ${
          isDark ? 'border-white/[0.08]' : 'border-zinc-200/80'
        }`}
      >
        <img
          src={isDark ? '/hero-dark.jpg' : '/hero-light.jpg'}
          alt=""
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 h-full w-full object-cover object-center transition-opacity duration-300 ${
            isDark ? 'opacity-75' : 'opacity-65'
          }`}
        />
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 ${
            isDark
              ? 'bg-gradient-to-b from-[#121212]/45 via-[#121212]/35 to-[#121212]'
              : 'bg-gradient-to-b from-[#FAFAFA]/65 via-[#FAFAFA]/45 to-[#FAFAFA]'
          }`}
        />

        <div className="relative mx-auto flex min-h-[68vh] max-w-5xl flex-col items-center justify-center px-5 py-16 text-center sm:min-h-[76vh] sm:px-8 sm:py-32">
          <h1
            className={`max-w-3xl text-[30px] leading-[1.16] font-normal tracking-[-0.03em] sm:text-5xl md:text-6xl md:leading-[1.14] ${
              isDark ? 'text-white/95' : 'text-zinc-950'
            }`}
            style={{ fontFamily: '"Outfit", "Inter", sans-serif' }}
          >
            Event check-in and trip boarding, verified by QR.
          </h1>
          <p
            className={`mt-4 max-w-xl text-[15px] leading-relaxed sm:mt-6 sm:text-lg ${
              isDark ? 'text-white/70' : 'text-zinc-700'
            }`}
          >
            Register participants, issue tamper-evident digital passes, and manage departure and
            return boarding from any mobile browser.
          </p>

          <div className="mt-8 flex w-full max-w-xs flex-col items-stretch justify-center gap-3 sm:mt-10 sm:w-auto sm:max-w-none sm:flex-row sm:items-center">
            <button
              type="button"
              onClick={() => onNavigate(isAuthenticated ? '/app' : '/signup')}
              className={`inline-flex items-center justify-center gap-2.5 rounded-lg py-2.5 pr-2.5 pl-5 text-sm font-medium transition ${
                isDark
                  ? 'bg-white/95 text-[#121212] hover:bg-white'
                  : 'bg-zinc-950 text-white hover:bg-zinc-800'
              }`}
            >
              <span>{isAuthenticated ? 'Go to Dashboard' : 'Create free account'}</span>
              <span
                className={`flex h-6 w-6 items-center justify-center rounded ${
                  isDark ? 'bg-[#121212] text-white' : 'bg-white/15 text-white'
                }`}
              >
                <ArrowRight className="h-3.5 w-3.5" />
              </span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate(isAuthenticated ? '/app' : '/login')}
              className={`rounded-lg border px-5 py-2.5 text-sm font-medium backdrop-blur-xs transition ${
                isDark
                  ? 'border-white/20 bg-[#121212]/60 text-white/90 hover:border-white/40 hover:bg-[#191919]'
                  : 'border-zinc-300 bg-white/85 text-zinc-900 hover:border-zinc-400 hover:bg-white'
              }`}
            >
              {isAuthenticated ? 'Open Console' : 'Sign in'}
            </button>
          </div>
        </div>
      </section>

      {/* Interactive 2-Column Product Showcase (Micro1 Pillar Pattern) */}
      <section id="workflow" className="mx-auto max-w-6xl px-5 py-16 sm:px-8 sm:py-28">
        <div className="mx-auto max-w-2xl text-center">
          <h2
            className={`text-2xl font-medium tracking-[-0.025em] sm:text-4xl md:text-5xl ${
              isDark ? 'text-white/95' : 'text-zinc-950'
            }`}
            style={{ fontFamily: '"Outfit", "Inter", sans-serif' }}
          >
            Built for live boarding gates
          </h2>
          <p
            className={`mt-4 text-sm leading-relaxed sm:text-base ${
              isDark ? 'text-white/60' : 'text-zinc-600'
            }`}
          >
            One fast workspace for organizers and one clean ticket link for every traveler.
          </p>
          <div className="mt-5 flex justify-center">
            <button
              type="button"
              onClick={() => setGateDemoOpen(true)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-medium transition ${
                isDark
                  ? 'border-white/15 bg-[#191919] text-white/85 hover:border-white/30 hover:text-white'
                  : 'border-zinc-200 bg-white text-zinc-800 hover:border-zinc-300 hover:bg-zinc-50'
              }`}
            >
              <span>Try live gate demo</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div className="mt-16 grid items-center gap-10 lg:grid-cols-12 lg:gap-12">
          {/* Left Interactive List */}
          <div
            className={`divide-y border-y lg:col-span-5 ${
              isDark ? 'divide-white/[0.08] border-white/[0.08]' : 'divide-zinc-200 border-zinc-200'
            }`}
          >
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
                      className={`text-lg font-normal tracking-tight sm:text-2xl ${
                        isActive
                          ? isDark
                            ? 'text-white'
                            : 'text-zinc-950'
                          : isDark
                            ? 'text-white/35 hover:text-white/70'
                            : 'text-zinc-400 hover:text-zinc-700'
                      }`}
                      style={{ fontFamily: '"Outfit", "Inter", sans-serif' }}
                    >
                      {pillar.title}
                    </span>
                    <ChevronRight
                      className={`h-5 w-5 transition ${
                        isActive
                          ? isDark
                            ? 'text-white'
                            : 'text-zinc-950'
                          : isDark
                            ? 'text-white/25'
                            : 'text-zinc-300'
                      }`}
                    />
                  </div>
                  {isActive && (
                    <p
                      className={`mt-3 text-sm leading-relaxed ${
                        isDark ? 'text-white/65' : 'text-zinc-600'
                      }`}
                    >
                      {pillar.description}
                    </p>
                  )}
                </button>
              );
            })}
          </div>

          {/* Right Architectural Preview Card */}
          <div className="lg:col-span-7">
            <div
              className={`border p-6 sm:p-8 ${
                isDark
                  ? 'border-[#313131] bg-[#191919]'
                  : 'border-zinc-200 bg-white'
              }`}
            >
              {activePillar === 'events' && (
                <div className="space-y-5">
                  <div
                    className={`flex items-center justify-between border-b pb-4 ${
                      isDark ? 'border-white/[0.08]' : 'border-zinc-100'
                    }`}
                  >
                    <div>
                      <p
                        className={`text-[11px] uppercase tracking-wider ${
                          isDark ? 'text-white/45' : 'text-zinc-400'
                        }`}
                      >
                        Active Trip
                      </p>
                      <p className="mt-1 text-base font-medium">Lake Naivasha Weekend Trip</p>
                    </div>
                    <span
                      className={`border px-2.5 py-1 text-xs ${
                        isDark
                          ? 'border-white/15 bg-[#121212] text-white/80'
                          : 'border-zinc-200 bg-zinc-50 text-zinc-700'
                      }`}
                    >
                      Round-Trip
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
                    {[
                      ['Registered', '32'],
                      ['Paid', '30'],
                      ['Boarded', '28'],
                      ['Returned', '26'],
                    ].map(([label, val]) => (
                      <div
                        key={label}
                        className={`border p-3 ${
                          isDark
                            ? 'border-[#2A2A2A] bg-[#121212]'
                            : 'border-zinc-200/80 bg-zinc-50/70'
                        }`}
                      >
                        <p className={isDark ? 'text-white/45' : 'text-zinc-500'}>{label}</p>
                        <p className="mt-1 text-lg font-medium tabular-nums">{val}</p>
                      </div>
                    ))}
                  </div>
                  <p className={`text-xs ${isDark ? 'text-white/50' : 'text-zinc-500'}`}>
                    Each organizer account manages its own isolated events, pricing, and live logs.
                  </p>
                </div>
              )}

              {activePillar === 'passes' && (
                <div className="space-y-5">
                  <div
                    className={`flex items-start justify-between border-b pb-4 ${
                      isDark ? 'border-white/[0.08]' : 'border-zinc-100'
                    }`}
                  >
                    <div>
                      <p
                        className={`text-[11px] uppercase tracking-wider ${
                          isDark ? 'text-white/45' : 'text-zinc-400'
                        }`}
                      >
                        Digital Boarding Pass
                      </p>
                      <p className="mt-1 text-base font-medium">Sophia Chen · Seat B1</p>
                      <p className={`mt-0.5 text-xs ${isDark ? 'text-white/50' : 'text-zinc-500'}`}>
                        KES 4,500 · Lake Naivasha Trip
                      </p>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1.5 border px-2.5 py-1 text-xs font-medium ${
                        isDark
                          ? 'border-white/15 bg-[#121212] text-white/85'
                          : 'border-zinc-200 bg-zinc-50 text-zinc-800'
                      }`}
                    >
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Verified
                    </span>
                  </div>
                  <div className="flex items-center gap-5">
                    <div
                      className={`flex h-24 w-24 shrink-0 items-center justify-center border bg-white p-2 text-zinc-950 ${
                        isDark ? 'border-white/15' : 'border-zinc-200'
                      }`}
                    >
                      <QrCode className="h-16 w-16" />
                    </div>
                    <div className={`space-y-2 text-xs ${isDark ? 'text-white/65' : 'text-zinc-600'}`}>
                      <p className={`font-mono-code ${isDark ? 'text-white' : 'text-zinc-950'}`}>
                        PF-LAKE-6N2V5Q
                      </p>
                      <p>
                        Signed so screenshots or edited codes from outside the event are rejected at
                        the gate.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {activePillar === 'scanner' && (
                <div className="space-y-4">
                  <div
                    className={`flex items-center justify-between border-b pb-4 ${
                      isDark ? 'border-white/[0.08]' : 'border-zinc-100'
                    }`}
                  >
                    <div className="flex items-center gap-2 text-xs font-medium">
                      <RotateCcw className="h-3.5 w-3.5" />
                      Return Journey Mode
                    </div>
                    <span
                      className={`font-mono-code text-xs ${
                        isDark ? 'text-white/50' : 'text-zinc-500'
                      }`}
                    >
                      26 / 28 Returned
                    </span>
                  </div>
                  <div
                    className={`border border-l-2 p-4 ${
                      isDark
                        ? 'border-[#2A2A2A] border-l-white bg-[#121212]'
                        : 'border-zinc-200 border-l-zinc-950 bg-zinc-50/70'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <CheckCircle2 className="h-4 w-4" />
                      <p className="text-sm font-medium">Return Verified — Daniel Mwangi</p>
                    </div>
                    <p className={`mt-1 text-xs ${isDark ? 'text-white/55' : 'text-zinc-500'}`}>
                      Checked back in for return journey · Seat A2
                    </p>
                  </div>
                  <div
                    className={`border border-l-2 p-4 ${
                      isDark
                        ? 'border-[#2A2A2A] border-l-white/40 bg-[#121212]'
                        : 'border-zinc-200 border-l-zinc-400 bg-zinc-50/70'
                    }`}
                  >
                    <p className="text-sm font-medium">Already Checked In — Amara Okafor</p>
                    <p className={`mt-1 text-xs ${isDark ? 'text-white/55' : 'text-zinc-500'}`}>
                      Duplicate scan alert with audio warning · First scanned at 07:32 AM
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Editorial Statement Break */}
      <section
        className={`border-y px-5 py-12 text-center sm:py-20 ${
          isDark ? 'border-white/[0.08] bg-[#161616]' : 'border-zinc-200/80 bg-white'
        }`}
      >
        <p
          className={`mx-auto max-w-3xl text-xl font-normal tracking-[-0.02em] sm:text-3xl md:text-4xl ${
            isDark ? 'text-white/90' : 'text-zinc-900'
          }`}
          style={{ fontFamily: '"Outfit", "Inter", sans-serif' }}
        >
          Every traveler accounted for, from departure to return.
        </p>
      </section>

      {/* 3-Column Monochrome Architectural Proof Cards */}
      <section id="verification" className="mx-auto max-w-6xl px-5 py-16 sm:px-8 sm:py-28">
        <div className="mx-auto max-w-2xl text-center">
          <h2
            className={`text-2xl font-medium tracking-[-0.025em] sm:text-4xl md:text-5xl ${
              isDark ? 'text-white/95' : 'text-zinc-950'
            }`}
            style={{ fontFamily: '"Outfit", "Inter", sans-serif' }}
          >
            Reliable gate verification
          </h2>
          <p
            className={`mt-4 text-sm leading-relaxed sm:text-base ${
              isDark ? 'text-white/60' : 'text-zinc-600'
            }`}
          >
            Designed for fast boarding lines, offline-capable PWA use, and clear alerts.
          </p>
        </div>

        <div className="mt-14 grid gap-5 md:grid-cols-3">
          {[
            {
              title: 'Tamper-Evident QR',
              desc: 'Each pass carries a signed payload verified at scan time to block fake or edited tickets immediately.',
              rows: [
                { label: 'Signed Pass Check', val: '100%', width: '100%' },
                { label: 'Unpaid Ticket Block', val: 'Instant', width: '85%' },
              ],
              cta: 'Issue passes →',
              onClick: () => onNavigate(isAuthenticated ? '/app' : '/signup'),
            },
            {
              title: 'Duplicate Detection',
              desc: 'Reused tickets trigger a distinct warning sound and show the exact person and first scan time.',
              rows: [
                { label: 'Audio Alert Tone', val: 'Offline Ready', width: '100%' },
                { label: 'Audit Log Retention', val: 'Per Event', width: '90%' },
              ],
              cta: 'Test scanner →',
              onClick: () => setGateDemoOpen(true),
            },
            {
              title: 'Return Headcount',
              desc: 'Switch to Return mode on the way back and immediately see who has not yet scanned back onto the bus.',
              rows: [
                { label: 'Departure vs Return', val: '2 Legs', width: '100%' },
                { label: 'Missing Returnees', val: 'Live List', width: '82%' },
              ],
              cta: 'Create trip →',
              onClick: () => onNavigate(isAuthenticated ? '/app' : '/signup'),
            },
          ].map((card) => (
            <div
              key={card.title}
              className={`flex h-full flex-col border p-6 ${
                isDark ? 'border-[#313131] bg-[#191919]' : 'border-zinc-200 bg-white'
              }`}
            >
              <div className="flex-1">
                <h3 className="text-xl font-medium">{card.title}</h3>
                <p
                  className={`mt-2 text-xs leading-relaxed ${
                    isDark ? 'text-white/55' : 'text-zinc-600'
                  }`}
                >
                  {card.desc}
                </p>
              </div>
              <div
                className={`mt-6 space-y-3.5 border-t pt-4 text-xs ${
                  isDark ? 'border-white/[0.08]' : 'border-zinc-100'
                }`}
              >
                {card.rows.map((row) => (
                  <div key={row.label}>
                    <div className="flex items-center justify-between">
                      <span className={isDark ? 'text-white/80' : 'text-zinc-700'}>
                        {row.label}
                      </span>
                      <span
                        className={`font-mono-code ${
                          isDark ? 'text-white/55' : 'text-zinc-500'
                        }`}
                      >
                        {row.val}
                      </span>
                    </div>
                    <div
                      className={`mt-1.5 h-[2px] w-full ${
                        isDark ? 'bg-white/[0.08]' : 'bg-zinc-100'
                      }`}
                    >
                      <div
                        className={`h-full ${isDark ? 'bg-white/70' : 'bg-zinc-900'}`}
                        style={{ width: row.width }}
                      />
                    </div>
                  </div>
                ))}
              </div>
              <button
                type="button"
                onClick={card.onClick}
                className={`mt-6 w-full border py-2 text-xs font-medium transition ${
                  isDark
                    ? 'border-[#313131] bg-[#121212] text-white/80 hover:border-white/25 hover:text-white'
                    : 'border-zinc-200 bg-zinc-50/70 text-zinc-800 hover:border-zinc-300 hover:bg-zinc-100'
                }`}
              >
                {card.cta}
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Footer */}
      <footer
        className={`border-t px-5 pt-20 pb-10 sm:px-8 ${
          isDark ? 'border-white/[0.08] bg-[#121212]' : 'border-zinc-200/80 bg-[#FAFAFA]'
        }`}
      >
        <div className="mx-auto max-w-6xl">
          <div className="text-center">
            <h2
              className={`text-2xl font-normal tracking-[-0.025em] sm:text-4xl md:text-5xl ${
                isDark ? 'text-white/90' : 'text-zinc-950'
              }`}
              style={{ fontFamily: '"Outfit", "Inter", sans-serif' }}
            >
              Ready for your next departure.
            </h2>
            <div className="mt-8 flex justify-center">
              <button
                type="button"
                onClick={() => onNavigate(isAuthenticated ? '/app' : '/signup')}
                className={`inline-flex items-center gap-2.5 rounded-lg py-2.5 pr-2.5 pl-5 text-sm font-medium transition ${
                  isDark
                    ? 'bg-white/95 text-[#121212] hover:bg-white'
                    : 'bg-zinc-950 text-white hover:bg-zinc-800'
                }`}
              >
                <span>{isAuthenticated ? 'Open Console' : 'Get started'}</span>
                <span
                  className={`flex h-6 w-6 items-center justify-center rounded ${
                    isDark ? 'bg-[#121212] text-white' : 'bg-white/15 text-white'
                  }`}
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </span>
              </button>
            </div>
          </div>

          <div
            className={`mt-20 grid gap-8 border-t pt-10 text-xs sm:grid-cols-2 lg:grid-cols-4 ${
              isDark ? 'border-white/[0.08] text-white/50' : 'border-zinc-200 text-zinc-500'
            }`}
          >
            <div>
              <p className={`font-semibold ${isDark ? 'text-white' : 'text-zinc-950'}`}>PassFlow</p>
              <p className="mt-2 max-w-xs leading-relaxed">
                QR registration, boarding verification, and return-journey tracking for trips and
                events.
              </p>
            </div>
            <div className="space-y-2">
              <p className={`font-medium ${isDark ? 'text-white/80' : 'text-zinc-800'}`}>Platform</p>
              <div>
                <button
                  type="button"
                  onClick={() => onNavigate('/signup')}
                  className={isDark ? 'hover:text-white' : 'hover:text-zinc-950'}
                >
                  Create account
                </button>
              </div>
              <div>
                <button
                  type="button"
                  onClick={() => onNavigate('/login')}
                  className={isDark ? 'hover:text-white' : 'hover:text-zinc-950'}
                >
                  Sign in
                </button>
              </div>
            </div>
            <div className="space-y-2">
              <p className={`font-medium ${isDark ? 'text-white/80' : 'text-zinc-800'}`}>
                Trust &amp; Help
              </p>
              <div>
                <button
                  type="button"
                  onClick={() => onNavigate('/how-it-works')}
                  className={isDark ? 'hover:text-white' : 'hover:text-zinc-950'}
                >
                  How It Works
                </button>
              </div>
              <div>
                <button
                  type="button"
                  onClick={() => onNavigate('/security')}
                  className={isDark ? 'hover:text-white' : 'hover:text-zinc-950'}
                >
                  Security
                </button>
              </div>
              <div>
                <button
                  type="button"
                  onClick={() => onNavigate('/help')}
                  className={isDark ? 'hover:text-white' : 'hover:text-zinc-950'}
                >
                  Help &amp; FAQ
                </button>
              </div>
            </div>
            <div className="space-y-2">
              <p className={`font-medium ${isDark ? 'text-white/80' : 'text-zinc-800'}`}>Legal</p>
              <div>
                <button
                  type="button"
                  onClick={() => onNavigate('/privacy')}
                  className={isDark ? 'hover:text-white' : 'hover:text-zinc-950'}
                >
                  Privacy Policy
                </button>
              </div>
              <div>
                <button
                  type="button"
                  onClick={() => onNavigate('/terms')}
                  className={isDark ? 'hover:text-white' : 'hover:text-zinc-950'}
                >
                  Terms of Service
                </button>
              </div>
              <div>
                <button
                  type="button"
                  onClick={() => onNavigate('/cookies')}
                  className={isDark ? 'hover:text-white' : 'hover:text-zinc-950'}
                >
                  Cookie Policy
                </button>
              </div>
            </div>
          </div>

          <div
            className={`mt-10 flex flex-col items-center justify-between gap-3 border-t pt-6 text-xs sm:flex-row ${
              isDark ? 'border-white/[0.08] text-white/45' : 'border-zinc-200 text-zinc-500'
            }`}
          >
            <p>© {new Date().getFullYear()} PassFlow. All rights reserved.</p>
            <p>
              Made by{' '}
              <a
                href="https://github.com/Eliahhango"
                target="_blank"
                rel="noopener noreferrer"
                className={`font-medium underline-offset-4 hover:underline ${
                  isDark ? 'text-white/80 hover:text-white' : 'text-zinc-900 hover:text-zinc-950'
                }`}
              >
                Eliah Hango
              </a>
              {' · '}
              <a
                href="https://github.com/Eliahhango"
                target="_blank"
                rel="noopener noreferrer"
                className={`underline-offset-4 hover:underline ${
                  isDark ? 'text-white/65 hover:text-white' : 'text-zinc-600 hover:text-zinc-950'
                }`}
              >
                GitHub
              </a>
            </p>
          </div>

          <div className="mt-10 select-none pt-2 pb-4 text-center">
            <p
              className={`text-[15vw] font-medium leading-[1.15] tracking-[-0.04em] sm:text-[120px] ${
                isDark ? 'text-white/[0.05]' : 'text-zinc-950/[0.05]'
              }`}
              style={{ fontFamily: '"Outfit", "Inter", sans-serif' }}
            >
              PassFlow
            </p>
          </div>
        </div>
      </footer>
      <GateDemoModal
        open={gateDemoOpen}
        isDark={isDark}
        isAuthenticated={isAuthenticated}
        onClose={() => setGateDemoOpen(false)}
        onCreateAccount={() => onNavigate(isAuthenticated ? '/app' : '/signup')}
      />
    </div>
  );
}
