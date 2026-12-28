import { Lock, QrCode } from 'lucide-react';

interface StatusPageProps {
  onNavigate: (path: string) => void;
  isAuthenticated?: boolean;
}

export function NotFoundPage({ onNavigate, isAuthenticated }: StatusPageProps) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#FAFAFA] px-4 text-zinc-950">
      <div className="w-full max-w-md rounded-2xl border border-zinc-200/90 bg-white p-8 text-center shadow-xs">
        <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-zinc-950 text-white">
          <QrCode className="h-5 w-5" />
        </div>
        <p className="mt-4 font-mono-code text-xs font-semibold uppercase tracking-widest text-zinc-400">
          404
        </p>
        <h1 className="mt-1 text-xl font-semibold tracking-tight text-zinc-950">Page not found</h1>
        <p className="mt-2 text-xs leading-relaxed text-zinc-500">
          The page you are looking for doesn&apos;t exist or may have been moved.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="rounded-lg border border-zinc-200 bg-white px-4 py-2 text-xs font-medium text-zinc-700 transition hover:bg-zinc-50"
          >
            Back to home
          </button>
          <button
            type="button"
            onClick={() => onNavigate(isAuthenticated ? '/app' : '/login')}
            className="rounded-lg bg-zinc-950 px-4 py-2 text-xs font-medium text-white transition hover:bg-zinc-800"
          >
            {isAuthenticated ? 'Open Console' : 'Sign in'}
          </button>
        </div>
      </div>
    </div>
  );
}

export function AuthRequiredPage({ onNavigate }: StatusPageProps) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#FAFAFA] px-4 text-zinc-950">
      <div className="w-full max-w-md rounded-2xl border border-zinc-200/90 bg-white p-8 text-center shadow-xs">
        <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-zinc-100 text-zinc-700">
          <Lock className="h-5 w-5" />
        </div>
        <h1 className="mt-4 text-lg font-semibold tracking-tight text-zinc-950">
          Sign in required
        </h1>
        <p className="mt-1.5 text-xs leading-relaxed text-zinc-500">
          Please sign in or create an account to view and manage your events, participants, and
          gate scans.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('/login')}
            className="rounded-lg bg-zinc-950 px-4 py-2 text-xs font-medium text-white transition hover:bg-zinc-800"
          >
            Sign in
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/signup')}
            className="rounded-lg border border-zinc-200 bg-white px-4 py-2 text-xs font-medium text-zinc-700 transition hover:bg-zinc-50"
          >
            Create account
          </button>
        </div>
      </div>
    </div>
  );
}
