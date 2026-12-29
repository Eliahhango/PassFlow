import { useEffect, useRef, useState } from 'react';
import {
  CalendarRange,
  Check,
  Copy,
  Download,
  Pencil,
  Plus,
  QrCode,
  Search,
  Share2,
  Trash2,
  Upload,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type { EventItem, Participant, PaymentStatus } from '../types';
import { parseNamesWithAi } from '../utils/db';
import { EmptyState } from './EmptyState';

export interface ParticipantDraft {
  name: string;
  phone: string;
  seatOrGroup: string;
  paymentStatus: PaymentStatus;
  amountPaid: number;
}

interface ParticipantsViewProps {
  event: EventItem | null;
  participants: Participant[];
  onAddParticipant: (data: ParticipantDraft) => void;
  onBulkImport: (items: ParticipantDraft[]) => void;
  onUpdateParticipant: (id: string, data: ParticipantDraft) => void;
  onTogglePayment: (id: string) => void;
  onDeleteParticipant: (id: string) => void;
  onViewPass: (participant: Participant) => void;
  onBuildShareLink: (participant: Participant) => string;
  onGoToEvents: () => void;
}

type FilterKey = 'all' | 'paid' | 'unpaid' | 'boarded' | 'missing-return';

function csvEscape(val: string | number | null | undefined): string {
  const s = String(val ?? '');
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function normalizePersonName(raw: string): string {
  const collapsed = raw.trim().replace(/\s+/g, ' ');
  if (!collapsed) return '';
  return collapsed
    .split(' ')
    .map((word) =>
      word
        .split('-')
        .map((part) =>
          part
            .split("'")
            .map((seg) => (seg ? seg.charAt(0).toUpperCase() + seg.slice(1).toLowerCase() : ''))
            .join("'")
        )
        .join('-')
    )
    .join(' ');
}

export function ParticipantsView({
  event,
  participants,
  onAddParticipant,
  onBulkImport,
  onUpdateParticipant,
  onTogglePayment,
  onDeleteParticipant,
  onViewPass,
  onBuildShareLink,
  onGoToEvents,
}: ParticipantsViewProps) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<FilterKey>('all');
  const [showAdd, setShowAdd] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [csvText, setCsvText] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [sharedId, setSharedId] = useState<string | null>(null);

  // Add state
  const [entryMode, setEntryMode] = useState<'single' | 'multi'>('single');
  const [name, setName] = useState('');
  const [multiNameInput, setMultiNameInput] = useState('');
  const [queuedNames, setQueuedNames] = useState<string[]>([]);
  const [multiHint, setMultiHint] = useState<string | null>(null);
  const [aiAutoAdd, setAiAutoAdd] = useState(true);
  const [aiParsing, setAiParsing] = useState(false);
  const multiTimerRef = useRef<number | null>(null);
  const [phone, setPhone] = useState('');
  const [seatOrGroup, setSeatOrGroup] = useState('');
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>('paid');
  const [amountPaid, setAmountPaid] = useState(() => String(event?.ticketPrice ?? 0));

  // Edit state
  const [editing, setEditing] = useState<Participant | null>(null);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editSeat, setEditSeat] = useState('');
  const [editPayment, setEditPayment] = useState<PaymentStatus>('paid');
  const [editAmount, setEditAmount] = useState('0');

  if (!event) {
    return (
      <EmptyState
        icon={<CalendarRange className="h-5 w-5" />}
        title="Create an event first"
        description="Once you set up an event or trip, you can register participants here, record payments, and share unique QR ticket links."
        actionLabel="Go to Events"
        onAction={onGoToEvents}
      />
    );
  }

  const openEdit = (p: Participant) => {
    setEditing(p);
    setEditName(p.name);
    setEditPhone(p.phone);
    setEditSeat(p.seatOrGroup);
    setEditPayment(p.paymentStatus);
    setEditAmount(String(p.amountPaid ?? 0));
  };

  const handleEditSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing || !editName.trim()) return;
    onUpdateParticipant(editing.id, {
      name: editName.trim(),
      phone: editPhone.trim(),
      seatOrGroup: editSeat.trim(),
      paymentStatus: editPayment,
      amountPaid: editPayment === 'paid' ? Number(editAmount || 0) : 0,
    });
    setEditing(null);
  };

  const handleCopyToken = async (p: Participant) => {
    try {
      await navigator.clipboard.writeText(p.qrToken);
      setCopiedId(p.id);
      setTimeout(() => setCopiedId((prev) => (prev === p.id ? null : prev)), 1500);
    } catch {
      // Ignore clipboard errors
    }
  };

  const handleShareLink = async (p: Participant) => {
    const url = onBuildShareLink(p);
    const priceNote =
      p.paymentStatus === 'paid' && p.amountPaid > 0
        ? ` (${event.currency} ${p.amountPaid.toLocaleString()} PAID)`
        : '';
    const seatNote = p.seatOrGroup ? ` · ${p.seatOrGroup}` : '';
    try {
      if (navigator.share) {
        await navigator.share({
          title: `${p.name}'s Ticket — ${event.name}`,
          text: `Your digital boarding pass for ${event.name}${seatNote}${priceNote}. Open to view your QR ticket:`,
          url,
        });
      } else {
        await navigator.clipboard.writeText(url);
      }
      setSharedId(p.id);
      setTimeout(() => setSharedId((prev) => (prev === p.id ? null : prev)), 1800);
    } catch {
      try {
        await navigator.clipboard.writeText(url);
        setSharedId(p.id);
        setTimeout(() => setSharedId((prev) => (prev === p.id ? null : prev)), 1800);
      } catch {
        // Ignore
      }
    }
  };

  const clearMultiTimer = () => {
    if (multiTimerRef.current !== null) {
      window.clearTimeout(multiTimerRef.current);
      multiTimerRef.current = null;
    }
  };

  const mergeNormalizedNames = (names: string[]) => {
    if (names.length === 0) return;
    setQueuedNames((prev) => {
      const seen = new Set(prev.map((n) => n.toLowerCase()));
      const next = [...prev];
      for (const rawName of names) {
        const clean = normalizePersonName(rawName);
        if (!clean) continue;
        const key = clean.toLowerCase();
        if (!seen.has(key)) {
          seen.add(key);
          next.push(clean);
        }
      }
      return next;
    });
  };

  const processTextWithAi = async (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed) return;
    clearMultiTimer();
    setAiParsing(true);
    setMultiHint(null);
    try {
      const res = await parseNamesWithAi(trimmed);
      if (res.names.length > 0) {
        mergeNormalizedNames(res.names);
        setMultiNameInput('');
      } else {
        addMultiName(trimmed);
      }
    } catch {
      addMultiName(trimmed);
    } finally {
      setAiParsing(false);
    }
  };

  useEffect(() => {
    clearMultiTimer();
    if (!showAdd || entryMode !== 'multi' || !aiAutoAdd || aiParsing) return;
    const trimmed = multiNameInput.trim();
    if (!trimmed) return;
    const hasSeparator = /[\n,;]|(\s+and\s+)/i.test(trimmed);
    const wordCount = trimmed.split(/\s+/).filter(Boolean).length;
    if (!hasSeparator && wordCount < 2) return;

    multiTimerRef.current = window.setTimeout(() => {
      void processTextWithAi(trimmed);
    }, 1100);

    return clearMultiTimer;
  }, [multiNameInput, entryMode, showAdd, aiAutoAdd, aiParsing]);

  const addMultiName = (raw: string) => {
    clearMultiTimer();
    const normalized = normalizePersonName(raw);
    if (!normalized) return;
    const exists = queuedNames.some((n) => n.toLowerCase() === normalized.toLowerCase());
    if (exists) {
      setMultiHint(`"${normalized}" is already in the list.`);
      return;
    }
    setMultiHint(null);
    setQueuedNames((prev) => [...prev, normalized]);
    setMultiNameInput('');
  };

  const handleMultiKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (multiNameInput.trim()) {
        addMultiName(multiNameInput);
      }
    }
  };

  const handleMultiPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData('text');
    if (/[\r\n,;]|(\s+and\s+)/i.test(pasted)) {
      e.preventDefault();
      const combined = multiNameInput.trim() ? `${multiNameInput} ${pasted}` : pasted;
      void processTextWithAi(combined);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const resolvedAmount =
      paymentStatus === 'paid' ? Number(amountPaid || event.ticketPrice || 0) : 0;

    if (entryMode === 'multi') {
      const pending = normalizePersonName(multiNameInput);
      const finalNames = [...queuedNames];
      if (pending && !finalNames.some((n) => n.toLowerCase() === pending.toLowerCase())) {
        finalNames.push(pending);
      }
      if (finalNames.length === 0) {
        setMultiHint('Enter at least one name and press Enter.');
        return;
      }
      onBulkImport(
        finalNames.map((personName) => ({
          name: personName,
          phone: '',
          seatOrGroup: seatOrGroup.trim(),
          paymentStatus,
          amountPaid: resolvedAmount,
        }))
      );
      setMultiNameInput('');
      setQueuedNames([]);
      setMultiHint(null);
      setSeatOrGroup('');
      setPaymentStatus('paid');
      setAmountPaid(String(event.ticketPrice ?? 0));
      setShowAdd(false);
      return;
    }

    if (!name.trim()) return;
    onAddParticipant({
      name: name.trim(),
      phone: phone.trim(),
      seatOrGroup: seatOrGroup.trim(),
      paymentStatus,
      amountPaid: resolvedAmount,
    });
    setName('');
    setPhone('');
    setSeatOrGroup('');
    setPaymentStatus('paid');
    setAmountPaid(String(event.ticketPrice ?? 0));
    setShowAdd(false);
  };

  const handleImportSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const lines = csvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) return;

    const parsed: ParticipantDraft[] = [];
    for (let i = 0; i < lines.length; i++) {
      const cols = lines[i].split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
      const rowName = cols[0] ?? '';
      if (!rowName) continue;
      if (i === 0 && rowName.toLowerCase() === 'name') continue; // skip header row

      const rowPhone = cols[1] ?? '';
      const rowSeat = cols[2] ?? '';
      const rawPay = (cols[3] ?? 'paid').toLowerCase();
      const rowStatus: PaymentStatus = rawPay === 'unpaid' ? 'unpaid' : 'paid';
      const rowAmount =
        cols[4] !== undefined && cols[4] !== '' && !Number.isNaN(Number(cols[4]))
          ? Number(cols[4])
          : rowStatus === 'paid'
            ? event.ticketPrice
            : 0;

      parsed.push({
        name: rowName,
        phone: rowPhone,
        seatOrGroup: rowSeat,
        paymentStatus: rowStatus,
        amountPaid: rowStatus === 'paid' ? rowAmount : 0,
      });
    }

    if (parsed.length > 0) {
      onBulkImport(parsed);
      setCsvText('');
      setShowImport(false);
    }
  };

  const handleCsvFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCsvText(reader.result);
      }
    };
    reader.readAsText(file);
  };

  const handleExportCsv = () => {
    const headers = [
      'Name',
      'Phone',
      'Seat / Group',
      'Payment Status',
      `Amount Paid (${event.currency})`,
      'Ticket #',
      'Departure Time',
      'Return Time',
    ];
    const rows = participants.map((p) => [
      csvEscape(p.name),
      csvEscape(p.phone),
      csvEscape(p.seatOrGroup),
      csvEscape(p.paymentStatus.toUpperCase()),
      csvEscape(p.amountPaid),
      csvEscape(p.qrToken),
      csvEscape(p.departedAt ? new Date(p.departedAt).toLocaleString() : ''),
      csvEscape(p.returnedAt ? new Date(p.returnedAt).toLocaleString() : ''),
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const safeName = event.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    link.download = `${safeName}-participants.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const counts = {
    all: participants.length,
    paid: participants.filter((p) => p.paymentStatus === 'paid').length,
    unpaid: participants.filter((p) => p.paymentStatus === 'unpaid').length,
    boarded: participants.filter((p) => Boolean(p.departedAt)).length,
    'missing-return': participants.filter((p) => Boolean(p.departedAt) && !p.returnedAt).length,
  };

  const filtered = participants.filter((p) => {
    const q = search.toLowerCase();
    const matchesQuery =
      !q ||
      p.name.toLowerCase().includes(q) ||
      p.qrToken.toLowerCase().includes(q) ||
      p.seatOrGroup.toLowerCase().includes(q) ||
      p.phone.toLowerCase().includes(q);

    if (!matchesQuery) return false;
    if (filter === 'paid') return p.paymentStatus === 'paid';
    if (filter === 'unpaid') return p.paymentStatus === 'unpaid';
    if (filter === 'boarded') return Boolean(p.departedAt);
    if (filter === 'missing-return') return Boolean(p.departedAt) && !p.returnedAt;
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
            Participants
          </h2>
          <p className="text-xs text-zinc-500">
            {participants.length} registered for {event.name}
            {event.capacity && participants.length >= event.capacity ? (
              <span className="ml-2 rounded bg-amber-50 px-1.5 py-0.5 font-medium text-amber-700 ring-1 ring-inset ring-amber-200/80">
                Capacity reached ({event.capacity})
              </span>
            ) : null}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setShowImport((v) => !v);
              setShowAdd(false);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-700 transition hover:bg-zinc-50"
          >
            <Upload className="h-3.5 w-3.5" />
            Import CSV
          </button>
          {participants.length > 0 && (
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-700 transition hover:bg-zinc-50"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setAmountPaid(String(event.ticketPrice ?? 0));
              setShowAdd((v) => !v);
              setShowImport(false);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-950 px-3.5 py-2 text-xs font-medium text-white transition hover:bg-zinc-800"
          >
            <UserPlus className="h-3.5 w-3.5" />
            Register Traveler
          </button>
        </div>
      </div>

      {/* Bulk CSV Import */}
      {showImport && (
        <form
          onSubmit={handleImportSubmit}
          className="animate-enter rounded-xl border border-zinc-200 bg-white p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-zinc-950">Bulk Import from CSV</h3>
              <p className="text-xs text-zinc-500">
                Format per line: <code className="font-mono-code">Name, Phone, Seat, Paid/Unpaid</code>
              </p>
            </div>
            <label className="cursor-pointer rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100">
              Choose .csv file
              <input
                type="file"
                accept=".csv,text/csv"
                onChange={handleCsvFile}
                className="sr-only"
              />
            </label>
          </div>
          <textarea
            rows={4}
            required
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            placeholder={'Amina Hassan, +255 712 000 111, Seat A1, Paid\nJohn Mushi, +255 755 222 333, Seat A2, Unpaid'}
            className="mt-3 w-full rounded-lg border border-zinc-200 bg-zinc-50/50 px-3 py-2 font-mono-code text-xs outline-none focus:border-zinc-400 focus:bg-white"
          />
          <div className="mt-3 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowImport(false)}
              className="rounded-lg border border-zinc-200 px-3.5 py-2 text-xs font-medium text-zinc-600 hover:bg-zinc-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-950 px-4 py-2 text-xs font-medium text-white hover:bg-zinc-800"
            >
              <Upload className="h-3.5 w-3.5" />
              Import Travelers
            </button>
          </div>
        </form>
      )}

      {/* Registration Form (Single or Multiple Names) */}
      {showAdd && (
        <form onSubmit={handleSubmit} className="animate-enter rounded-xl border border-zinc-200 bg-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-zinc-950">New Registration</h3>
            <div className="inline-flex rounded-lg border border-zinc-200 bg-zinc-50 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => {
                  setEntryMode('single');
                  setMultiHint(null);
                }}
                className={`rounded-md px-2.5 py-1 font-medium transition ${
                  entryMode === 'single'
                    ? 'bg-zinc-950 text-white'
                    : 'text-zinc-600 hover:text-zinc-950'
                }`}
              >
                Single Person
              </button>
              <button
                type="button"
                onClick={() => {
                  setEntryMode('multi');
                  setMultiHint(null);
                }}
                className={`rounded-md px-2.5 py-1 font-medium transition ${
                  entryMode === 'multi'
                    ? 'bg-zinc-950 text-white'
                    : 'text-zinc-600 hover:text-zinc-950'
                }`}
              >
                Multiple Names
              </button>
            </div>
          </div>

          {entryMode === 'multi' ? (
            <div className="mt-3 space-y-3">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label htmlFor="multi-name-input" className="block text-xs font-medium text-zinc-700">
                    Enter Names (auto-adds as you type or press Enter) *
                  </label>
                  <div className="flex items-center gap-3">
                    <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-zinc-600">
                      <input
                        type="checkbox"
                        checked={aiAutoAdd}
                        onChange={(e) => setAiAutoAdd(e.target.checked)}
                        className="h-3.5 w-3.5 rounded border-zinc-300 accent-zinc-950"
                      />
                      <span>AI Auto-Add</span>
                    </label>
                    <span className="text-[11px] text-zinc-400">
                      {aiParsing
                        ? 'Normalizing...'
                        : `${queuedNames.length} ${queuedNames.length === 1 ? 'name' : 'names'} queued`}
                    </span>
                  </div>
                </div>
                <div className="mt-1 flex gap-2">
                  <input
                    id="multi-name-input"
                    type="text"
                    value={multiNameInput}
                    onChange={(e) => {
                      setMultiNameInput(e.target.value);
                      if (multiHint) setMultiHint(null);
                    }}
                    onKeyDown={handleMultiKeyDown}
                    onPaste={handleMultiPaste}
                    placeholder="Type or paste names (e.g., amina hassan, john o'connor)"
                    className="flex-1 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm outline-none focus:border-zinc-400"
                  />
                  <button
                    type="button"
                    onClick={() => void processTextWithAi(multiNameInput)}
                    disabled={!multiNameInput.trim() || aiParsing}
                    className="rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs font-medium text-zinc-700 transition hover:bg-zinc-100 disabled:opacity-50"
                  >
                    {aiParsing ? 'Adding...' : 'Add'}
                  </button>
                </div>
                {multiHint && <p className="mt-1 text-xs text-amber-600">{multiHint}</p>}
              </div>

              {queuedNames.length > 0 && (
                <div className="flex flex-wrap gap-1.5 rounded-lg border border-zinc-200/80 bg-zinc-50/70 p-2.5">
                  {queuedNames.map((personName) => (
                    <span
                      key={personName}
                      className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-2.5 py-1 text-xs font-medium text-zinc-800"
                    >
                      <span>{personName}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setQueuedNames((prev) => prev.filter((item) => item !== personName))
                        }
                        aria-label={`Remove ${personName}`}
                        className="rounded text-zinc-400 hover:text-zinc-900"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-700">
                    Group / Seat (Optional)
                  </label>
                  <input
                    type="text"
                    value={seatOrGroup}
                    onChange={(e) => setSeatOrGroup(e.target.value)}
                    placeholder="e.g., Bus 1"
                    className="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm outline-none focus:border-zinc-400"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700">Payment Status</label>
                  <div className="mt-1 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setPaymentStatus('paid');
                        setAmountPaid(String(event.ticketPrice ?? 0));
                      }}
                      className={`rounded-lg border px-3 py-2 text-xs font-medium transition ${
                        paymentStatus === 'paid'
                          ? 'border-zinc-950 bg-zinc-950 text-white'
                          : 'border-zinc-200 bg-white text-zinc-600'
                      }`}
                    >
                      Paid
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPaymentStatus('unpaid');
                        setAmountPaid('0');
                      }}
                      className={`rounded-lg border px-3 py-2 text-xs font-medium transition ${
                        paymentStatus === 'unpaid'
                          ? 'border-rose-600 bg-rose-600 text-white'
                          : 'border-zinc-200 bg-white text-zinc-600'
                      }`}
                    >
                      Unpaid
                    </button>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700">
                    Amount per Person ({event.currency})
                  </label>
                  <input
                    type="number"
                    min={0}
                    disabled={paymentStatus === 'unpaid'}
                    value={amountPaid}
                    onChange={(e) => setAmountPaid(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm outline-none focus:border-zinc-400 disabled:bg-zinc-50 disabled:text-zinc-400"
                  />
                </div>
              </div>
            </div>
          ) : (
            <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <div>
                <label className="block text-xs font-medium text-zinc-700">Full Name *</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., Amina Hassan"
                  className="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm outline-none focus:border-zinc-400"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700">Phone (Optional)</label>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+255 7..."
                  className="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm outline-none focus:border-zinc-400"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700">Seat / Group</label>
                <input
                  type="text"
                  value={seatOrGroup}
                  onChange={(e) => setSeatOrGroup(e.target.value)}
                  placeholder="e.g., Seat C4"
                  className="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm outline-none focus:border-zinc-400"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700">Payment Status</label>
                <div className="mt-1 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setPaymentStatus('paid');
                      setAmountPaid(String(event.ticketPrice ?? 0));
                    }}
                    className={`rounded-lg border px-3 py-2 text-xs font-medium transition ${
                      paymentStatus === 'paid'
                        ? 'border-zinc-950 bg-zinc-950 text-white'
                        : 'border-zinc-200 bg-white text-zinc-600'
                    }`}
                  >
                    Paid
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPaymentStatus('unpaid');
                      setAmountPaid('0');
                    }}
                    className={`rounded-lg border px-3 py-2 text-xs font-medium transition ${
                      paymentStatus === 'unpaid'
                        ? 'border-rose-600 bg-rose-600 text-white'
                        : 'border-zinc-200 bg-white text-zinc-600'
                    }`}
                  >
                    Unpaid
                  </button>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700">
                  Amount ({event.currency})
                </label>
                <input
                  type="number"
                  min={0}
                  disabled={paymentStatus === 'unpaid'}
                  value={amountPaid}
                  onChange={(e) => setAmountPaid(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm outline-none focus:border-zinc-400 disabled:bg-zinc-50 disabled:text-zinc-400"
                />
              </div>
            </div>
          )}
          <div className="mt-4 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="rounded-lg border border-zinc-200 px-3.5 py-2 text-xs font-medium text-zinc-600 hover:bg-zinc-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-950 px-4 py-2 text-xs font-medium text-white hover:bg-zinc-800"
            >
              <Plus className="h-3.5 w-3.5" />
              {entryMode === 'multi'
                ? (() => {
                    const count =
                      queuedNames.length +
                      (multiNameInput.trim() &&
                      !queuedNames.some(
                        (n) => n.toLowerCase() === normalizePersonName(multiNameInput).toLowerCase()
                      )
                        ? 1
                        : 0);
                    return `Issue ${count || ''} Signed ${count === 1 ? 'Pass' : 'Passes'}`.replace(
                      /\s+/g,
                      ' '
                    );
                  })()
                : 'Issue Signed Pass'}
            </button>
          </div>
        </form>
      )}

      {/* Search & Filters */}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, seat, or ticket #..."
            className="w-full rounded-lg border border-zinc-200 bg-white py-1.5 pr-3 pl-8 text-[13px] outline-none focus:border-zinc-400"
          />
        </div>

        <div className="flex flex-wrap gap-1">
          {(
            [
              ['all', 'All'],
              ['paid', 'Paid'],
              ['unpaid', 'Unpaid'],
              ['boarded', 'Boarded'],
              ...(event.type === 'round-trip' ? [['missing-return', 'Not Returned']] : []),
            ] as [FilterKey, string][]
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
      </div>

      {filtered.length === 0 ? (
        participants.length === 0 ? (
          <EmptyState
            icon={<Users className="h-5 w-5" />}
            title={`No travelers registered for ${event.name}`}
            description="Add your first participant or import a CSV spreadsheet to generate verified QR boarding passes."
            actionLabel="Register First Traveler"
            onAction={() => {
              setAmountPaid(String(event.ticketPrice ?? 0));
              setShowAdd(true);
            }}
            secondaryLabel="Import CSV"
            onSecondary={() => setShowImport(true)}
          />
        ) : (
          <EmptyState
            icon={<Search className="h-5 w-5" />}
            title="No matching participants"
            description="Try adjusting your search or status filter to see registered travelers."
            actionLabel="Clear filters"
            onAction={() => {
              setSearch('');
              setFilter('all');
            }}
          />
        )
      ) : (
        <>
          {/* Mobile Card List */}
          <div className="space-y-2 sm:hidden">
            {filtered.map((p) => {
              const isPaid = p.paymentStatus === 'paid';
              return (
                <div key={p.id} className="rounded-xl border border-zinc-200/80 bg-white p-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-zinc-950">{p.name}</p>
                      <p className="truncate text-xs text-zinc-500">
                        {[
                          p.seatOrGroup,
                          isPaid && p.amountPaid > 0
                            ? `${event.currency} ${p.amountPaid.toLocaleString()}`
                            : null,
                        ]
                          .filter(Boolean)
                          .join(' · ') || 'No details'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onTogglePayment(p.id)}
                      className={`inline-flex shrink-0 items-center gap-1.5 rounded-md px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${
                        isPaid
                          ? 'bg-emerald-50 text-emerald-700 ring-emerald-200/80'
                          : 'bg-rose-50 text-rose-700 ring-rose-200/80'
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${isPaid ? 'bg-emerald-500' : 'bg-rose-500'}`}
                      />
                      {isPaid ? 'Paid' : 'Unpaid'}
                    </button>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-100 pt-2.5">
                    <button
                      type="button"
                      onClick={() => void handleCopyToken(p)}
                      className="inline-flex items-center gap-1 rounded bg-zinc-100 px-1.5 py-0.5 font-mono-code text-[11px] text-zinc-600 hover:bg-zinc-200/70"
                    >
                      <span>{p.qrToken}</span>
                      {copiedId === p.id ? (
                        <Check className="h-3 w-3 text-emerald-600" />
                      ) : (
                        <Copy className="h-3 w-3 text-zinc-400" />
                      )}
                    </button>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => void handleShareLink(p)}
                        className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2 py-1 text-xs font-medium text-zinc-800 hover:bg-zinc-50"
                      >
                        {sharedId === p.id ? (
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                        ) : (
                          <Share2 className="h-3.5 w-3.5" />
                        )}
                        Share
                      </button>
                      <button
                        type="button"
                        onClick={() => onViewPass(p)}
                        className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2 py-1 text-xs font-medium text-zinc-800 hover:bg-zinc-50"
                      >
                        <QrCode className="h-3.5 w-3.5" />
                        Pass
                      </button>
                      <button
                        type="button"
                        onClick={() => openEdit(p)}
                        className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
                        aria-label={`Edit ${p.name}`}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteParticipant(p.id)}
                        className="rounded-lg p-1.5 text-zinc-400 hover:bg-rose-50 hover:text-rose-600"
                        aria-label={`Remove ${p.name}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop Table */}
          <div className="hidden overflow-hidden rounded-xl border border-zinc-200/80 bg-white sm:block">
            <table className="w-full text-left text-[13px]">
              <thead className="border-b border-zinc-200/80 bg-zinc-50/70 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                <tr>
                  <th className="px-4 py-2.5">Participant</th>
                  <th className="px-4 py-2.5">Ticket #</th>
                  <th className="px-4 py-2.5">Payment</th>
                  <th className="px-4 py-2.5">
                    {event.type === 'round-trip' ? 'Departure / Return' : 'Check-In'}
                  </th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {filtered.map((p) => {
                  const isPaid = p.paymentStatus === 'paid';
                  return (
                    <tr key={p.id} className="transition hover:bg-zinc-50/60">
                      <td className="px-4 py-2.5">
                        <p className="font-medium text-zinc-950">{p.name}</p>
                        <p className="text-xs text-zinc-500">
                          {[p.seatOrGroup, p.phone].filter(Boolean).join(' · ') || 'No details'}
                        </p>
                      </td>
                      <td className="px-4 py-2.5">
                        <button
                          type="button"
                          onClick={() => void handleCopyToken(p)}
                          title="Copy ticket number"
                          className="inline-flex items-center gap-1.5 rounded bg-zinc-100 px-2 py-0.5 font-mono-code text-xs text-zinc-700 transition hover:bg-zinc-200/70"
                        >
                          <span>{p.qrToken}</span>
                          {copiedId === p.id ? (
                            <Check className="h-3 w-3 text-emerald-600" />
                          ) : (
                            <Copy className="h-3 w-3 text-zinc-400" />
                          )}
                        </button>
                      </td>
                      <td className="px-4 py-2.5">
                        <button
                          type="button"
                          onClick={() => onTogglePayment(p.id)}
                          title="Click to toggle payment status"
                          className={`inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-xs font-medium ring-1 ring-inset transition ${
                            isPaid
                              ? 'bg-emerald-50 text-emerald-700 ring-emerald-200/80 hover:bg-emerald-100/70'
                              : 'bg-rose-50 text-rose-700 ring-rose-200/80 hover:bg-rose-100/70'
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              isPaid ? 'bg-emerald-500' : 'bg-rose-500'
                            }`}
                          />
                          {isPaid
                            ? p.amountPaid > 0
                              ? `Paid · ${event.currency} ${p.amountPaid.toLocaleString()}`
                              : 'Paid'
                            : 'Unpaid'}
                        </button>
                      </td>
                      <td className="px-4 py-2.5 text-xs">
                        <div className="flex flex-wrap gap-1.5">
                          <span
                            className={`rounded-md px-2 py-0.5 font-medium ring-1 ring-inset ${
                              p.departedAt
                                ? 'bg-zinc-100 text-zinc-900 ring-zinc-300/80'
                                : 'bg-zinc-50 text-zinc-500 ring-zinc-200/80'
                            }`}
                          >
                            {p.departedAt
                              ? `Dep ${new Date(p.departedAt).toLocaleTimeString([], {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}`
                              : 'Not boarded'}
                          </span>
                          {event.type === 'round-trip' && (
                            <span
                              className={`rounded-md px-2 py-0.5 font-medium ring-1 ring-inset ${
                                p.returnedAt
                                  ? 'bg-sky-50 text-sky-700 ring-sky-200/80'
                                  : 'bg-zinc-50 text-zinc-500 ring-zinc-200/80'
                              }`}
                            >
                              {p.returnedAt
                                ? `Ret ${new Date(p.returnedAt).toLocaleTimeString([], {
                                    hour: '2-digit',
                                    minute: '2-digit',
                                  })}`
                                : 'Not returned'}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => void handleShareLink(p)}
                            title="Copy shareable traveler ticket link"
                            className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-xs font-medium text-zinc-800 hover:bg-zinc-50"
                          >
                            {sharedId === p.id ? (
                              <>
                                <Check className="h-3.5 w-3.5 text-emerald-600" />
                                Copied
                              </>
                            ) : (
                              <>
                                <Share2 className="h-3.5 w-3.5 text-zinc-500" />
                                Share Link
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => onViewPass(p)}
                            className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-xs font-medium text-zinc-800 hover:bg-zinc-50"
                          >
                            <QrCode className="h-3.5 w-3.5 text-zinc-500" />
                            QR Pass
                          </button>
                          <button
                            type="button"
                            onClick={() => openEdit(p)}
                            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
                            aria-label={`Edit ${p.name}`}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteParticipant(p.id)}
                            className="rounded-lg p-1.5 text-zinc-400 hover:bg-rose-50 hover:text-rose-600"
                            aria-label={`Remove ${p.name}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* Edit Participant Modal */}
      {editing && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 p-4 backdrop-blur-xs"
          onClick={() => setEditing(null)}
        >
          <div
            className="animate-enter w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
              <h3 className="text-sm font-semibold text-zinc-950">Edit Participant</h3>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleEditSubmit} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-medium text-zinc-700">Full Name *</label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm outline-none focus:border-zinc-400"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-700">Phone</label>
                  <input
                    type="text"
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                    placeholder="+255 7..."
                    className="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm outline-none focus:border-zinc-400"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700">Seat / Group</label>
                  <input
                    type="text"
                    value={editSeat}
                    onChange={(e) => setEditSeat(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm outline-none focus:border-zinc-400"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-700">Payment</label>
                  <div className="mt-1 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setEditPayment('paid');
                        if (!editAmount || editAmount === '0') {
                          setEditAmount(String(event.ticketPrice ?? 0));
                        }
                      }}
                      className={`rounded-lg border px-2 py-2 text-xs font-medium ${
                        editPayment === 'paid'
                          ? 'border-zinc-950 bg-zinc-950 text-white'
                          : 'border-zinc-200 bg-white text-zinc-600'
                      }`}
                    >
                      Paid
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditPayment('unpaid');
                        setEditAmount('0');
                      }}
                      className={`rounded-lg border px-2 py-2 text-xs font-medium ${
                        editPayment === 'unpaid'
                          ? 'border-rose-600 bg-rose-600 text-white'
                          : 'border-zinc-200 bg-white text-zinc-600'
                      }`}
                    >
                      Unpaid
                    </button>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700">
                    Amount ({event.currency})
                  </label>
                  <input
                    type="number"
                    min={0}
                    disabled={editPayment === 'unpaid'}
                    value={editAmount}
                    onChange={(e) => setEditAmount(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm outline-none focus:border-zinc-400 disabled:bg-zinc-50 disabled:text-zinc-400"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="rounded-lg border border-zinc-200 px-3.5 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-zinc-950 px-4 py-2 text-xs font-medium text-white hover:bg-zinc-800"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
