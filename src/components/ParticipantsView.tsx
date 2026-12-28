import { useState } from 'react';
import {
  CalendarRange,
  Check,
  Copy,
  Plus,
  QrCode,
  Search,
  Share2,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import type { EventItem, Participant, PaymentStatus } from '../types';
import { EmptyState } from './EmptyState';

interface ParticipantsViewProps {
  event: EventItem | null;
  participants: Participant[];
  onAddParticipant: (data: {
    name: string;
    phone: string;
    seatOrGroup: string;
    paymentStatus: PaymentStatus;
    amountPaid: number;
  }) => void;
  onTogglePayment: (id: string) => void;
  onDeleteParticipant: (id: string) => void;
  onViewPass: (participant: Participant) => void;
  onBuildShareLink: (participant: Participant) => string;
  onGoToEvents: () => void;
}

type FilterKey = 'all' | 'paid' | 'unpaid' | 'boarded' | 'missing-return';

export function ParticipantsView({
  event,
  participants,
  onAddParticipant,
  onTogglePayment,
  onDeleteParticipant,
  onViewPass,
  onBuildShareLink,
  onGoToEvents,
}: ParticipantsViewProps) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<FilterKey>('all');
  const [showAdd, setShowAdd] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [sharedId, setSharedId] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [seatOrGroup, setSeatOrGroup] = useState('');
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>('paid');
  const [amountPaid, setAmountPaid] = useState(() => String(event?.ticketPrice ?? 0));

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

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onAddParticipant({
      name: name.trim(),
      phone: phone.trim(),
      seatOrGroup: seatOrGroup.trim(),
      paymentStatus,
      amountPaid: paymentStatus === 'paid' ? Number(amountPaid || event.ticketPrice || 0) : 0,
    });
    setName('');
    setPhone('');
    setSeatOrGroup('');
    setPaymentStatus('paid');
    setAmountPaid(String(event.ticketPrice ?? 0));
    setShowAdd(false);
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
        <button
          type="button"
          onClick={() => {
            setAmountPaid(String(event.ticketPrice ?? 0));
            setShowAdd((v) => !v);
          }}
          className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-950 px-3.5 py-2 text-xs font-medium text-white transition hover:bg-zinc-800"
        >
          <UserPlus className="h-3.5 w-3.5" />
          Register Traveller
        </button>
      </div>

      {showAdd && (
        <form onSubmit={handleSubmit} className="animate-enter rounded-xl border border-zinc-200 bg-white p-4">
          <h3 className="text-sm font-semibold text-zinc-950">New Registration</h3>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div>
              <label className="block text-xs font-medium text-zinc-700">Full Name *</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Elena Rostova"
                className="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm outline-none focus:border-zinc-400"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700">Phone (Optional)</label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+254 7..."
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
              Issue Signed Pass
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
            title={`No travellers registered for ${event.name}`}
            description="Add your first participant to generate a verified QR boarding pass and shareable ticket link."
            actionLabel="Register First Traveller"
            onAction={() => {
              setAmountPaid(String(event.ticketPrice ?? 0));
              setShowAdd(true);
            }}
          />
        ) : (
          <EmptyState
            icon={<Search className="h-5 w-5" />}
            title="No matching participants"
            description="Try adjusting your search or status filter to see registered travellers."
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
                          isPaid && p.amountPaid > 0 ? `${event.currency} ${p.amountPaid.toLocaleString()}` : null,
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

                  <div className="mt-3 flex items-center justify-between gap-2 border-t border-zinc-100 pt-2.5">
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
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleShareLink(p)}
                        className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-xs font-medium text-zinc-800 hover:bg-zinc-50"
                      >
                        {sharedId === p.id ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-600" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Share2 className="h-3.5 w-3.5" />
                            Share
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => onViewPass(p)}
                        className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-xs font-medium text-zinc-800 hover:bg-zinc-50"
                      >
                        <QrCode className="h-3.5 w-3.5" />
                        Pass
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
                                ? 'bg-indigo-50 text-indigo-700 ring-indigo-200/80'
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
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleShareLink(p)}
                            title="Copy shareable traveller ticket link"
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
    </div>
  );
}
