import { useState } from 'react';
import { ArrowLeft, Moon, QrCode, Sun } from 'lucide-react';

export type InfoRoute = '/how-it-works' | '/privacy' | '/terms' | '/cookies' | '/security' | '/help';

interface InfoPageProps {
  route: InfoRoute;
  isAuthenticated: boolean;
  onNavigate: (path: string) => void;
}

const INFO_NAV: { path: InfoRoute; label: string }[] = [
  { path: '/how-it-works', label: 'How It Works' },
  { path: '/help', label: 'Help & FAQ' },
  { path: '/security', label: 'Security' },
  { path: '/privacy', label: 'Privacy Policy' },
  { path: '/terms', label: 'Terms of Service' },
  { path: '/cookies', label: 'Cookie Policy' },
];

export function InfoPage({ route, isAuthenticated, onNavigate }: InfoPageProps) {
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    if (typeof window === 'undefined') return 'dark';
    const saved = localStorage.getItem('passflow_landing_theme');
    return saved === 'light' ? 'light' : 'dark';
  });

  const isDark = theme === 'dark';

  const toggleTheme = () => {
    const next = isDark ? 'light' : 'dark';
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
        isDark ? 'bg-[#121212] text-white/90' : 'bg-[#FAFAFA] text-zinc-950'
      }`}
    >
      {/* Top Header */}
      <header
        className={`sticky top-0 z-30 border-b backdrop-blur-md ${
          isDark
            ? 'border-white/[0.08] bg-[#121212]/85'
            : 'border-zinc-200/80 bg-white/90'
        }`}
      >
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="flex items-center gap-2 text-left"
            >
              <span
                className={`flex h-7 w-7 items-center justify-center rounded-lg border ${
                  isDark
                    ? 'border-white/15 bg-[#191919] text-white'
                    : 'border-zinc-200 bg-zinc-950 text-white'
                }`}
              >
                <QrCode className="h-4 w-4" />
              </span>
              <span
                className={`text-[15px] font-medium tracking-tight ${
                  isDark ? 'text-white' : 'text-zinc-950'
                }`}
                style={{ fontFamily: '"Outfit", "Inter", sans-serif' }}
              >
                PassFlow
              </span>
            </button>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              title={isDark ? 'Light mode' : 'Dark mode'}
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition ${
                isDark
                  ? 'border-white/15 bg-[#191919] text-white/80 hover:border-white/30 hover:text-white'
                  : 'border-zinc-200 bg-white text-zinc-600 hover:border-zinc-300 hover:text-zinc-950'
              }`}
            >
              {isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 py-1.5 text-xs font-medium transition sm:px-3 ${
                isDark
                  ? 'border-[#313131] bg-[#191919] text-white/80 hover:border-white/30 hover:text-white'
                  : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50'
              }`}
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Home
            </button>
            <button
              type="button"
              onClick={() => onNavigate(isAuthenticated ? '/app' : '/login')}
              className={`shrink-0 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-medium transition sm:px-3 ${
                isDark
                  ? 'bg-white/95 text-[#121212] hover:bg-white'
                  : 'bg-zinc-950 text-white hover:bg-zinc-800'
              }`}
            >
              {isAuthenticated ? 'Open Console' : 'Sign in'}
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto grid max-w-5xl gap-8 px-4 py-10 sm:px-6 md:grid-cols-12 md:py-14">
        {/* Left Policy Navigation */}
        <aside className="md:col-span-3">
          <p
            className={`px-2.5 text-[11px] font-semibold uppercase tracking-wider ${
              isDark ? 'text-white/40' : 'text-zinc-400'
            }`}
          >
            Documentation &amp; Legal
          </p>
          <nav className="mt-2.5 flex flex-wrap gap-1 md:flex-col">
            {INFO_NAV.map((item) => {
              const active = route === item.path;
              return (
                <button
                  key={item.path}
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onNavigate(item.path);
                  }}
                  className={`rounded-lg px-2.5 py-2 text-left text-xs transition focus:outline-none ${
                    active
                      ? isDark
                        ? 'bg-white/95 font-medium text-[#121212] focus-visible:ring-2 focus-visible:ring-white/40'
                        : 'bg-zinc-950 font-medium text-white focus-visible:ring-2 focus-visible:ring-zinc-950/30'
                      : isDark
                        ? 'font-medium text-white/60 hover:bg-white/[0.06] hover:text-white focus-visible:bg-white/[0.06] focus-visible:text-white'
                        : 'font-medium text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950 focus-visible:bg-zinc-100 focus-visible:text-zinc-950'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Main Content Card */}
        <main className="md:col-span-9">
          <article
            className={`break-words rounded-2xl border p-5 sm:p-8 ${
              isDark ? 'border-[#313131] bg-[#191919]' : 'border-zinc-200/80 bg-white'
            }`}
          >
            {route === '/how-it-works' && (
              <div className="space-y-8">
                <div
                  className={`border-b pb-5 ${
                    isDark ? 'border-white/[0.08]' : 'border-zinc-100'
                  }`}
                >
                  <p
                    className={`text-xs font-medium ${
                      isDark ? 'text-white/45' : 'text-zinc-400'
                    }`}
                  >
                    System Guide
                  </p>
                  <h1
                    className={`mt-1.5 text-2xl font-medium tracking-[-0.02em] sm:text-3xl ${
                      isDark ? 'text-white' : 'text-zinc-950'
                    }`}
                    style={{ fontFamily: '"Outfit", "Inter", sans-serif' }}
                  >
                    How PassFlow Works
                  </h1>
                  <p
                    className={`mt-2 text-sm leading-relaxed ${
                      isDark ? 'text-white/65' : 'text-zinc-600'
                    }`}
                  >
                    A complete step-by-step overview of how event planners and trip organizers
                    create events, issue verified QR passes, scan at boarding, and track return
                    journeys.
                  </p>
                </div>

                <div className="space-y-4">
                  {[
                    {
                      step: '01',
                      title: 'Create an Event or Round-Trip',
                      body: 'Sign in to your private organizer workspace and create a Single-Entry event or a Round-Trip journey. Set the date, departure point, destination, ticket price, capacity, and a custom welcome message that travelers will see on their digital ticket.',
                    },
                    {
                      step: '02',
                      title: 'Register Travelers & Record Payment',
                      body: 'Add participants under People and mark whether each person is Paid or Unpaid. PassFlow automatically generates a unique, tamper-evident QR boarding pass and ticket number for every registered traveler.',
                    },
                    {
                      step: '03',
                      title: 'Share Digital Ticket Links',
                      body: 'Click Share Link on any participant to send their personal pass via WhatsApp, SMS, or email. Travelers open the link on their phone—no app install or login needed—to view their welcome message, amount paid, and QR code, or save and print it.',
                    },
                    {
                      step: '04',
                      title: 'Scan Passes at Departure / Check-In',
                      body: 'Open Scanner on your phone and point the rear camera at each traveler’s QR code. Paid tickets clear immediately with a green confirmation and success chime. Unpaid tickets are blocked, fake or edited QR codes fail verification, and already-scanned tickets trigger an audio warning naming the exact person and original scan time.',
                    },
                    {
                      step: '05',
                      title: 'Switch to Return Leg on the Way Back',
                      body: 'For round-trip journeys, switch the scanner toggle to Return Leg before heading back. As travelers scan in again, PassFlow records their return time and updates the Not Yet Returned list so you immediately know if anyone is still missing.',
                    },
                    {
                      step: '06',
                      title: 'Review Audit Logs & Install as a Mobile App',
                      body: 'Every verified boarding, duplicate warning, and blocked pass is recorded in the Audit Log for your event. You can also install PassFlow to your phone’s home screen as a Progressive Web App (PWA) for fast access at the gate.',
                    },
                  ].map((item) => (
                    <div
                      key={item.step}
                      className={`flex gap-4 rounded-xl border p-4 ${
                        isDark
                          ? 'border-[#2A2A2A] bg-[#121212]'
                          : 'border-zinc-200/80 bg-zinc-50/60'
                      }`}
                    >
                      <span
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg font-mono-code text-xs font-semibold ${
                          isDark ? 'bg-white/95 text-[#121212]' : 'bg-zinc-950 text-white'
                        }`}
                      >
                        {item.step}
                      </span>
                      <div>
                        <h2
                          className={`text-sm font-semibold ${
                            isDark ? 'text-white' : 'text-zinc-950'
                          }`}
                        >
                          {item.title}
                        </h2>
                        <p
                          className={`mt-1 text-xs leading-relaxed ${
                            isDark ? 'text-white/60' : 'text-zinc-600'
                          }`}
                        >
                          {item.body}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>

                <div
                  className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-5 py-4 ${
                    isDark
                      ? 'border-[#2A2A2A] bg-[#121212]'
                      : 'border-zinc-200 bg-zinc-50'
                  }`}
                >
                  <div>
                    <p
                      className={`text-sm font-semibold ${
                        isDark ? 'text-white' : 'text-zinc-950'
                      }`}
                    >
                      Ready to organize a trip?
                    </p>
                    <p className={`text-xs ${isDark ? 'text-white/55' : 'text-zinc-500'}`}>
                      Create an account or open your console to set up your first event.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate(isAuthenticated ? '/app' : '/signup')}
                    className={`rounded-lg px-4 py-2 text-xs font-medium transition ${
                      isDark
                        ? 'bg-white/95 text-[#121212] hover:bg-white'
                        : 'bg-zinc-950 text-white hover:bg-zinc-800'
                    }`}
                  >
                    {isAuthenticated ? 'Open Console' : 'Get Started'}
                  </button>
                </div>
              </div>
            )}

            {route === '/privacy' && (
              <div className="space-y-6">
                <div
                  className={`border-b pb-5 ${
                    isDark ? 'border-white/[0.08]' : 'border-zinc-100'
                  }`}
                >
                  <p className={`text-xs font-medium ${isDark ? 'text-white/45' : 'text-zinc-400'}`}>
                    Last updated: December 28, 2026
                  </p>
                  <h1
                    className={`mt-1.5 text-2xl font-medium tracking-[-0.02em] sm:text-3xl ${
                      isDark ? 'text-white' : 'text-zinc-950'
                    }`}
                    style={{ fontFamily: '"Outfit", "Inter", sans-serif' }}
                  >
                    Privacy Policy
                  </h1>
                  <p className={`mt-2 text-sm leading-relaxed ${isDark ? 'text-white/65' : 'text-zinc-600'}`}>
                    PassFlow is built to help event organizers and trip planners manage check-ins
                    without unnecessary data collection.
                  </p>
                </div>

                {[
                  [
                    '1. Information We Store',
                    'When you create an organizer account, we store your name, email address, optional organization name, and authentication credentials. Inside your workspace, PassFlow stores the events, participant names, optional phone numbers, seat assignments, payment statuses, and scan timestamps that you enter.',
                  ],
                  [
                    '2. Camera & QR Scanning Privacy',
                    "When you use the live QR scanner, your device's camera stream is processed entirely inside your browser in real time. PassFlow never records, saves, or uploads camera video or photos.",
                  ],
                  [
                    '3. Shared Ticket Links',
                    'When you share a traveler ticket link, the ticket details (event name, route, date, traveler name, seat, amount paid, and signed QR code) are encoded inside the link itself so the traveler can view their pass without creating an account.',
                  ],
                  [
                    '4. Your Control & Deletion',
                    "Each organizer's workspace is isolated to their account. You can remove participants, clear scan audit logs, or delete entire events at any time directly from the console.",
                  ],
                ].map(([heading, text]) => (
                  <section key={heading} className="space-y-2">
                    <h2 className={`text-sm font-semibold ${isDark ? 'text-white' : 'text-zinc-950'}`}>
                      {heading}
                    </h2>
                    <p className={`text-xs leading-relaxed ${isDark ? 'text-white/60' : 'text-zinc-600'}`}>
                      {text}
                    </p>
                  </section>
                ))}
              </div>
            )}

            {route === '/terms' && (
              <div className="space-y-6">
                <div
                  className={`border-b pb-5 ${
                    isDark ? 'border-white/[0.08]' : 'border-zinc-100'
                  }`}
                >
                  <p className={`text-xs font-medium ${isDark ? 'text-white/45' : 'text-zinc-400'}`}>
                    Last updated: December 28, 2026
                  </p>
                  <h1
                    className={`mt-1.5 text-2xl font-medium tracking-[-0.02em] sm:text-3xl ${
                      isDark ? 'text-white' : 'text-zinc-950'
                    }`}
                    style={{ fontFamily: '"Outfit", "Inter", sans-serif' }}
                  >
                    Terms of Service
                  </h1>
                  <p className={`mt-2 text-sm leading-relaxed ${isDark ? 'text-white/65' : 'text-zinc-600'}`}>
                    By creating an account or using PassFlow, you agree to the following terms.
                  </p>
                </div>

                {[
                  [
                    '1. Organizer Responsibilities',
                    'Organizers are responsible for the accuracy of their event details, ticket pricing, participant payment statuses, and ensuring they have permission to record participant names and contact details for their trips or events.',
                  ],
                  [
                    '2. Acceptable Use',
                    "You agree not to forge, alter, or bypass QR pass verification, attempt to access another organizer's account, or use PassFlow for unlawful activities.",
                  ],
                  [
                    '3. Service Availability',
                    'PassFlow is provided "as is" with offline-capable browser support so you can continue scanning passes during trips even with limited internet connectivity. Always keep your device charged and backed up before departure.',
                  ],
                ].map(([heading, text]) => (
                  <section key={heading} className="space-y-2">
                    <h2 className={`text-sm font-semibold ${isDark ? 'text-white' : 'text-zinc-950'}`}>
                      {heading}
                    </h2>
                    <p className={`text-xs leading-relaxed ${isDark ? 'text-white/60' : 'text-zinc-600'}`}>
                      {text}
                    </p>
                  </section>
                ))}
              </div>
            )}

            {route === '/cookies' && (
              <div className="space-y-6">
                <div
                  className={`border-b pb-5 ${
                    isDark ? 'border-white/[0.08]' : 'border-zinc-100'
                  }`}
                >
                  <p className={`text-xs font-medium ${isDark ? 'text-white/45' : 'text-zinc-400'}`}>
                    Last updated: December 28, 2026
                  </p>
                  <h1
                    className={`mt-1.5 text-2xl font-medium tracking-[-0.02em] sm:text-3xl ${
                      isDark ? 'text-white' : 'text-zinc-950'
                    }`}
                    style={{ fontFamily: '"Outfit", "Inter", sans-serif' }}
                  >
                    Cookie &amp; Storage Policy
                  </h1>
                  <p className={`mt-2 text-sm leading-relaxed ${isDark ? 'text-white/65' : 'text-zinc-600'}`}>
                    PassFlow does not use advertising, analytics, or third-party tracking cookies.
                  </p>
                </div>

                <section className="space-y-2">
                  <h2 className={`text-sm font-semibold ${isDark ? 'text-white' : 'text-zinc-950'}`}>
                    Essential Browser Storage Only
                  </h2>
                  <p className={`text-xs leading-relaxed ${isDark ? 'text-white/60' : 'text-zinc-600'}`}>
                    To keep you signed in and ensure your events, participants, and QR scans work
                    reliably as a Progressive Web App (PWA), PassFlow uses essential browser
                    storage (
                    <code
                      className={`rounded px-1 py-0.5 font-mono-code text-[0.9em] ${
                        isDark ? 'bg-white/10 text-white/90' : 'bg-zinc-100 text-zinc-800'
                      }`}
                    >
                      sessionStorage
                    </code>
                    ,{' '}
                    <code
                      className={`rounded px-1 py-0.5 font-mono-code text-[0.9em] ${
                        isDark ? 'bg-white/10 text-white/90' : 'bg-zinc-100 text-zinc-800'
                      }`}
                    >
                      localStorage
                    </code>{' '}
                    and Service Worker cache):
                  </p>
                  <ul
                    className={`mt-2 list-disc space-y-1.5 pl-5 text-xs ${
                      isDark ? 'text-white/60' : 'text-zinc-600'
                    }`}
                  >
                    <li>
                      <strong className={isDark ? 'text-white' : 'text-zinc-900'}>
                        Session Storage:
                      </strong>{' '}
                      Holds your organizer sign-in token for the current browser tab only, so
                      closing the tab signs you out.
                    </li>
                    <li>
                      <strong className={isDark ? 'text-white' : 'text-zinc-900'}>
                        Offline Queue &amp; App Cache:
                      </strong>{' '}
                      Stores scans recorded while offline until they sync, and keeps the app shell
                      loadable with weak cellular signal at boarding gates.
                    </li>
                    <li>
                      <strong className={isDark ? 'text-white' : 'text-zinc-900'}>
                        Display Preference:
                      </strong>{' '}
                      Remembers your Dark or Light mode selection across pages.
                    </li>
                  </ul>
                </section>
              </div>
            )}

            {route === '/security' && (
              <div className="space-y-6">
                <div
                  className={`border-b pb-5 ${
                    isDark ? 'border-white/[0.08]' : 'border-zinc-100'
                  }`}
                >
                  <p className={`text-xs font-medium ${isDark ? 'text-white/45' : 'text-zinc-400'}`}>
                    Trust &amp; Pass Integrity
                  </p>
                  <h1
                    className={`mt-1.5 text-2xl font-medium tracking-[-0.02em] sm:text-3xl ${
                      isDark ? 'text-white' : 'text-zinc-950'
                    }`}
                    style={{ fontFamily: '"Outfit", "Inter", sans-serif' }}
                  >
                    Security &amp; Ticket Verification
                  </h1>
                  <p className={`mt-2 text-sm leading-relaxed ${isDark ? 'text-white/65' : 'text-zinc-600'}`}>
                    How PassFlow protects against fake tickets, reused passes, and unpaid boarding.
                  </p>
                </div>

                {[
                  [
                    '1. Tamper-Evident Signed QR Passes',
                    "Every event has its own unique secret key. Each participant's QR code is signed with HMAC-SHA256, and the key never leaves the event's organizer workspace. Verification is enforced by the PassFlow API server, which blocks edited or fabricated passes as fake or invalid tickets.",
                  ],
                  [
                    '2. Server-Verified Duplicate & Payment Checks',
                    'Every scan is verified by the API server, which atomically records a timestamp for Departure and Return legs. Scanning an already-used pass triggers an audio alert and displays the traveler\'s name and original scan time. Unpaid participants are automatically blocked.',
                  ],
                  [
                    '3. Organizer Data Isolation',
                    'All events, participants, and scan logs are stored in Postgres. Every API request is authenticated and strictly scoped to the signed-in organizer\'s user ID, so organizers can only access and modify their own records.',
                  ],
                ].map(([heading, text]) => (
                  <section key={heading} className="space-y-2">
                    <h2 className={`text-sm font-semibold ${isDark ? 'text-white' : 'text-zinc-950'}`}>
                      {heading}
                    </h2>
                    <p className={`text-xs leading-relaxed ${isDark ? 'text-white/60' : 'text-zinc-600'}`}>
                      {text}
                    </p>
                  </section>
                ))}
              </div>
            )}

            {route === '/help' && (
              <div className="space-y-6">
                <div
                  className={`border-b pb-5 ${
                    isDark ? 'border-white/[0.08]' : 'border-zinc-100'
                  }`}
                >
                  <p className={`text-xs font-medium ${isDark ? 'text-white/45' : 'text-zinc-400'}`}>
                    Organizer &amp; Traveler Guide
                  </p>
                  <h1
                    className={`mt-1.5 text-2xl font-medium tracking-[-0.02em] sm:text-3xl ${
                      isDark ? 'text-white' : 'text-zinc-950'
                    }`}
                    style={{ fontFamily: '"Outfit", "Inter", sans-serif' }}
                  >
                    Help &amp; Frequently Asked Questions
                  </h1>
                  <p className={`mt-2 text-sm leading-relaxed ${isDark ? 'text-white/65' : 'text-zinc-600'}`}>
                    Quick answers for setting up trips, sharing tickets, and scanning at the gate.
                  </p>
                </div>

                <div className="space-y-5">
                  {[
                    [
                      'How do I share a ticket with a traveler?',
                      'Open People, find the traveler, and click Share Link (or open their QR Pass and click Copy Ticket Link). Send that link via WhatsApp, SMS, or email—the traveler can open it on any phone to see their welcome message, amount paid, and QR code.',
                    ],
                    [
                      'How does Return Journey scanning work?',
                      'When creating a trip, choose Round-Trip. On the way back, open Scanner and switch the top toggle to Return Leg. As travelers scan back in, the Awaiting Return Scan list updates live so you know who is still missing.',
                    ],
                    [
                      "What happens if someone uses a screenshot of someone else's QR code?",
                      'Once the first person boards, their ticket is marked as checked in. If anyone tries to scan that same QR code again, PassFlow plays a warning chime and shows "Already Checked In — [Name]" with the exact time it was first used.',
                    ],
                    [
                      'Can I install PassFlow on my phone?',
                      'Yes! PassFlow is a Progressive Web App (PWA). On iPhone Safari tap Share → Add to Home Screen; on Android Chrome tap the menu and select Install app.',
                    ],
                  ].map(([q, a]) => (
                    <div key={q}>
                      <h2 className={`text-sm font-semibold ${isDark ? 'text-white' : 'text-zinc-950'}`}>
                        {q}
                      </h2>
                      <p className={`mt-1 text-xs leading-relaxed ${isDark ? 'text-white/60' : 'text-zinc-600'}`}>
                        {a}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </article>
        </main>
      </div>
    </div>
  );
}
