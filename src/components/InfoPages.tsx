import { ArrowLeft, QrCode } from 'lucide-react';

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
  return (
    <div className="min-h-screen bg-[#FAFAFA] text-zinc-950">
      {/* Top Header */}
      <header className="sticky top-0 z-30 border-b border-zinc-200/80 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="flex items-center gap-2 text-left"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-zinc-950 text-white">
                <QrCode className="h-4 w-4" />
              </span>
              <span
                className="text-[15px] font-medium tracking-tight text-zinc-950"
                style={{ fontFamily: '"Outfit", "Inter", sans-serif' }}
              >
                PassFlow
              </span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Home
            </button>
            <button
              type="button"
              onClick={() => onNavigate(isAuthenticated ? '/app' : '/login')}
              className="rounded-lg bg-zinc-950 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-800"
            >
              {isAuthenticated ? 'Open Console' : 'Sign in'}
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto grid max-w-5xl gap-8 px-4 py-10 sm:px-6 md:grid-cols-12 md:py-14">
        {/* Left Policy Navigation */}
        <aside className="md:col-span-3">
          <p className="px-2.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
            Documentation &amp; Legal
          </p>
          <nav className="mt-2.5 flex flex-wrap gap-1 md:flex-col">
            {INFO_NAV.map((item) => {
              const active = route === item.path;
              return (
                <button
                  key={item.path}
                  type="button"
                  onClick={() => onNavigate(item.path)}
                  className={`rounded-lg px-2.5 py-2 text-left text-xs transition ${
                    active
                      ? 'bg-zinc-950 font-medium text-white'
                      : 'font-medium text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950'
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
          <article className="rounded-2xl border border-zinc-200/80 bg-white p-6 sm:p-8">
            {route === '/how-it-works' && (
              <div className="space-y-8">
                <div className="border-b border-zinc-100 pb-5">
                  <p className="text-xs font-medium text-zinc-400">System Guide</p>
                  <h1
                    className="mt-1.5 text-2xl font-medium tracking-[-0.02em] text-zinc-950 sm:text-3xl"
                    style={{ fontFamily: '"Outfit", "Inter", sans-serif' }}
                  >
                    How PassFlow Works
                  </h1>
                  <p className="mt-2 text-sm leading-relaxed text-zinc-600">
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
                      body: 'Sign in to your private organizer workspace and create a Single-Entry event or a Round-Trip journey. Set the date, departure point, destination, ticket price, capacity, and a custom welcome message that travellers will see on their digital ticket.',
                    },
                    {
                      step: '02',
                      title: 'Register Travellers & Record Payment',
                      body: 'Add participants under People and mark whether each person is Paid or Unpaid. PassFlow automatically generates a unique, tamper-evident QR boarding pass and ticket number for every registered traveller.',
                    },
                    {
                      step: '03',
                      title: 'Share Digital Ticket Links',
                      body: 'Click Share Link on any participant to send their personal pass via WhatsApp, SMS, or email. Travellers open the link on their phone—no app install or login needed—to view their welcome message, amount paid, and QR code, or save and print it.',
                    },
                    {
                      step: '04',
                      title: 'Scan Passes at Departure / Check-In',
                      body: 'Open Scanner on your phone and point the rear camera at each traveller’s QR code. Paid tickets clear immediately with a green confirmation and success chime. Unpaid tickets are blocked, fake or edited QR codes fail verification, and already-scanned tickets trigger an audio warning naming the exact person and original scan time.',
                    },
                    {
                      step: '05',
                      title: 'Switch to Return Leg on the Way Back',
                      body: 'For round-trip journeys, switch the scanner toggle to Return Leg before heading back. As travellers scan in again, PassFlow records their return time and updates the Not Yet Returned list so you immediately know if anyone is still missing.',
                    },
                    {
                      step: '06',
                      title: 'Review Audit Logs & Install as a Mobile App',
                      body: 'Every verified boarding, duplicate warning, and blocked pass is recorded in the Audit Log for your event. You can also install PassFlow to your phone’s home screen as a Progressive Web App (PWA) for fast access at the gate.',
                    },
                  ].map((item) => (
                    <div
                      key={item.step}
                      className="flex gap-4 rounded-xl border border-zinc-200/80 bg-zinc-50/60 p-4"
                    >
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-zinc-950 font-mono-code text-xs font-semibold text-white">
                        {item.step}
                      </span>
                      <div>
                        <h2 className="text-sm font-semibold text-zinc-950">{item.title}</h2>
                        <p className="mt-1 text-xs leading-relaxed text-zinc-600">{item.body}</p>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-zinc-50 px-5 py-4">
                  <div>
                    <p className="text-sm font-semibold text-zinc-950">Ready to organize a trip?</p>
                    <p className="text-xs text-zinc-500">
                      Create an account or open your console to set up your first event.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate(isAuthenticated ? '/app' : '/signup')}
                    className="rounded-lg bg-zinc-950 px-4 py-2 text-xs font-medium text-white hover:bg-zinc-800"
                  >
                    {isAuthenticated ? 'Open Console' : 'Get Started'}
                  </button>
                </div>
              </div>
            )}

            {route === '/privacy' && (
              <div className="space-y-6">
                <div className="border-b border-zinc-100 pb-5">
                  <p className="text-xs font-medium text-zinc-400">Last updated: December 28, 2026</p>
                  <h1
                    className="mt-1.5 text-2xl font-medium tracking-[-0.02em] text-zinc-950 sm:text-3xl"
                    style={{ fontFamily: '"Outfit", "Inter", sans-serif' }}
                  >
                    Privacy Policy
                  </h1>
                  <p className="mt-2 text-sm leading-relaxed text-zinc-600">
                    PassFlow is built to help event organizers and trip planners manage check-ins
                    without unnecessary data collection.
                  </p>
                </div>

                <section className="space-y-2">
                  <h2 className="text-sm font-semibold text-zinc-950">1. Information We Store</h2>
                  <p className="text-xs leading-relaxed text-zinc-600">
                    When you create an organizer account, we store your name, email address,
                    optional organization name, and a salted password hash. Inside your workspace,
                    PassFlow stores the events, participant names, optional phone numbers, seat
                    assignments, payment statuses, and scan timestamps that you enter.
                  </p>
                </section>

                <section className="space-y-2">
                  <h2 className="text-sm font-semibold text-zinc-950">
                    2. Camera &amp; QR Scanning Privacy
                  </h2>
                  <p className="text-xs leading-relaxed text-zinc-600">
                    When you use the live QR scanner, your device&apos;s camera stream is processed
                    entirely inside your browser in real time. PassFlow never records, saves, or
                    uploads camera video or photos.
                  </p>
                </section>

                <section className="space-y-2">
                  <h2 className="text-sm font-semibold text-zinc-950">3. Shared Ticket Links</h2>
                  <p className="text-xs leading-relaxed text-zinc-600">
                    When you share a traveller ticket link, the ticket details (event name, route,
                    date, traveller name, seat, amount paid, and signed QR code) are encoded inside
                    the link itself so the traveller can view their pass without creating an account.
                  </p>
                </section>

                <section className="space-y-2">
                  <h2 className="text-sm font-semibold text-zinc-950">4. Your Control &amp; Deletion</h2>
                  <p className="text-xs leading-relaxed text-zinc-600">
                    Each organizer&apos;s workspace is isolated to their account. You can remove
                    participants, clear scan audit logs, or delete entire events at any time
                    directly from the console.
                  </p>
                </section>
              </div>
            )}

            {route === '/terms' && (
              <div className="space-y-6">
                <div className="border-b border-zinc-100 pb-5">
                  <p className="text-xs font-medium text-zinc-400">Last updated: December 28, 2026</p>
                  <h1
                    className="mt-1.5 text-2xl font-medium tracking-[-0.02em] text-zinc-950 sm:text-3xl"
                    style={{ fontFamily: '"Outfit", "Inter", sans-serif' }}
                  >
                    Terms of Service
                  </h1>
                  <p className="mt-2 text-sm leading-relaxed text-zinc-600">
                    By creating an account or using PassFlow, you agree to the following terms.
                  </p>
                </div>

                <section className="space-y-2">
                  <h2 className="text-sm font-semibold text-zinc-950">1. Organizer Responsibilities</h2>
                  <p className="text-xs leading-relaxed text-zinc-600">
                    Organizers are responsible for the accuracy of their event details, ticket
                    pricing, participant payment statuses, and ensuring they have permission to
                    record participant names and contact details for their trips or events.
                  </p>
                </section>

                <section className="space-y-2">
                  <h2 className="text-sm font-semibold text-zinc-950">2. Acceptable Use</h2>
                  <p className="text-xs leading-relaxed text-zinc-600">
                    You agree not to forge, alter, or bypass QR pass verification, attempt to
                    access another organizer&apos;s account, or use PassFlow for unlawful activities.
                  </p>
                </section>

                <section className="space-y-2">
                  <h2 className="text-sm font-semibold text-zinc-950">3. Service Availability</h2>
                  <p className="text-xs leading-relaxed text-zinc-600">
                    PassFlow is provided &ldquo;as is&rdquo; with offline-capable browser storage so
                    you can continue scanning passes during trips even with limited internet
                    connectivity. Always keep your device charged and backed up before departure.
                  </p>
                </section>
              </div>
            )}

            {route === '/cookies' && (
              <div className="space-y-6">
                <div className="border-b border-zinc-100 pb-5">
                  <p className="text-xs font-medium text-zinc-400">Last updated: December 28, 2026</p>
                  <h1
                    className="mt-1.5 text-2xl font-medium tracking-[-0.02em] text-zinc-950 sm:text-3xl"
                    style={{ fontFamily: '"Outfit", "Inter", sans-serif' }}
                  >
                    Cookie &amp; Storage Policy
                  </h1>
                  <p className="mt-2 text-sm leading-relaxed text-zinc-600">
                    PassFlow does not use advertising, analytics, or third-party tracking cookies.
                  </p>
                </div>

                <section className="space-y-2">
                  <h2 className="text-sm font-semibold text-zinc-950">
                    Essential Local Storage Only
                  </h2>
                  <p className="text-xs leading-relaxed text-zinc-600">
                    To keep you signed in and ensure your events, participants, and QR scans work
                    reliably offline as a Progressive Web App (PWA), PassFlow uses essential browser
                    storage (`localStorage` and Service Worker cache):
                  </p>
                  <ul className="mt-2 list-disc space-y-1.5 pl-5 text-xs text-zinc-600">
                    <li>
                      <strong className="text-zinc-900">Session Storage:</strong> Remembers which
                      organizer account is currently signed in.
                    </li>
                    <li>
                      <strong className="text-zinc-900">Workspace Data:</strong> Stores your
                      events, participant passes, and scan logs isolated to your account.
                    </li>
                    <li>
                      <strong className="text-zinc-900">Display Preference:</strong> Remembers your
                      Light or Dark mode selection on the landing page.
                    </li>
                  </ul>
                </section>
              </div>
            )}

            {route === '/security' && (
              <div className="space-y-6">
                <div className="border-b border-zinc-100 pb-5">
                  <p className="text-xs font-medium text-zinc-400">Trust &amp; Pass Integrity</p>
                  <h1
                    className="mt-1.5 text-2xl font-medium tracking-[-0.02em] text-zinc-950 sm:text-3xl"
                    style={{ fontFamily: '"Outfit", "Inter", sans-serif' }}
                  >
                    Security &amp; Ticket Verification
                  </h1>
                  <p className="mt-2 text-sm leading-relaxed text-zinc-600">
                    How PassFlow protects against fake tickets, reused passes, and unpaid boarding.
                  </p>
                </div>

                <section className="space-y-2">
                  <h2 className="text-sm font-semibold text-zinc-950">
                    1. Tamper-Evident Signed QR Passes
                  </h2>
                  <p className="text-xs leading-relaxed text-zinc-600">
                    Every event has its own unique secret key. Each participant&apos;s QR code is
                    signed with HMAC-SHA256. If someone edits a pass or presents a fabricated QR
                    code, the scanner immediately blocks it as a fake or invalid ticket.
                  </p>
                </section>

                <section className="space-y-2">
                  <h2 className="text-sm font-semibold text-zinc-950">
                    2. Instant Duplicate &amp; Payment Checks
                  </h2>
                  <p className="text-xs leading-relaxed text-zinc-600">
                    Every verified scan records a timestamp for Departure and Return legs. Scanning
                    an already-used pass triggers an audio alert and displays the traveller&apos;s
                    name and original scan time. Unpaid participants are automatically blocked.
                  </p>
                </section>

                <section className="space-y-2">
                  <h2 className="text-sm font-semibold text-zinc-950">3. Account Isolation</h2>
                  <p className="text-xs leading-relaxed text-zinc-600">
                    Each organizer account has its own isolated data workspace, ensuring your
                    events, participant lists, and scan logs remain separate from other accounts.
                  </p>
                </section>
              </div>
            )}

            {route === '/help' && (
              <div className="space-y-6">
                <div className="border-b border-zinc-100 pb-5">
                  <p className="text-xs font-medium text-zinc-400">Organizer &amp; Traveller Guide</p>
                  <h1
                    className="mt-1.5 text-2xl font-medium tracking-[-0.02em] text-zinc-950 sm:text-3xl"
                    style={{ fontFamily: '"Outfit", "Inter", sans-serif' }}
                  >
                    Help &amp; Frequently Asked Questions
                  </h1>
                  <p className="mt-2 text-sm leading-relaxed text-zinc-600">
                    Quick answers for setting up trips, sharing tickets, and scanning at the gate.
                  </p>
                </div>

                <div className="space-y-5">
                  <div>
                    <h2 className="text-sm font-semibold text-zinc-950">
                      How do I share a ticket with a traveller?
                    </h2>
                    <p className="mt-1 text-xs leading-relaxed text-zinc-600">
                      Open <strong>People</strong>, find the traveller, and click{' '}
                      <strong>Share Link</strong> (or open their <strong>QR Pass</strong> and click{' '}
                      <strong>Copy Ticket Link</strong>). Send that link via WhatsApp, SMS, or
                      email—the traveller can open it on any phone to see their welcome message,
                      amount paid, and QR code.
                    </p>
                  </div>

                  <div>
                    <h2 className="text-sm font-semibold text-zinc-950">
                      How does Return Journey scanning work?
                    </h2>
                    <p className="mt-1 text-xs leading-relaxed text-zinc-600">
                      When creating a trip, choose <strong>Round-Trip</strong>. On the way back,
                      open <strong>Scanner</strong> and switch the top toggle to{' '}
                      <strong>Return Leg</strong>. As travellers scan back in, the{' '}
                      <strong>Awaiting Return Scan</strong> list updates live so you know who is
                      still missing.
                    </p>
                  </div>

                  <div>
                    <h2 className="text-sm font-semibold text-zinc-950">
                      What happens if someone uses a screenshot of someone else&apos;s QR code?
                    </h2>
                    <p className="mt-1 text-xs leading-relaxed text-zinc-600">
                      Once the first person boards, their ticket is marked as checked in. If anyone
                      tries to scan that same QR code again, PassFlow plays a warning chime and
                      shows <strong>&ldquo;Already Checked In — [Name]&rdquo;</strong> with the
                      exact time it was first used.
                    </p>
                  </div>

                  <div>
                    <h2 className="text-sm font-semibold text-zinc-950">
                      Can I install PassFlow on my phone?
                    </h2>
                    <p className="mt-1 text-xs leading-relaxed text-zinc-600">
                      Yes! PassFlow is a Progressive Web App (PWA). On iPhone Safari tap{' '}
                      <strong>Share → Add to Home Screen</strong>; on Android Chrome tap the menu
                      and select <strong>Install app</strong>.
                    </p>
                  </div>
                </div>
              </div>
            )}
          </article>
        </main>
      </div>
    </div>
  );
}
