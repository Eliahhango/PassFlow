import { useState } from 'react';
import { ArrowLeft, ArrowRight, Eye, EyeOff, QrCode } from 'lucide-react';
import { loginUser, registerUser, type AuthSession } from '../utils/auth';

interface AuthPageProps {
  onSuccess: (session: AuthSession) => void;
  onNavigate: (path: string) => void;
}

function AuthShell({
  onNavigate,
  children,
}: {
  onNavigate: (path: string) => void;
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-[#FAFAFA] text-zinc-950 lg:grid lg:grid-cols-2">
      {/* Left Editorial Art Panel (Desktop) */}
      <div className="relative hidden overflow-hidden bg-[#121212] lg:flex lg:flex-col lg:justify-between lg:p-10">
        <img
          src="/hero-dark.jpg"
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center opacity-85"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/55 via-black/25 to-black/85"
        />

        <div className="relative z-10 flex items-center justify-between">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="inline-flex items-center gap-2.5 text-white"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/20 bg-black/40 backdrop-blur-xs">
              <QrCode className="h-4 w-4" />
            </span>
            <span className="text-[15px] font-medium tracking-tight">PassFlow</span>
          </button>
        </div>

        <div className="relative z-10 max-w-md">
          <p
            className="text-3xl font-normal leading-snug tracking-[-0.025em] text-white/95"
            style={{ fontFamily: '"Outfit", "Inter", sans-serif' }}
          >
            Every traveller accounted for, from departure to return.
          </p>
          <p className="mt-3 text-sm leading-relaxed text-white/65">
            Issue tamper-evident QR passes, catch reused or unpaid tickets instantly, and track
            return headcounts from any device.
          </p>
        </div>
      </div>

      {/* Right Form Panel */}
      <div className="flex min-h-screen flex-col justify-between bg-[#FAFAFA] px-5 py-8 sm:px-10 lg:min-h-0 lg:bg-white lg:py-10">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 transition hover:text-zinc-950"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to home
          </button>

          <div className="flex items-center gap-2 lg:hidden">
            <span className="flex h-6 w-6 items-center justify-center rounded-md bg-zinc-950 text-white">
              <QrCode className="h-3.5 w-3.5" />
            </span>
            <span className="text-xs font-semibold text-zinc-950">PassFlow</span>
          </div>
        </div>

        <div className="mx-auto my-8 w-full max-w-[380px]">{children}</div>

        <p className="text-center text-[11px] text-zinc-400">
          PassFlow · QR Event &amp; Trip Check-In
        </p>
      </div>
    </div>
  );
}

export function LoginPage({ onSuccess, onNavigate }: AuthPageProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    const res = await loginUser({ email, password });
    setLoading(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    onSuccess(res.session);
  };

  return (
    <AuthShell onNavigate={onNavigate}>
      <div className="rounded-2xl border border-zinc-200/80 bg-white p-6 shadow-xs lg:border-0 lg:p-0 lg:shadow-none">
        <div>
          <h1
            className="text-2xl font-medium tracking-[-0.02em] text-zinc-950"
            style={{ fontFamily: '"Outfit", "Inter", sans-serif' }}
          >
            Sign in to PassFlow
          </h1>
          <p className="mt-1 text-xs text-zinc-500">
            Access your events, participant passes, and live gate scanner.
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
          >
            {error}
          </div>
        )}

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-6 space-y-4">
          <div>
            <label htmlFor="login-email" className="block text-xs font-medium text-zinc-700">
              Email address
            </label>
            <input
              id="login-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@organization.com"
              className="mt-1.5 w-full rounded-lg border border-zinc-200 bg-white px-3.5 py-2.5 text-sm text-zinc-950 outline-none transition focus:border-zinc-400 focus:ring-2 focus:ring-zinc-950/5"
            />
          </div>

          <div>
            <label htmlFor="login-password" className="block text-xs font-medium text-zinc-700">
              Password
            </label>
            <div className="relative mt-1.5">
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="w-full rounded-lg border border-zinc-200 bg-white py-2.5 pr-16 pl-3.5 text-sm text-zinc-950 outline-none transition focus:border-zinc-400 focus:ring-2 focus:ring-zinc-950/5"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute top-1/2 right-2.5 inline-flex -translate-y-1/2 items-center gap-1 rounded-md px-1.5 py-1 text-[11px] font-medium text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-900"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                <span>{showPassword ? 'Hide' : 'Show'}</span>
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-zinc-950 py-2.5 text-xs font-medium text-white transition hover:bg-zinc-800 disabled:opacity-60"
          >
            <span>{loading ? 'Signing in...' : 'Sign in'}</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </form>

        <p className="mt-6 text-center text-xs text-zinc-500">
          Don&apos;t have an account?{' '}
          <button
            type="button"
            onClick={() => onNavigate('/signup')}
            className="font-semibold text-zinc-950 hover:underline"
          >
            Sign up
          </button>
        </p>
      </div>
    </AuthShell>
  );
}

