import { Trash2 } from 'lucide-react';
import type { EventItem, ScanLogEntry } from '../types';

interface LogsViewProps {
  event: EventItem | null;
  logs: ScanLogEntry[];
  onClearLogs: () => void;
}

export function LogsView({ event, logs, onClearLogs }: LogsViewProps) {
  if (!event) {
    return (
      <div className="rounded-xl border border-dashed border-zinc-300 bg-white p-8 text-center text-sm text-zinc-500">
        Select an event to view its scan audit log.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-zinc-950">Scan Audit Log</h2>
          <p className="text-xs text-zinc-500">
            Verified scans, duplicate alerts, and rejections for {event.name}.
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

      {logs.length === 0 ? (
        <div className="rounded-xl border border-dashed border-zinc-300 bg-white p-8 text-center text-sm text-zinc-500">
          No scan events recorded yet.
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-zinc-200/80 bg-white">
          <ul className="divide-y divide-zinc-100">
            {logs.map((log) => (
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
