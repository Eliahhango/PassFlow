import {
  ArrowDownLeft,
  ArrowUpRight,
  Calendar,
  CalendarRange,
  CheckCircle2,
  MapPin,
  RotateCcw,
  ScanLine,
} from 'lucide-react';
import type { AppView, EventItem, Participant, ScanLogEntry, ScanMode } from '../types';
import { EmptyState } from './EmptyState';

interface DashboardViewProps {
  event: EventItem | null;
  participants: Participant[];
  scanLogs: ScanLogEntry[];
  onNavigate: (view: AppView, scanMode?: ScanMode) => void;
}

export function DashboardView({ event, participants, scanLogs, onNavigate }: DashboardViewProps) {
  if (!event) {
    return (
      <EmptyState
        icon={<CalendarRange className="h-5 w-5" />}
        title="Welcome to PassFlow"
        description="Create your first event or round-trip journey to start registering travellers, issuing verified QR passes, and tracking boarding."
        actionLabel="Create First Event"
        onAction={() => onNavigate('events')}
      >
        <div className="mt-7 grid gap-2.5 text-left sm:grid-cols-3">
          {[
            ['01', 'Create Event', 'Set route, date, price & welcome note'],
            ['02', 'Issue Passes', 'Register people & share QR links'],
            ['03', 'Scan Gate', 'Verify boarding & return leg'],
          ].map(([step, heading, sub]) => (
            <div
              key={step}
              className="rounded-xl border border-zinc-200/80 bg-zinc-50/80 p-3"
            >
              <p className="font-mono-code text-[10px] font-semibold text-zinc-400">{step}</p>
              <p className="mt-1 text-xs font-semibold text-zinc-900">{heading}</p>
              <p className="mt-0.5 text-[11px] leading-snug text-zinc-500">{sub}</p>
            </div>
          ))}
        </div>
      </EmptyState>
    );
  }

  const totalCount = participants.length;
  const paidCount = participants.filter((p) => p.paymentStatus === 'paid').length;
  const unpaidCount = totalCount - paidCount;
  const boardedCount = participants.filter((p) => Boolean(p.departedAt)).length;
  const returnedCount = participants.filter((p) => Boolean(p.returnedAt)).length;
  const missingReturnees = participants.filter((p) => Boolean(p.departedAt) && !p.returnedAt);
  const recentLogs = scanLogs.slice(0, 6);

  const paidPct = totalCount > 0 ? Math.round((paidCount / totalCount) * 100) : 0;
  const boardedPct = paidCount > 0 ? Math.round((boardedCount / paidCount) * 100) : 0;
  const returnedPct = boardedCount > 0 ? Math.round((returnedCount / boardedCount) * 100) : 0;

  return (
    <div className="space-y-5">
      {/* Header Summary Strip */}
      <div className="flex flex-col justify-between gap-4 rounded-xl border border-zinc-200/80 bg-white p-5 sm:flex-row sm:items-center">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500">
            <span className="inline-flex items-center gap-1.5 rounded-md bg-zinc-100 px-2 py-0.5 font-medium text-zinc-700">
              <span className="h-1.5 w-1.5 rounded-full bg-zinc-500" />
              {event.type === 'round-trip' ? 'Round-Trip' : 'Single-Entry'}
            </span>
            <span className="inline-flex items-center gap-1">
              <Calendar className="h-3.5 w-3.5 text-zinc-400" />
              {event.date} at {event.time}
            </span>
            <span className="inline-flex items-center gap-1 truncate">
              <MapPin className="h-3.5 w-3.5 text-zinc-400" />
              {event.origin}
              {event.type === 'round-trip' && event.destination ? ` → ${event.destination}` : ''}
            </span>
          </div>
          <h2
            className="mt-2.5 truncate text-xl font-medium tracking-[-0.02em] text-zinc-950 sm:text-2xl"
            style={{ fontFamily: '"Outfit", "Inter", sans-serif' }}
          >
            {event.name}
          </h2>
          {event.notes && <p className="mt-0.5 text-xs text-zinc-500">{event.notes}</p>}
        </div>

        <div className="flex shrink-0 flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onNavigate('scanner', 'departure')}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-zinc-950 px-3.5 py-2 text-xs font-medium text-white transition hover:bg-zinc-800 sm:flex-none"
          >
            <ScanLine className="h-3.5 w-3.5" />
            {event.type === 'round-trip' ? 'Scan Departure' : 'Open Scanner'}
          </button>
          {event.type === 'round-trip' && (
            <button
              type="button"
              onClick={() => onNavigate('scanner', 'return')}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3.5 py-2 text-xs font-medium text-zinc-800 transition hover:bg-zinc-50 sm:flex-none"
            >
              <RotateCcw className="h-3.5 w-3.5 text-sky-600" />
              Scan Return
            </button>
          )}
        </div>
      </div>

      {/* Unified Segmented KPI Bar */}
      <div className="grid grid-cols-2 divide-x divide-y divide-zinc-100 overflow-hidden rounded-xl border border-zinc-200/80 bg-white lg:grid-cols-4 lg:divide-y-0">
        <div className="p-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">Registered</p>
          <p className="mt-1.5 text-2xl font-semibold tracking-tight text-zinc-950 tabular-nums">
            {totalCount}
            {event.capacity ? (
              <span className="ml-1 text-sm font-normal text-zinc-400">/ {event.capacity}</span>
            ) : null}
          </p>
          <p className="mt-1 text-xs text-zinc-500">Unique passes issued</p>
        </div>

        <div className="p-4">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">Paid</p>
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
          </div>
          <p className="mt-1.5 text-2xl font-semibold tracking-tight text-zinc-950 tabular-nums">
            {paidCount}
            <span className="ml-1 text-sm font-normal text-zinc-400">/ {totalCount}</span>
          </p>
          <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-zinc-100">
            <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${paidPct}%` }} />
          </div>
          <p className="mt-1.5 text-xs text-zinc-500">
            {unpaidCount > 0 ? `${unpaidCount} unpaid pending` : 'All travellers paid'}
          </p>
        </div>

        <div className="p-4">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
              {event.type === 'round-trip' ? 'Boarded' : 'Checked In'}
            </p>
            <span className="h-1.5 w-1.5 rounded-full bg-indigo-500" />
          </div>
          <p className="mt-1.5 text-2xl font-semibold tracking-tight text-zinc-950 tabular-nums">
            {boardedCount}
            <span className="ml-1 text-sm font-normal text-zinc-400">/ {paidCount}</span>
          </p>
          <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-zinc-100">
            <div className="h-full rounded-full bg-indigo-600 transition-all" style={{ width: `${boardedPct}%` }} />
          </div>
          <p className="mt-1.5 text-xs text-zinc-500">Departure scans verified</p>
        </div>

        {event.type === 'round-trip' ? (
          <div className="p-4">
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">Returned</p>
              <span className="h-1.5 w-1.5 rounded-full bg-sky-500" />
            </div>
            <p className="mt-1.5 text-2xl font-semibold tracking-tight text-zinc-950 tabular-nums">
              {returnedCount}
              <span className="ml-1 text-sm font-normal text-zinc-400">/ {boardedCount}</span>
            </p>
            <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-zinc-100">
              <div className="h-full rounded-full bg-sky-500 transition-all" style={{ width: `${returnedPct}%` }} />
            </div>
            <p className="mt-1.5 text-xs text-zinc-500">
              {missingReturnees.length > 0
                ? `${missingReturnees.length} not yet returned`
                : boardedCount > 0
                  ? 'All boarded returned'
                  : 'Awaiting return leg'}
            </p>
          </div>
        ) : (
          <div className="p-4">
            <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">Remaining</p>
            <p className="mt-1.5 text-2xl font-semibold tracking-tight text-zinc-950 tabular-nums">
              {Math.max(0, totalCount - boardedCount)}
            </p>
            <p className="mt-1 text-xs text-zinc-500">Awaiting arrival scan</p>
          </div>
        )}
      </div>

      {/* Lower Two-Column Grid */}
      <div className="grid gap-4 lg:grid-cols-2">
        {event.type === 'round-trip' && (
          <div className="rounded-xl border border-zinc-200/80 bg-white">
            <div className="flex items-center justify-between border-b border-zinc-100 px-4 py-3">
              <div>
                <h3 className="text-sm font-semibold text-zinc-950">Not Yet Returned</h3>
                <p className="text-xs text-zinc-500">Boarded on departure, pending return scan</p>
              </div>
              <span className="rounded-md bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-700 ring-1 ring-inset ring-amber-200/80 tabular-nums">
                {missingReturnees.length}
              </span>
            </div>

            {missingReturnees.length === 0 ? (
              <div className="flex flex-col items-center px-4 py-8 text-center">
                <CheckCircle2 className="h-5 w-5 text-emerald-500" />
                <p className="mt-2 text-xs text-zinc-500">
                  {boardedCount === 0
                    ? 'No departure scans recorded yet.'
                    : 'All boarded travellers have scanned back in.'}
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-zinc-100">
                {missingReturnees.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate text-[13px] font-medium text-zinc-950">{p.name}</p>
                      <p className="truncate text-xs text-zinc-500">
                        {[
                          p.seatOrGroup,
                          p.departedAt
                            ? `Boarded ${new Date(p.departedAt).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}`
                            : null,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    </div>
                    <span className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700 ring-1 ring-inset ring-amber-200/80">
                      <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                      Pending
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        <div className={`rounded-xl border border-zinc-200/80 bg-white ${event.type !== 'round-trip' ? 'lg:col-span-2' : ''}`}>
          <div className="flex items-center justify-between border-b border-zinc-100 px-4 py-3">
            <div>
              <h3 className="text-sm font-semibold text-zinc-950">Recent Scan Activity</h3>
              <p className="text-xs text-zinc-500">Latest verification events</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('logs')}
              className="text-xs font-medium text-zinc-600 transition hover:text-zinc-950"
            >
              View all →
            </button>
          </div>

          {recentLogs.length === 0 ? (
            <div className="px-4 py-8 text-center text-xs text-zinc-500">
              No scans recorded for this event yet.
            </div>
          ) : (
            <ul className="divide-y divide-zinc-100">
              {recentLogs.map((log) => (
                <li key={log.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md ${
                        log.mode === 'return'
                          ? 'bg-sky-50 text-sky-600'
                          : 'bg-zinc-100 text-zinc-600'
                      }`}
                      title={log.mode === 'return' ? 'Return scan' : 'Departure scan'}
                    >
                      {log.mode === 'return' ? (
                        <ArrowDownLeft className="h-3.5 w-3.5" />
                      ) : (
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-[13px] font-medium text-zinc-950">
                        {log.participantName || log.qrToken}
                      </p>
                      <p className="truncate text-xs text-zinc-500">{log.message}</p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2.5">
                    <span
                      className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium capitalize ring-1 ring-inset ${
                        log.outcome === 'verified'
                          ? 'bg-emerald-50 text-emerald-700 ring-emerald-200/80'
                          : log.outcome === 'duplicate'
                            ? 'bg-amber-50 text-amber-700 ring-amber-200/80'
                            : 'bg-rose-50 text-rose-700 ring-rose-200/80'
                      }`}
                    >
                      {log.outcome}
                    </span>
                    <span className="font-mono-code text-[11px] text-zinc-400">
                      {new Date(log.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