export function SignupPage({ onSuccess, onNavigate }: AuthPageProps) {
  const [name, setName] = useState('');
  const [organization, setOrganization] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password !== confirmPassword) {
      setError('Passwords do not match. Please check and try again.');
      return;
    }
    setLoading(true);
    const res = await registerUser({ name, email, organization, password });
    setLoading(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    if (!res.needsConfirmation) {
      onSuccess(res.session);
    }
  };

  return (
    <AuthShell onNavigate={onNavigate}>
      <div className="rounded-2xl border border-zinc-200/80 bg-white p-6 shadow-xs lg:border-0 lg:p-0 lg:shadow-none">
        <div>
          <h1
            className="text-2xl font-medium tracking-[-0.02em] text-zinc-950"
            style={{ fontFamily: '"Outfit", "Inter", sans-serif' }}
          >
            Create your account
          </h1>
          <p className="mt-1 text-xs text-zinc-500">
            Start organizing events with your own private workspace.
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
          >
            {error}
          </div>
        )}

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-5 space-y-3.5">
          <div>
            <label htmlFor="signup-name" className="block text-xs font-medium text-zinc-700">
              Full name *
            </label>
            <input
              id="signup-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Grace Wanjiku"
              className="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3.5 py-2 text-sm text-zinc-950 outline-none transition focus:border-zinc-400 focus:ring-2 focus:ring-zinc-950/5"
            />
          </div>

          <div>
            <label htmlFor="signup-org" className="block text-xs font-medium text-zinc-700">
              Organization or Group (optional)
            </label>
            <input
              id="signup-org"
              type="text"
              value={organization}
              onChange={(e) => setOrganization(e.target.value)}
              placeholder="e.g., Safari Club Tours"
              className="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3.5 py-2 text-sm text-zinc-950 outline-none transition focus:border-zinc-400 focus:ring-2 focus:ring-zinc-950/5"
            />
          </div>

          <div>
            <label htmlFor="signup-email" className="block text-xs font-medium text-zinc-700">
              Email address *
            </label>
            <input
              id="signup-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@organization.com"
              className="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3.5 py-2 text-sm text-zinc-950 outline-none transition focus:border-zinc-400 focus:ring-2 focus:ring-zinc-950/5"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <div className="flex items-center justify-between">
                <label htmlFor="signup-password" className="block text-xs font-medium text-zinc-700">
                  Password *
                </label>
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-500 hover:text-zinc-950"
                >
                  {showPassword ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                  <span>{showPassword ? 'Hide' : 'Show'}</span>
                </button>
              </div>
              <input
                id="signup-password"
                type={showPassword ? 'text' : 'password'}
                required
                minLength={6}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="6+ chars"
                className="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3.5 py-2 text-sm text-zinc-950 outline-none transition focus:border-zinc-400 focus:ring-2 focus:ring-zinc-950/5"
              />
            </div>

            <div>
              <label htmlFor="signup-confirm" className="block text-xs font-medium text-zinc-700">
                Confirm *
              </label>
              <input
                id="signup-confirm"
                type={showPassword ? 'text' : 'password'}
                required
                minLength={6}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter"
                className="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3.5 py-2 text-sm text-zinc-950 outline-none transition focus:border-zinc-400 focus:ring-2 focus:ring-zinc-950/5"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="mt-1 flex w-full items-center justify-center gap-2 rounded-lg bg-zinc-950 py-2.5 text-xs font-medium text-white transition hover:bg-zinc-800 disabled:opacity-60"
          >
            <span>{loading ? 'Creating account...' : 'Create account'}</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </form>

        <p className="mt-4 text-center text-[11px] leading-relaxed text-zinc-400">
          By creating an account, you agree to our{' '}
          <button
            type="button"
            onClick={() => onNavigate('/terms')}
            className="underline hover:text-zinc-700"
          >
            Terms of Service
          </button>{' '}
          and{' '}
          <button
            type="button"
            onClick={() => onNavigate('/privacy')}
            className="underline hover:text-zinc-700"
          >
            Privacy Policy
          </button>
          .
        </p>

        <p className="mt-4 text-center text-xs text-zinc-500">
          Already have an account?{' '}
          <button
            type="button"
            onClick={() => onNavigate('/login')}
            className="font-semibold text-zinc-950 hover:underline"
          >
            Sign in
          </button>
        </p>
      </div>
    </AuthShell>
  );
}
