import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import type { EventItem, ScanLogEntry } from '../types';

interface LogsViewProps {
  event: EventItem | null;
  logs: ScanLogEntry[];
  onClearLogs: () => void;
}

type LogFilter = 'all' | 'verified' | 'duplicate' | 'blocked';

export function LogsView({ event, logs, onClearLogs }: LogsViewProps) {
  const [filter, setFilter] = useState<LogFilter>('all');

  if (!event) {
    return (
      <div className="rounded-xl border border-dashed border-zinc-300 bg-white p-8 text-center text-sm text-zinc-500">
        Select an event to view its scan audit log.
      </div>
    );
  }

  const counts = {
    all: logs.length,
    verified: logs.filter((l) => l.outcome === 'verified').length,
    duplicate: logs.filter((l) => l.outcome === 'duplicate').length,
    blocked: logs.filter((l) => l.outcome === 'unpaid' || l.outcome === 'invalid').length,
  };

  const filtered = logs.filter((l) => {
    if (filter === 'verified') return l.outcome === 'verified';
    if (filter === 'duplicate') return l.outcome === 'duplicate';
    if (filter === 'blocked') return l.outcome === 'unpaid' || l.outcome === 'invalid';
    return true;
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2
            className="text-lg font-medium tracking-[-0.015em] text-zinc-950"
            style={{ fontFamily: '"Outfit", "Inter", sans-serif' }}
          >
            Scan Audit Log
          </h2>
          <p className="text-xs text-zinc-500">
            Verified scans, duplicate alerts, and blocked passes for {event.name}.
          </p>
        </div>
        {logs.length > 0 && (
          <button
            type="button"
            onClick={onClearLogs}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-600 hover:bg-zinc-50"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear Logs
          </button>
        )}
      </div>

      {logs.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {(
            [
              ['all', 'All'],
              ['verified', 'Verified'],
              ['duplicate', 'Duplicate'],
              ['blocked', 'Blocked'],
            ] as [LogFilter, string][]
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
                filter === key
                  ? 'bg-zinc-950 text-white'
                  : 'border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50'
              }`}
            >
              <span>{label}</span>
              <span
                className={`tabular-nums text-[11px] ${
                  filter === key ? 'text-zinc-300' : 'text-zinc-400'
                }`}
              >
                {counts[key]}
              </span>
            </button>
          ))}
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-zinc-300 bg-white p-8 text-center text-sm text-zinc-500">
          {logs.length === 0 ? 'No scan events recorded yet.' : 'No scan events match this filter.'}
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-zinc-200/80 bg-white">
          <ul className="divide-y divide-zinc-100">
            {filtered.map((log) => (
              <li key={log.id} className="flex items-center justify-between gap-4 px-4 py-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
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
                    <span className="truncate text-[13px] font-medium text-zinc-950">
                      {log.participantName || 'Unknown Pass'}
                    </span>
                    <span className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono-code text-[11px] text-zinc-600">
                      {log.qrToken}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-zinc-500">
                    {log.mode === 'return' ? 'Return' : 'Departure'} · {log.message}
                  </p>
                </div>
                <span className="shrink-0 font-mono-code text-xs text-zinc-400">
                  {new Date(log.timestamp).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                  })}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
