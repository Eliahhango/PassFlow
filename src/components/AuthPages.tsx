import { useState } from 'react';
import { ArrowLeft, Eye, EyeOff, QrCode } from 'lucide-react';
import { loginDemoUser, loginUser, registerUser, type AuthSession } from '../utils/auth';

interface AuthPageProps {
  onSuccess: (session: AuthSession) => void;
  onNavigate: (path: string) => void;
}

export function LoginPage({ onSuccess, onNavigate }: AuthPageProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = loginUser({ email, password });
    if (!res.ok) {
      setError(res.error);
      return;
    }
    onSuccess(res.session);
  };

  return (
    <div className="flex min-h-screen flex-col justify-between bg-[#FAFAFA] px-4 py-8 text-zinc-950">
      <div className="mx-auto w-full max-w-sm">
        <button
          type="button"
          onClick={() => onNavigate('/')}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 transition hover:text-zinc-950"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to home
        </button>

        <div className="mt-8 rounded-2xl border border-zinc-200/90 bg-white p-6 shadow-xs">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-zinc-950 text-white">
              <QrCode className="h-4 w-4" />
            </div>
            <div>
              <h1 className="text-base font-semibold tracking-tight text-zinc-950">
                Sign in to PassFlow
              </h1>
              <p className="text-xs text-zinc-500">Manage your trips, passes, and gate scans</p>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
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
                className="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm outline-none focus:border-zinc-400"
              />
            </div>

            <div>
              <label htmlFor="login-password" className="block text-xs font-medium text-zinc-700">
                Password
              </label>
              <div className="relative mt-1">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full rounded-lg border border-zinc-200 bg-white py-2 pr-9 pl-3 text-sm outline-none focus:border-zinc-400"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 text-zinc-400 hover:text-zinc-700"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              className="w-full rounded-lg bg-zinc-950 py-2.5 text-xs font-medium text-white transition hover:bg-zinc-800"
            >
              Sign in
            </button>
          </form>

          <div className="my-4 flex items-center gap-2 text-[11px] text-zinc-400">
            <div className="h-px flex-1 bg-zinc-100" />
            <span>or</span>
            <div className="h-px flex-1 bg-zinc-100" />
          </div>

          <button
            type="button"
            onClick={() => onSuccess(loginDemoUser())}
            className="w-full rounded-lg border border-zinc-200 bg-zinc-50/70 py-2 text-xs font-medium text-zinc-800 transition hover:bg-zinc-100"
          >
            Continue with Demo Account
          </button>

          <p className="mt-5 text-center text-xs text-zinc-500">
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
      </div>

      <p className="mt-8 text-center text-[11px] text-zinc-400">
        PassFlow · Event &amp; Trip QR Check-In
      </p>
    </div>
  );
}

export function SignupPage({ onSuccess, onNavigate }: AuthPageProps) {
  const [name, setName] = useState('');
  const [organization, setOrganization] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password !== confirmPassword) {
      setError('Passwords do not match. Please check and try again.');
      return;
    }
    const res = registerUser({ name, email, organization, password });
    if (!res.ok) {
      setError(res.error);
      return;
    }
    onSuccess(res.session);
  };

  return (
    <div className="flex min-h-screen flex-col justify-between bg-[#FAFAFA] px-4 py-8 text-zinc-950">
      <div className="mx-auto w-full max-w-sm">
        <button
          type="button"
          onClick={() => onNavigate('/')}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 transition hover:text-zinc-950"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to home
        </button>

        <div className="mt-6 rounded-2xl border border-zinc-200/90 bg-white p-6 shadow-xs">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-zinc-950 text-white">
              <QrCode className="h-4 w-4" />
            </div>
            <div>
              <h1 className="text-base font-semibold tracking-tight text-zinc-950">
                Create your account
              </h1>
              <p className="text-xs text-zinc-500">Your events and travellers stay private to you</p>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-5 space-y-3">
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
                className="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm outline-none focus:border-zinc-400"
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
                className="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm outline-none focus:border-zinc-400"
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
                className="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm outline-none focus:border-zinc-400"
              />
            </div>

            <div>
              <label htmlFor="signup-password" className="block text-xs font-medium text-zinc-700">
                Password *
              </label>
              <input
                id="signup-password"
                type="password"
                required
                minLength={6}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 6 characters"
                className="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm outline-none focus:border-zinc-400"
              />
            </div>

            <div>
              <label htmlFor="signup-confirm" className="block text-xs font-medium text-zinc-700">
                Confirm password *
              </label>
              <input
                id="signup-confirm"
                type="password"
                required
                minLength={6}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter your password"
                className="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm outline-none focus:border-zinc-400"
              />
            </div>

            <button
              type="submit"
              className="mt-1 w-full rounded-lg bg-zinc-950 py-2.5 text-xs font-medium text-white transition hover:bg-zinc-800"
            >
              Create account
            </button>
          </form>

          <p className="mt-5 text-center text-xs text-zinc-500">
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
      </div>

      <p className="mt-8 text-center text-[11px] text-zinc-400">
        PassFlow · Event &amp; Trip QR Check-In
      </p>
    </div>
  );
}
