import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';

export interface SelectOption {
  value: string;
  label: string;
  hint?: string;
}

interface SelectDropdownProps {
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  ariaLabel?: string;
  placeholder?: string;
  className?: string;
  menuClassName?: string;
  variant?: 'default' | 'subtle';
}

export function SelectDropdown({
  value,
  options,
  onChange,
  ariaLabel,
  placeholder = 'Select...',
  className = '',
  menuClassName = 'w-full min-w-[160px]',
  variant = 'default',
}: SelectDropdownProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const selected = options.find((o) => o.value === value);

  useEffect(() => {
    if (!open) return;

    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <button
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className={`flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-sm transition outline-none focus:border-zinc-400 focus:ring-2 focus:ring-zinc-950/5 ${
          variant === 'subtle'
            ? 'border-zinc-200 bg-zinc-50/80 py-1.5 px-2.5 text-xs font-medium text-zinc-800 hover:border-zinc-300 hover:bg-zinc-100/70'
            : 'border-zinc-200 bg-white text-zinc-950 hover:border-zinc-300'
        }`}
      >
        <span className="truncate">{selected ? selected.label : placeholder}</span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 text-zinc-400 transition-transform duration-150 ${
            open ? 'rotate-180 text-zinc-700' : ''
          }`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          className={`animate-enter absolute left-0 z-50 mt-1.5 max-h-60 overflow-y-auto rounded-xl border border-zinc-200/90 bg-white p-1 shadow-lg ring-1 ring-zinc-950/5 ${menuClassName}`}
        >
          {options.map((opt) => {
            const isSelected = opt.value === value;
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={isSelected}
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition ${
                  isSelected
                    ? 'bg-zinc-100 font-semibold text-zinc-950'
                    : 'font-medium text-zinc-700 hover:bg-zinc-50 hover:text-zinc-950'
                }`}
              >
                <div className="min-w-0">
                  <p className="truncate">{opt.label}</p>
                  {opt.hint && (
                    <p className="truncate text-[11px] font-normal text-zinc-400">{opt.hint}</p>
                  )}
                </div>
                {isSelected && <Check className="h-3.5 w-3.5 shrink-0 text-zinc-950" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
