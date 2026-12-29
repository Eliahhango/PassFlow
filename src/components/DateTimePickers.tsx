import { useEffect, useMemo, useRef, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight, Clock } from 'lucide-react';

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

function parseIsoDate(value: string): { year: number; month: number; day: number } {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (match) {
    return {
      year: Number(match[1]),
      month: Number(match[2]) - 1,
      day: Number(match[3]),
    };
  }
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth(), day: now.getDate() };
}

function toIsoDate(year: number, month: number, day: number): string {
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function DatePicker({
  value,
  onChange,
  ariaLabel = 'Select date',
}: {
  value: string;
  onChange: (next: string) => void;
  ariaLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const selected = useMemo(() => parseIsoDate(value), [value]);
  const [viewYear, setViewYear] = useState(selected.year);
  const [viewMonth, setViewMonth] = useState(selected.month);

  useEffect(() => {
    if (!open) return;
    setViewYear(selected.year);
    setViewMonth(selected.month);
  }, [open, selected.year, selected.month]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const todayIso = useMemo(() => {
    const d = new Date();
    return toIsoDate(d.getFullYear(), d.getMonth(), d.getDate());
  }, []);

  const days = useMemo(() => {
    const firstWeekday = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells: { day: number | null; iso: string | null }[] = [];

    for (let i = 0; i < firstWeekday; i++) {
      cells.push({ day: null, iso: null });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({ day: d, iso: toIsoDate(viewYear, viewMonth, d) });
    }
    return cells;
  }, [viewYear, viewMonth]);

  const goPrevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const displayLabel = `${SHORT_MONTHS[selected.month]} ${selected.day}, ${selected.year}`;

  return (
    <div ref={rootRef} className="relative mt-1">
      <button
        type="button"
        aria-label={ariaLabel}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className={`flex w-full items-center justify-between gap-2 rounded-lg border bg-white px-3 py-2 text-left text-sm transition outline-none ${
          open
            ? 'border-zinc-950 ring-2 ring-zinc-950/10'
            : 'border-zinc-200 hover:border-zinc-300'
        }`}
      >
        <span className="truncate font-medium text-zinc-950">{displayLabel}</span>
        <Calendar className="h-4 w-4 shrink-0 text-zinc-400" />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Calendar"
          className="animate-enter absolute left-0 z-50 mt-1.5 w-64 rounded-xl border border-zinc-200 bg-white p-3 shadow-xl"
        >
          <div className="flex items-center justify-between pb-2">
            <button
              type="button"
              onClick={goPrevMonth}
              aria-label="Previous month"
              className="flex h-7 w-7 items-center justify-center rounded-lg border border-zinc-200 text-zinc-600 transition hover:bg-zinc-50 hover:text-zinc-950"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <span className="text-xs font-semibold text-zinc-950">
              {MONTH_NAMES[viewMonth]} {viewYear}
            </span>
            <button
              type="button"
              onClick={goNextMonth}
              aria-label="Next month"
              className="flex h-7 w-7 items-center justify-center rounded-lg border border-zinc-200 text-zinc-600 transition hover:bg-zinc-50 hover:text-zinc-950"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-medium text-zinc-400">
            {WEEKDAYS.map((wd) => (
              <div key={wd} className="py-1">
                {wd}
              </div>
            ))}
          </div>

          <div className="mt-0.5 grid grid-cols-7 gap-1">
            {days.map((cell, idx) => {
              if (!cell.day || !cell.iso) {
                return <div key={`empty-${idx}`} className="h-7" />;
              }
              const isSelected = cell.iso === value;
              const isToday = cell.iso === todayIso;
              return (
                <button
                  key={cell.iso}
                  type="button"
                  onClick={() => {
                    onChange(cell.iso!);
                    setOpen(false);
                  }}
                  className={`flex h-7 w-full items-center justify-center rounded-lg text-xs font-medium transition ${
                    isSelected
                      ? 'bg-zinc-950 text-white'
                      : isToday
                        ? 'border border-zinc-300 bg-zinc-50 text-zinc-950 hover:bg-zinc-100'
                        : 'text-zinc-700 hover:bg-zinc-100 hover:text-zinc-950'
                  }`}
                >
                  {cell.day}
                </button>
              );
            })}
          </div>

          <div className="mt-2.5 flex items-center justify-between border-t border-zinc-100 pt-2">
            <button
              type="button"
              onClick={() => {
                onChange(todayIso);
                setOpen(false);
              }}
              className="text-[11px] font-medium text-zinc-600 hover:text-zinc-950"
            >
              Today
            </button>
            <span className="font-mono-code text-[11px] text-zinc-400">{value}</span>
          </div>
        </div>
      )}
    </div>
  );
}

const HOURS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'));
const MINUTES = ['00', '05', '10', '15', '20', '25', '30', '35', '40', '45', '50', '55'];

export function TimePicker({
  value,
  onChange,
  ariaLabel = 'Select time',
}: {
  value: string;
  onChange: (next: string) => void;
  ariaLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const [hourStr, minStr] = useMemo(() => {
    const match = /^(\d{2}):(\d{2})$/.exec(value.trim());
    if (match) return [match[1], match[2]];
    return ['08', '00'];
  }, [value]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative mt-1">
      <button
        type="button"
        aria-label={ariaLabel}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className={`flex w-full items-center justify-between gap-2 rounded-lg border bg-white px-3 py-2 text-left text-sm transition outline-none ${
          open
            ? 'border-zinc-950 ring-2 ring-zinc-950/10'
            : 'border-zinc-200 hover:border-zinc-300'
        }`}
      >
        <span className="font-mono-code font-medium text-zinc-950">
          {hourStr}:{minStr}
        </span>
        <Clock className="h-4 w-4 shrink-0 text-zinc-400" />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Time picker"
          className="animate-enter absolute right-0 z-50 mt-1.5 w-48 rounded-xl border border-zinc-200 bg-white p-2.5 shadow-xl"
        >
          <div className="grid grid-cols-2 gap-2">
            <div>
              <p className="pb-1.5 text-center text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                Hour
              </p>
              <div className="max-h-44 space-y-0.5 overflow-y-auto pr-1">
                {HOURS.map((h) => {
                  const active = h === hourStr;
                  return (
                    <button
                      key={h}
                      type="button"
                      onClick={() => onChange(`${h}:${minStr}`)}
                      className={`w-full rounded-lg py-1 text-center font-mono-code text-xs font-medium transition ${
                        active
                          ? 'bg-zinc-950 text-white'
                          : 'text-zinc-700 hover:bg-zinc-100 hover:text-zinc-950'
                      }`}
                    >
                      {h}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <p className="pb-1.5 text-center text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                Min
              </p>
              <div className="max-h-44 space-y-0.5 overflow-y-auto pr-1">
                {MINUTES.map((m) => {
                  const active = m === minStr;
                  return (
                    <button
                      key={m}
                      type="button"
                      onClick={() => {
                        onChange(`${hourStr}:${m}`);
                        setOpen(false);
                      }}
                      className={`w-full rounded-lg py-1 text-center font-mono-code text-xs font-medium transition ${
                        active
                          ? 'bg-zinc-950 text-white'
                          : 'text-zinc-700 hover:bg-zinc-100 hover:text-zinc-950'
                      }`}
                    >
                      {m}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
