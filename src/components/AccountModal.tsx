import { useState } from 'react';
import QRCode from 'qrcode';
import { CheckCircle2, KeyRound, ShieldCheck, X } from 'lucide-react';
import {
  changePassword,
  disableMfa,
  enableMfa,
  MIN_PASSWORD_LENGTH,
  setupMfa,
  type AuthSession,
} from '../utils/auth';

interface AccountModalProps {
  session: AuthSession;
  onClose: () => void;
}

export function AccountModal({ session, onClose }: AccountModalProps) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const [mfaEnabled, setMfaEnabled] = useState(Boolean(session.mfaEnabled));
  const [mfaSetup, setMfaSetup] = useState<{
    secret: string;
    otpauthUrl: string;
    qrDataUrl: string;
  } | null>(null);
  const [mfaPassword, setMfaPassword] = useState('');
  const [mfaCode, setMfaCode] = useState('');
  const [mfaLoading, setMfaLoading] = useState(false);
  const [mfaError, setMfaError] = useState<string | null>(null);
  const [mfaSuccess, setMfaSuccess] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaved(false);
    if (newPassword !== confirmPassword) {
      setError('New passwords do not match.');
      return;
    }
    if (newPassword.length < MIN_PASSWORD_LENGTH) {
      setError(`New password must be at least ${MIN_PASSWORD_LENGTH} characters.`);
      return;
    }
    setLoading(true);
    const res = await changePassword({ currentPassword, newPassword });
    setLoading(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setSaved(true);
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
  };

  const handleStartMfaSetup = async () => {
    setMfaError(null);
    setMfaSuccess(null);
    if (!mfaPassword) {
      setMfaError('Enter your current password to continue.');
      return;
    }
    setMfaLoading(true);
    const res = await setupMfa(mfaPassword);
    setMfaLoading(false);
    if (!res.ok) {
      setMfaError(res.error);
      return;
    }
    try {
      const qrDataUrl = await QRCode.toDataURL(res.otpauthUrl, {
        margin: 1,
        width: 180,
        color: { dark: '#09090b', light: '#ffffff' },
      });
      setMfaSetup({ secret: res.secret, otpauthUrl: res.otpauthUrl, qrDataUrl });
      setMfaPassword('');
      setMfaCode('');
    } catch {
      setMfaError('Could not generate the QR code. Please try again.');
    }
  };

  const handleEnableMfa = async () => {
    setMfaError(null);
    setMfaSuccess(null);
    if (!/^\d{6}$/.test(mfaCode.trim())) {
      setMfaError('Enter the 6-digit code from your authenticator app.');
      return;
    }
    setMfaLoading(true);
    const res = await enableMfa(mfaCode.trim());
    setMfaLoading(false);
    if (!res.ok) {
      setMfaError(res.error);
      return;
    }
    setMfaEnabled(true);
    setMfaSetup(null);
    setMfaCode('');
    setMfaSuccess('Two-factor authentication is now enabled for your account.');
  };

  const handleDisableMfa = async () => {
    setMfaError(null);
    setMfaSuccess(null);
    if (!mfaPassword || !/^\d{6}$/.test(mfaCode.trim())) {
      setMfaError('Enter your password and the current 6-digit code.');
      return;
    }
    setMfaLoading(true);
    const res = await disableMfa({ password: mfaPassword, code: mfaCode.trim() });
    setMfaLoading(false);
    if (!res.ok) {
      setMfaError(res.error);
      return;
    }
    setMfaEnabled(false);
    setMfaPassword('');
    setMfaCode('');
    setMfaSuccess('Two-factor authentication has been disabled.');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="animate-enter max-h-[90vh] w-full max-w-sm overflow-y-auto rounded-2xl border border-zinc-200 bg-white p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between border-b border-zinc-100 pb-3">
          <div>
            <h3 className="text-sm font-semibold text-zinc-950">{session.name}</h3>
            <p className="text-xs text-zinc-500">{session.email}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
            aria-label="Close account settings"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-3">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-800">
            <KeyRound className="h-3.5 w-3.5 text-zinc-500" />
            Change Password
          </div>

          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {error}
            </div>
          )}

          {saved && (
            <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              Password updated. Other sessions have been signed out.
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-zinc-700">Current password</label>
            <input
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm outline-none focus:border-zinc-400"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-700">New password</label>
            <input
              type="password"
              required
              minLength={MIN_PASSWORD_LENGTH}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm outline-none focus:border-zinc-400"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-700">Confirm new password</label>
            <input
              type="password"
              required
              minLength={MIN_PASSWORD_LENGTH}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm outline-none focus:border-zinc-400"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-zinc-200 px-3.5 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
            >
              Close
            </button>
            <button
              type="submit"
              disabled={loading}
              className="rounded-lg bg-zinc-950 px-4 py-2 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-60"
            >
              {loading ? 'Updating...' : 'Update Password'}
            </button>
          </div>
        </form>

        <div className="mt-5 space-y-3 border-t border-zinc-100 pt-4">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-800">
            <ShieldCheck className="h-3.5 w-3.5 text-zinc-500" />
            Two-Factor Authentication
          </div>

          {mfaError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {mfaError}
            </div>
          )}

          {mfaSuccess && (
            <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              {mfaSuccess}
            </div>
          )}

          {mfaEnabled ? (
            <>
              <p className="text-xs text-zinc-500">
                Two-factor authentication is enabled. Enter your password and a current code to
                turn it off.
              </p>
              <div>
                <label className="block text-xs font-medium text-zinc-700">Current password</label>
                <input
                  type="password"
                  autoComplete="current-password"
                  value={mfaPassword}
                  onChange={(e) => setMfaPassword(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm outline-none focus:border-zinc-400"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700">6-digit code</label>
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={mfaCode}
                  onChange={(e) => setMfaCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  className="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm tracking-[0.2em] outline-none focus:border-zinc-400"
                />
              </div>
              <button
                type="button"
                onClick={() => void handleDisableMfa()}
                disabled={mfaLoading}
                className="w-full rounded-lg border border-rose-200 px-4 py-2 text-xs font-medium text-rose-700 hover:bg-rose-50 disabled:opacity-60"
              >
                {mfaLoading ? 'Please wait...' : 'Disable Two-Factor Authentication'}
              </button>
            </>
          ) : mfaSetup ? (
            <>
              <p className="text-xs text-zinc-500">
                Scan this QR code with your authenticator app, or enter the setup key manually,
                then enter the 6-digit code it shows.
              </p>
              <div className="flex justify-center rounded-xl border border-zinc-200 bg-white p-3">
                <img src={mfaSetup.qrDataUrl} alt="Two-factor setup QR code" className="h-44 w-44" />
              </div>
              <p className="rounded-lg bg-zinc-50 px-3 py-2 font-mono text-[11px] break-all text-zinc-700">
                {mfaSetup.secret}
              </p>
              <div>
                <label className="block text-xs font-medium text-zinc-700">6-digit code</label>
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={mfaCode}
                  onChange={(e) => setMfaCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  className="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm tracking-[0.2em] outline-none focus:border-zinc-400"
                />
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setMfaSetup(null);
                    setMfaCode('');
                    setMfaError(null);
                  }}
                  className="flex-1 rounded-lg border border-zinc-200 px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => void handleEnableMfa()}
                  disabled={mfaLoading}
                  className="flex-1 rounded-lg bg-zinc-950 px-3 py-2 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-60"
                >
                  {mfaLoading ? 'Verifying...' : 'Verify & Enable'}
                </button>
              </div>
            </>
          ) : (
            <>
              <p className="text-xs text-zinc-500">
                Add a second step at sign-in with an authenticator app.
              </p>
              <div>
                <label className="block text-xs font-medium text-zinc-700">Current password</label>
                <input
                  type="password"
                  autoComplete="current-password"
                  value={mfaPassword}
                  onChange={(e) => setMfaPassword(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm outline-none focus:border-zinc-400"
                />
              </div>
              <button
                type="button"
                onClick={() => void handleStartMfaSetup()}
                disabled={mfaLoading}
                className="w-full rounded-lg bg-zinc-950 px-4 py-2 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-60"
              >
                {mfaLoading ? 'Please wait...' : 'Set Up Two-Factor Authentication'}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
