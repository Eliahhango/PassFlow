import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2, Eye, EyeOff, Mail, QrCode } from 'lucide-react';
import {
  confirmPasswordReset,
  loginUser,
  loginWithGoogleIdToken,
  MIN_PASSWORD_LENGTH,
  registerUser,
  requestPasswordReset,
  type AuthSession,
} from '../utils/auth';

const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim() || '';

function GoogleIcon() {
  return (
    <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  );
}

function GoogleOAuthSection({
  onSuccess,
  onError,
}: {
  onSuccess: (session: AuthSession) => void;
  onError: (msg: string) => void;
}) {
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!GOOGLE_CLIENT_ID || typeof window === 'undefined') return;
    if (document.getElementById('google-gsi-client')) return;
    const script = document.createElement('script');
    script.id = 'google-gsi-client';
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    document.head.appendChild(script);
  }, []);

  if (!GOOGLE_CLIENT_ID) return null;

  const handleGoogleClick = () => {
    const googleAccounts = (
      window as unknown as {
        google?: {
          accounts?: {
            id?: {
              initialize: (cfg: {
                client_id: string;
                callback: (resp: { credential?: string }) => void;
              }) => void;
              prompt: () => void;
            };
          };
        };
      }
    ).google?.accounts?.id;

    if (!googleAccounts) {
      onError('Google sign-in is still loading. Please try again in a moment.');
      return;
    }

    setBusy(true);
    googleAccounts.initialize({
      client_id: GOOGLE_CLIENT_ID,
      callback: (resp) => {
        if (!resp.credential) {
          setBusy(false);
          onError('Google sign-in was canceled.');
          return;
        }
        void loginWithGoogleIdToken(resp.credential).then((res) => {
          setBusy(false);
          if (!res.ok) {
            onError(res.error);
            return;
          }
          onSuccess(res.session);
        });
      },
    });
    googleAccounts.prompt();
  };

  return (
    <div className="mt-5">
      <button
        type="button"
        disabled={busy}
        onClick={handleGoogleClick}
        className="flex w-full items-center justify-center gap-2.5 rounded-lg border border-zinc-200 bg-white py-2.5 text-xs font-medium text-zinc-800 transition hover:border-zinc-300 hover:bg-zinc-50 disabled:opacity-60"
      >
        <GoogleIcon />
        <span>{busy ? 'Connecting to Google...' : 'Continue with Google'}</span>
      </button>

      <div className="my-4 flex items-center gap-3">
        <div className="h-px flex-1 bg-zinc-200" />
        <span className="text-[11px] text-zinc-400">or continue with email</span>
        <div className="h-px flex-1 bg-zinc-200" />
      </div>
    </div>
  );
}

interface AuthPageProps {
  onSuccess: (session: AuthSession) => void;
  onNavigate: (path: string) => void;
  banner?: string | null;
}

function getPasswordStrength(password: string): {
  label: 'Weak' | 'Fair' | 'Strong';
  barClass: string;
  widthClass: string;
  textClass: string;
} {
  let variety = 0;
  if (/[a-z]/.test(password)) variety += 1;
  if (/[A-Z]/.test(password)) variety += 1;
  if (/\d/.test(password)) variety += 1;
  if (/[^A-Za-z0-9]/.test(password)) variety += 1;

  if (password.length < MIN_PASSWORD_LENGTH || variety <= 1) {
    return {
      label: 'Weak',
      barClass: 'bg-rose-500',
      widthClass: 'w-1/3',
      textClass: 'text-rose-600',
    };
  }
  if (password.length >= 12 && variety >= 3) {
    return {
      label: 'Strong',
      barClass: 'bg-emerald-500',
      widthClass: 'w-full',
      textClass: 'text-emerald-600',
    };
  }
  return {
    label: 'Fair',
    barClass: 'bg-amber-500',
    widthClass: 'w-2/3',
    textClass: 'text-amber-600',
  };
}

