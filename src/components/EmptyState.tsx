import type { ReactNode } from 'react';
import { ArrowRight } from 'lucide-react';

interface EmptyStateProps {
  icon: ReactNode;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  secondaryLabel?: string;
  onSecondary?: () => void;
  children?: ReactNode;
}

export function EmptyState({
  icon,
  title,
  description,
  actionLabel,
  onAction,
  secondaryLabel,
  onSecondary,
  children,
}: EmptyStateProps) {
  return (
    <div className="relative overflow-hidden rounded-2xl border border-zinc-200/80 bg-white px-6 py-12 text-center shadow-2xs sm:px-10 sm:py-16">
      {/* Subtle architectural dot-grid backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-45"
        style={{
          backgroundImage: 'radial-gradient(#E4E4E7 1px, transparent 1px)',
          backgroundSize: '20px 20px',
          maskImage: 'radial-gradient(ellipse 75% 70% at 50% 45%, black 20%, transparent 100%)',
          WebkitMaskImage:
            'radial-gradient(ellipse 75% 70% at 50% 45%, black 20%, transparent 100%)',
        }}
      />

      <div className="relative mx-auto max-w-md">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-zinc-200/90 bg-zinc-50 text-zinc-900 shadow-2xs">
          {icon}
        </div>

        <h3
          className="mt-5 text-lg font-medium tracking-[-0.015em] text-zinc-950 sm:text-xl"
          style={{ fontFamily: '"Outfit", "Inter", sans-serif' }}
        >
          {title}
        </h3>
        <p className="mt-2 text-xs leading-relaxed text-zinc-500 sm:text-[13px]">
          {description}
        </p>

        {children}

        {(actionLabel || secondaryLabel) && (
          <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
            {actionLabel && onAction && (
              <button
                type="button"
                onClick={onAction}
                className="inline-flex items-center gap-2 rounded-lg bg-zinc-950 px-4 py-2 text-xs font-medium text-white shadow-xs transition hover:bg-zinc-800"
              >
                <span>{actionLabel}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
            {secondaryLabel && onSecondary && (
              <button
                type="button"
                onClick={onSecondary}
                className="rounded-lg border border-zinc-200 bg-white px-4 py-2 text-xs font-medium text-zinc-700 transition hover:bg-zinc-50"
              >
                {secondaryLabel}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