function PasswordStrengthBar({ password }: { password: string }) {
  if (!password) return null;
  const strength = getPasswordStrength(password);
  return (
    <div className="mt-1.5 space-y-1">
      <div className="h-1 w-full overflow-hidden rounded-full bg-zinc-100">
        <div className={`h-full transition-all duration-200 ${strength.widthClass} ${strength.barClass}`} />
      </div>
      <div className="flex items-center justify-between text-[11px]">
        <span className={`font-medium ${strength.textClass}`}>{strength.label}</span>
        <span className="text-zinc-400">Min. {MIN_PASSWORD_LENGTH} characters</span>
      </div>
    </div>
  );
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
      <div className="relative hidden overflow-hidden bg-[#121212] bg-gradient-to-br from-[#1D1D22] via-[#121212] to-[#0A0A0C] lg:flex lg:flex-col lg:justify-between lg:p-10">
        <img
          src="/hero-dark.jpg"
          alt=""
          aria-hidden="true"
          loading="eager"
          decoding="sync"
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
            Every traveler accounted for, from departure to return.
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

export function LoginPage({ onSuccess, onNavigate, banner }: AuthPageProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [totp, setTotp] = useState('');
  const [mfaRequired, setMfaRequired] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    const res = await loginUser({
      email,
      password,
      totp: mfaRequired ? totp.trim() : undefined,
    });
    setLoading(false);
    if (!res.ok) {
      setError(res.error);
      if (res.mfaRequired) setMfaRequired(true);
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

        {banner && (
          <div
            role="status"
            className="mt-4 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{banner}</span>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
          >
            {error}
          </div>
        )}

        <GoogleOAuthSection onSuccess={onSuccess} onError={setError} />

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
              onChange={(e) => {
                setEmail(e.target.value);
                setMfaRequired(false);
                setTotp('');
              }}
              placeholder="you@organization.com"
              className="mt-1.5 w-full rounded-lg border border-zinc-200 bg-white px-3.5 py-2.5 text-sm text-zinc-950 outline-none transition focus:border-zinc-400 focus:ring-2 focus:ring-zinc-950/5"
            />
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label htmlFor="login-password" className="block text-xs font-medium text-zinc-700">
                Password
              </label>
              <button
                type="button"
                onClick={() => onNavigate('/forgot-password')}
                className="text-[11px] font-medium text-zinc-500 transition hover:text-zinc-950 hover:underline"
              >
                Forgot password?
              </button>
            </div>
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

          {mfaRequired && (
            <div>
              <label htmlFor="login-totp" className="block text-xs font-medium text-zinc-700">
                Authentication code
              </label>
              <input
                id="login-totp"
                type="text"
                required
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                pattern="[0-9]{6}"
                value={totp}
                onChange={(e) => setTotp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="6-digit code"
                className="mt-1.5 w-full rounded-lg border border-zinc-200 bg-white px-3.5 py-2.5 text-sm tracking-[0.2em] text-zinc-950 outline-none transition focus:border-zinc-400 focus:ring-2 focus:ring-zinc-950/5"
              />
              <p className="mt-1 text-[11px] text-zinc-500">
                Open your authenticator app and enter the current 6-digit code.
              </p>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-zinc-950 py-2.5 text-xs font-medium text-white transition hover:bg-zinc-800 disabled:opacity-60"
          >
            <span>{loading ? 'Signing in...' : mfaRequired ? 'Verify & Sign in' : 'Sign in'}</span>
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
  const [confirmation, setConfirmation] = useState<string | null>(null);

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
    if (res.needsConfirmation) {
      setConfirmation(res.message);
      return;
    }
    onSuccess(res.session);
  };

  if (confirmation) {
    return (
      <AuthShell onNavigate={onNavigate}>
        <div className="rounded-2xl border border-zinc-200/80 bg-white p-6 shadow-xs lg:border-0 lg:p-0 lg:shadow-none">
          <div>
            <h1
              className="text-2xl font-medium tracking-[-0.02em] text-zinc-950"
              style={{ fontFamily: '"Outfit", "Inter", sans-serif' }}
            >
              Almost there
            </h1>
            <p className="mt-1 text-xs text-zinc-500">You can now sign in with your email and password.</p>
          </div>
          <div
            role="status"
            className="mt-6 flex items-start gap-2.5 rounded-xl border border-zinc-200 bg-zinc-50 p-4 text-xs leading-relaxed text-zinc-700"
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            <span>{confirmation}</span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('/login')}
            className="mt-4 flex w-full items-center justify-center gap-2 rounded-lg bg-zinc-950 py-2.5 text-xs font-medium text-white transition hover:bg-zinc-800"
          >
            <span>Go to sign in</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </AuthShell>
    );
  }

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

        <GoogleOAuthSection onSuccess={onSuccess} onError={setError} />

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
                minLength={MIN_PASSWORD_LENGTH}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={`${MIN_PASSWORD_LENGTH}+ chars`}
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
                minLength={MIN_PASSWORD_LENGTH}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter"
                className="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3.5 py-2 text-sm text-zinc-950 outline-none transition focus:border-zinc-400 focus:ring-2 focus:ring-zinc-950/5"
              />
            </div>
          </div>

          <PasswordStrengthBar password={password} />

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

export function ForgotPasswordPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentMessage, setSentMessage] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    const res = await requestPasswordReset(email);
    setLoading(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setSentMessage(res.message);
  };

  return (
    <AuthShell onNavigate={onNavigate}>
      <div className="rounded-2xl border border-zinc-200/80 bg-white p-6 shadow-xs lg:border-0 lg:p-0 lg:shadow-none">
        <div>
          <h1
            className="text-2xl font-medium tracking-[-0.02em] text-zinc-950"
            style={{ fontFamily: '"Outfit", "Inter", sans-serif' }}
          >
            Reset your password
          </h1>
          <p className="mt-1 text-xs text-zinc-500">
            Enter your account email and we&apos;ll send a link to set a new password.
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

        {sentMessage ? (
          <div className="mt-6 space-y-4">
            <div
              role="status"
              className="flex items-start gap-2.5 rounded-xl border border-zinc-200 bg-zinc-50 p-4 text-xs leading-relaxed text-zinc-700"
            >
              <Mail className="mt-0.5 h-4 w-4 shrink-0 text-zinc-700" />
              <span>{sentMessage}</span>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/login')}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-zinc-950 py-2.5 text-xs font-medium text-white transition hover:bg-zinc-800"
            >
              <span>Back to sign in</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} className="mt-6 space-y-4">
            <div>
              <label htmlFor="forgot-email" className="block text-xs font-medium text-zinc-700">
                Email address
              </label>
              <input
                id="forgot-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@organization.com"
                className="mt-1.5 w-full rounded-lg border border-zinc-200 bg-white px-3.5 py-2.5 text-sm text-zinc-950 outline-none transition focus:border-zinc-400 focus:ring-2 focus:ring-zinc-950/5"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-zinc-950 py-2.5 text-xs font-medium text-white transition hover:bg-zinc-800 disabled:opacity-60"
            >
              <span>{loading ? 'Sending...' : 'Send reset link'}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </form>
        )}

        <p className="mt-6 text-center text-xs text-zinc-500">
          Remember your password?{' '}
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

export function ResetPasswordPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const token = (() => {
    if (typeof window === 'undefined') return '';
    const params = new URLSearchParams(window.location.search);
    return params.get('token') || params.get('code') || '';
  })();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match. Please check and try again.');
      return;
    }
    setLoading(true);
    const res = await confirmPasswordReset({ token, newPassword });
    setLoading(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    onNavigate('/login?reset=success');
  };

  return (
    <AuthShell onNavigate={onNavigate}>
      <div className="rounded-2xl border border-zinc-200/80 bg-white p-6 shadow-xs lg:border-0 lg:p-0 lg:shadow-none">
        <div>
          <h1
            className="text-2xl font-medium tracking-[-0.02em] text-zinc-950"
            style={{ fontFamily: '"Outfit", "Inter", sans-serif' }}
          >
            Choose a new password
          </h1>
          <p className="mt-1 text-xs text-zinc-500">
            Enter a strong password of at least {MIN_PASSWORD_LENGTH} characters for your account.
          </p>
        </div>

        {!token ? (
          <div className="mt-6 space-y-4">
            <div
              role="alert"
              className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-700"
            >
              This password reset link is missing a recovery token or has expired.
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/forgot-password')}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-zinc-950 py-2.5 text-xs font-medium text-white transition hover:bg-zinc-800"
            >
              <span>Request a new reset link</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} className="mt-6 space-y-4">
            {error && (
              <div
                role="alert"
                className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
              >
                {error}
              </div>
            )}

            <div>
              <label htmlFor="reset-password" className="block text-xs font-medium text-zinc-700">
                New password
              </label>
              <div className="relative mt-1.5">
                <input
                  id="reset-password"
                  type={showNew ? 'text' : 'password'}
                  required
                  minLength={MIN_PASSWORD_LENGTH}
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder={`At least ${MIN_PASSWORD_LENGTH} characters`}
                  className="w-full rounded-lg border border-zinc-200 bg-white py-2.5 pr-16 pl-3.5 text-sm text-zinc-950 outline-none transition focus:border-zinc-400 focus:ring-2 focus:ring-zinc-950/5"
                />
                <button
                  type="button"
                  onClick={() => setShowNew((v) => !v)}
                  className="absolute top-1/2 right-2.5 inline-flex -translate-y-1/2 items-center gap-1 rounded-md px-1.5 py-1 text-[11px] font-medium text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-900"
                  aria-label={showNew ? 'Hide password' : 'Show password'}
                >
                  {showNew ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  <span>{showNew ? 'Hide' : 'Show'}</span>
                </button>
              </div>
              <PasswordStrengthBar password={newPassword} />
            </div>

            <div>
              <label htmlFor="reset-confirm" className="block text-xs font-medium text-zinc-700">
                Confirm new password
              </label>
              <div className="relative mt-1.5">
                <input
                  id="reset-confirm"
                  type={showConfirm ? 'text' : 'password'}
                  required
                  minLength={MIN_PASSWORD_LENGTH}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter your new password"
                  className="w-full rounded-lg border border-zinc-200 bg-white py-2.5 pr-16 pl-3.5 text-sm text-zinc-950 outline-none transition focus:border-zinc-400 focus:ring-2 focus:ring-zinc-950/5"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirm((v) => !v)}
                  className="absolute top-1/2 right-2.5 inline-flex -translate-y-1/2 items-center gap-1 rounded-md px-1.5 py-1 text-[11px] font-medium text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-900"
                  aria-label={showConfirm ? 'Hide password' : 'Show password'}
                >
                  {showConfirm ? (
                    <EyeOff className="h-3.5 w-3.5" />
                  ) : (
                    <Eye className="h-3.5 w-3.5" />
                  )}
                  <span>{showConfirm ? 'Hide' : 'Show'}</span>
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-zinc-950 py-2.5 text-xs font-medium text-white transition hover:bg-zinc-800 disabled:opacity-60"
            >
              <span>{loading ? 'Updating password...' : 'Update password'}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </form>
        )}
      </div>
    </AuthShell>
  );
}
