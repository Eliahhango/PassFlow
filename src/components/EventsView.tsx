import { useState } from 'react';
import {
  Calendar,
  Check,
  MapPin,
  Pencil,
  Plus,
  Tag,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import type { EventItem, EventType, Participant } from '../types';
import { DatePicker, TimePicker } from './DateTimePickers';
import { SelectDropdown } from './SelectDropdown';

type EventFormData = Omit<EventItem, 'id' | 'createdAt' | 'signingSecret'>;

interface EventsViewProps {
  events: EventItem[];
  participants: Participant[];
  activeEventId: string | null;
  onSelectEvent: (id: string) => void;
  onCreateEvent: (data: EventFormData) => void;
  onUpdateEvent: (id: string, data: EventFormData) => void;
  onDeleteEvent: (id: string) => void;
}

const CURRENCY_OPTIONS = [
  { value: 'TSH', label: 'TSH', hint: 'Tanzanian Shilling' },
  { value: 'KES', label: 'KES', hint: 'Kenyan Shilling' },
  { value: 'USD', label: 'USD', hint: 'US Dollar' },
  { value: 'EUR', label: 'EUR', hint: 'Euro' },
  { value: 'GBP', label: 'GBP', hint: 'British Pound' },
];

export function EventsView({
  events,
  participants,
  activeEventId,
  onSelectEvent,
  onCreateEvent,
  onUpdateEvent,
  onDeleteEvent,
}: EventsViewProps) {
  const [showCreateForm, setShowCreateForm] = useState(events.length === 0);
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [isEditing, setIsEditing] = useState(false);

  // Create form state
  const [name, setName] = useState('');
  const [type, setType] = useState<EventType>('round-trip');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [time, setTime] = useState('08:00');
  const [origin, setOrigin] = useState('');
  const [destination, setDestination] = useState('');
  const [capacity, setCapacity] = useState('40');
  const [ticketPrice, setTicketPrice] = useState('3000');
  const [currency, setCurrency] = useState('TSH');
  const [welcomeMessage, setWelcomeMessage] = useState(
    'Welcome aboard! Please arrive 20 minutes early with your digital QR pass ready for boarding.'
  );
  const [notes, setNotes] = useState('');

  // Edit form state
  const [editName, setEditName] = useState('');
  const [editType, setEditType] = useState<EventType>('round-trip');
  const [editDate, setEditDate] = useState('');
  const [editTime, setEditTime] = useState('');
  const [editOrigin, setEditOrigin] = useState('');
  const [editDestination, setEditDestination] = useState('');
  const [editCapacity, setEditCapacity] = useState('');
  const [editTicketPrice, setEditTicketPrice] = useState('0');
  const [editCurrency, setEditCurrency] = useState('KES');
  const [editWelcomeMessage, setEditWelcomeMessage] = useState('');
  const [editNotes, setEditNotes] = useState('');

  const selectedEvent = events.find((e) => e.id === selectedEventId) ?? null;

  const openDetails = (evt: EventItem, startInEdit = false) => {
    setSelectedEventId(evt.id);
    setEditName(evt.name);
    setEditType(evt.type);
    setEditDate(evt.date);
    setEditTime(evt.time);
    setEditOrigin(evt.origin);
    setEditDestination(evt.destination);
    setEditCapacity(evt.capacity ? String(evt.capacity) : '');
    setEditTicketPrice(String(evt.ticketPrice ?? 0));
    setEditCurrency(evt.currency || 'TSH');
    setEditWelcomeMessage(evt.welcomeMessage || '');
    setEditNotes(evt.notes || '');
    setIsEditing(startInEdit);
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !origin.trim()) return;
    onCreateEvent({
      name: name.trim(),
      type,
      date,
      time,
      origin: origin.trim(),
      destination: type === 'round-trip' ? destination.trim() : '',
      capacity: capacity ? Number(capacity) : undefined,
      ticketPrice: ticketPrice ? Number(ticketPrice) : 0,
      currency: currency.trim() || 'USD',
      welcomeMessage: welcomeMessage.trim(),
      notes: notes.trim() || undefined,
    });
    setName('');
    setOrigin('');
    setDestination('');
    setNotes('');
    setShowCreateForm(false);
  };

  const handleEditSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEvent || !editName.trim() || !editOrigin.trim()) return;
    onUpdateEvent(selectedEvent.id, {
      name: editName.trim(),
      type: editType,
      date: editDate,
      time: editTime,
      origin: editOrigin.trim(),
      destination: editType === 'round-trip' ? editDestination.trim() : '',
      capacity: editCapacity ? Number(editCapacity) : undefined,
      ticketPrice: editTicketPrice ? Number(editTicketPrice) : 0,
      currency: editCurrency.trim() || 'USD',
      welcomeMessage: editWelcomeMessage.trim(),
      notes: editNotes.trim() || undefined,
    });
    setIsEditing(false);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2
            className="text-lg font-medium tracking-[-0.015em] text-zinc-950"
            style={{ fontFamily: '"Outfit", "Inter", sans-serif' }}
          >
            Events &amp; Trips
          </h2>
          <p className="text-xs text-zinc-500">
            Click any event to view full details or edit its information.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreateForm((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-950 px-3.5 py-2 text-xs font-medium text-white transition hover:bg-zinc-800"
        >
          <Plus className="h-3.5 w-3.5" />
          {showCreateForm ? 'Close' : 'New Event'}
        </button>
      </div>

      {showCreateForm && (
        <form onSubmit={handleCreateSubmit} className="animate-enter rounded-xl border border-zinc-200 bg-white p-5">
          <h3 className="text-sm font-semibold text-zinc-950">Create Event or Trip</h3>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-zinc-700">Event / Trip Name *</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Mombasa Coastal Coach Trip"
                className="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-950 outline-none focus:border-zinc-400"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700">Trip Format</label>
              <div className="mt-1 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setType('round-trip')}
                  className={`rounded-lg border px-3 py-2 text-xs font-medium transition ${
                    type === 'round-trip'
                      ? 'border-zinc-950 bg-zinc-950 text-white'
                      : 'border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50'
                  }`}
                >
                  Round-Trip
                </button>
                <button
                  type="button"
                  onClick={() => setType('single-entry')}
                  className={`rounded-lg border px-3 py-2 text-xs font-medium transition ${
                    type === 'single-entry'
                      ? 'border-zinc-950 bg-zinc-950 text-white'
                      : 'border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50'
                  }`}
                >
                  Single-Entry
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-medium text-zinc-700">Date</label>
                <DatePicker value={date} onChange={setDate} ariaLabel="Event date" />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700">Time</label>
                <TimePicker value={time} onChange={setTime} ariaLabel="Event time" />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700">
                {type === 'round-trip' ? 'Departure Point *' : 'Venue *'}
              </label>
              <input
                type="text"
                required
                value={origin}
                onChange={(e) => setOrigin(e.target.value)}
                placeholder="e.g., Central Station Bay 2"
                className="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm outline-none focus:border-zinc-400"
              />
            </div>

            {type === 'round-trip' && (
              <div>
                <label className="block text-xs font-medium text-zinc-700">Destination</label>
                <input
                  type="text"
                  value={destination}
                  onChange={(e) => setDestination(e.target.value)}
                  placeholder="e.g., Diani Beach Resort"
                  className="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm outline-none focus:border-zinc-400"
                />
              </div>
            )}

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-xs font-medium text-zinc-700">Currency</label>
                <SelectDropdown
                  ariaLabel="Currency"
                  className="mt-1"
                  menuClassName="w-44"
                  value={currency}
                  onChange={setCurrency}
                  options={CURRENCY_OPTIONS}
                />
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-medium text-zinc-700">Ticket Price</label>
                <input
                  type="number"
                  min={0}
                  value={ticketPrice}
                  onChange={(e) => setTicketPrice(e.target.value)}
                  placeholder="0"
                  className="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm outline-none focus:border-zinc-400"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700">Capacity (Optional)</label>
              <input
                type="number"
                min={1}
                value={capacity}
                onChange={(e) => setCapacity(e.target.value)}
                className="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm outline-none focus:border-zinc-400"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-zinc-700">
                Traveler Welcome Message (shown on shared ticket link)
              </label>
              <textarea
                rows={2}
                value={welcomeMessage}
                onChange={(e) => setWelcomeMessage(e.target.value)}
                placeholder="Warm greeting, boarding instructions, or what to bring..."
                className="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm outline-none focus:border-zinc-400"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-zinc-700">Internal Planner Notes</label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Coach number, gate instructions, return time..."
                className="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm outline-none focus:border-zinc-400"
              />
            </div>
          </div>

          <div className="mt-4 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              className="rounded-lg border border-zinc-200 px-3.5 py-2 text-xs font-medium text-zinc-600 hover:bg-zinc-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-zinc-950 px-4 py-2 text-xs font-medium text-white hover:bg-zinc-800"
            >
              Save Event
            </button>
          </div>
        </form>
      )}

      {/* Event Cards */}
      <div className="grid gap-3 md:grid-cols-2">
        {events.map((evt) => {
          const isActive = evt.id === activeEventId;
          const count = participants.filter((p) => p.eventId === evt.id).length;

          return (
            <div
              key={evt.id}
              onClick={() => openDetails(evt, false)}
              className={`flex cursor-pointer flex-col justify-between rounded-xl border bg-white p-4 transition ${
                isActive
                  ? 'border-zinc-950 ring-1 ring-zinc-950'
                  : 'border-zinc-200/80 hover:border-zinc-400'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-md bg-zinc-100 px-2 py-0.5 text-[11px] font-medium text-zinc-700">
                    {evt.type === 'round-trip' ? 'Round-Trip' : 'Single-Entry'}
                  </span>
                  {isActive && (
                    <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 ring-1 ring-inset ring-emerald-200/80">
                      <Check className="h-3 w-3" />
                      Active
                    </span>
                  )}
                </div>

                <h3 className="mt-3 text-sm font-semibold text-zinc-950">{evt.name}</h3>
                <div className="mt-2 space-y-1 text-xs text-zinc-500">
                  <p className="flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5 text-zinc-400" />
                    {evt.date} at {evt.time}
                  </p>
                  <p className="flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5 text-zinc-400" />
                    {evt.origin}
                    {evt.type === 'round-trip' && evt.destination ? ` → ${evt.destination}` : ''}
                  </p>
                  <p className="flex items-center gap-1.5">
                    <Tag className="h-3.5 w-3.5 text-zinc-400" />
                    <span className="tabular-nums font-medium text-zinc-800">
                      {evt.ticketPrice > 0
                        ? `${evt.currency} ${evt.ticketPrice.toLocaleString()}`
                        : 'Free / Complimentary'}
                    </span>
                  </p>
                  <p className="flex items-center gap-1.5">
                    <Users className="h-3.5 w-3.5 text-zinc-400" />
                    <span className="tabular-nums font-medium text-zinc-800">{count}</span> registered
                    {evt.capacity ? ` / ${evt.capacity}` : ''}
                  </p>
                  {(() => {
                    const evtPeople = participants.filter((p) => p.eventId === evt.id);
                    if (evtPeople.length === 0) return null;
                    const preview = evtPeople.slice(0, 4);
                    const remaining = evtPeople.length - preview.length;
                    return (
                      <div className="flex flex-wrap gap-1 pt-1.5">
                        {preview.map((person) => (
                          <span
                            key={person.id}
                            className="rounded-md border border-zinc-200/80 bg-zinc-50 px-1.5 py-0.5 text-[11px] font-medium text-zinc-700"
                          >
                            {person.name}
                          </span>
                        ))}
                        {remaining > 0 && (
                          <span className="rounded-md bg-zinc-100 px-1.5 py-0.5 text-[11px] font-medium text-zinc-500">
                            +{remaining} more
                          </span>
                        )}
                      </div>
                    );
                  })()}
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between gap-2 border-t border-zinc-100 pt-3">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectEvent(evt.id);
                    }}
                    disabled={isActive}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                      isActive
                        ? 'cursor-default bg-zinc-100 text-zinc-400'
                        : 'border border-zinc-200 bg-white text-zinc-800 hover:bg-zinc-50'
                    }`}
                  >
                    {isActive ? 'Selected' : 'Set Active'}
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      openDetails(evt, true);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
                  >
                    <Pencil className="h-3 w-3" />
                    Edit
                  </button>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDeleteEvent(evt.id);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-zinc-500 hover:bg-rose-50 hover:text-rose-600"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Event Details & Edit Modal */}
      {selectedEvent && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 p-4 backdrop-blur-xs"
          onClick={() => {
            setSelectedEventId(null);
            setIsEditing(false);
          }}
        >
          <div
            className="animate-enter max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-zinc-200 bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-start justify-between border-b border-zinc-100 px-5 py-4">
              <div className="min-w-0 pr-3">
                <span className="inline-block rounded bg-zinc-100 px-2 py-0.5 text-[11px] font-medium text-zinc-700">
                  {selectedEvent.type === 'round-trip' ? 'Round-Trip' : 'Single-Entry'}
                </span>
                <h3 className="mt-1.5 truncate text-base font-semibold text-zinc-950">
                  {isEditing ? `Edit — ${selectedEvent.name}` : selectedEvent.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedEventId(null);
                  setIsEditing(false);
                }}
                className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
                aria-label="Close event details"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {!isEditing ? (
              <div className="space-y-4 p-5">
                {/* Member Summary Strip */}
                {(() => {
                  const evtMembers = participants.filter((p) => p.eventId === selectedEvent.id);
                  const paid = evtMembers.filter((p) => p.paymentStatus === 'paid').length;
                  const boarded = evtMembers.filter((p) => Boolean(p.departedAt)).length;
                  const returned = evtMembers.filter((p) => Boolean(p.returnedAt)).length;
                  return (
                    <div className="grid grid-cols-3 divide-x divide-zinc-100 rounded-xl border border-zinc-200/80 bg-zinc-50/70 text-center">
                      <div className="p-2.5">
                        <p className="text-[11px] text-zinc-500">Members</p>
                        <p className="mt-0.5 text-sm font-semibold text-zinc-950 tabular-nums">
                          {evtMembers.length}
                          {selectedEvent.capacity ? ` / ${selectedEvent.capacity}` : ''}
                        </p>
                      </div>
                      <div className="p-2.5">
                        <p className="text-[11px] text-zinc-500">Paid</p>
                        <p className="mt-0.5 text-sm font-semibold text-emerald-700 tabular-nums">
                          {paid}
                        </p>
                      </div>
                      <div className="p-2.5">
                        <p className="text-[11px] text-zinc-500">
                          {selectedEvent.type === 'round-trip' ? 'Boarded / Ret' : 'Checked In'}
                        </p>
                        <p className="mt-0.5 text-sm font-semibold text-zinc-950 tabular-nums">
                          {selectedEvent.type === 'round-trip'
                            ? `${boarded} / ${returned}`
                            : boarded}
                        </p>
                      </div>
                    </div>
                  );
                })()}

                <div className="grid gap-3 text-xs sm:grid-cols-2">
                  <div className="rounded-lg border border-zinc-200/80 p-3">
                    <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                      Date &amp; Time
                    </p>
                    <p className="mt-1 font-medium text-zinc-900">
                      {selectedEvent.date} at {selectedEvent.time}
                    </p>
                  </div>
                  <div className="rounded-lg border border-zinc-200/80 p-3">
                    <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                      Ticket Price
                    </p>
                    <p className="mt-1 font-medium text-zinc-900 tabular-nums">
                      {selectedEvent.ticketPrice > 0
                        ? `${selectedEvent.currency} ${selectedEvent.ticketPrice.toLocaleString()}`
                        : 'Free / Complimentary'}
                    </p>
                  </div>
                  <div className="rounded-lg border border-zinc-200/80 p-3 sm:col-span-2">
                    <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                      {selectedEvent.type === 'round-trip' ? 'Route' : 'Location'}
                    </p>
                    <p className="mt-1 font-medium text-zinc-900">
                      {selectedEvent.origin}
                      {selectedEvent.type === 'round-trip' && selectedEvent.destination
                        ? ` → ${selectedEvent.destination}`
                        : ''}
                    </p>
                  </div>
                  {selectedEvent.welcomeMessage && (
                    <div className="rounded-lg border border-zinc-200/80 p-3 sm:col-span-2">
                      <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                        Traveler Welcome Message
                      </p>
                      <p className="mt-1 leading-relaxed text-zinc-700">
                        {selectedEvent.welcomeMessage}
                      </p>
                    </div>
                  )}
                  {(() => {
                    const evtMembers = participants.filter((p) => p.eventId === selectedEvent.id);
                    return (
                      <div className="rounded-lg border border-zinc-200/80 p-3 sm:col-span-2">
                        <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                          Registered Travelers ({evtMembers.length})
                        </p>
                        {evtMembers.length === 0 ? (
                          <p className="mt-1 text-zinc-500">No travelers registered yet.</p>
                        ) : (
                          <div className="mt-2 flex max-h-32 flex-wrap gap-1.5 overflow-y-auto">
                            {evtMembers.map((m) => (
                              <span
                                key={m.id}
                                className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-[11px] font-medium text-zinc-800"
                              >
                                <span>{m.name}</span>
                                <span
                                  className={`text-[10px] ${
                                    m.paymentStatus === 'paid'
                                      ? 'text-emerald-700'
                                      : 'text-rose-600'
                                  }`}
                                >
                                  · {m.paymentStatus === 'paid' ? 'Paid' : 'Unpaid'}
                                </span>
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })()}
                  {selectedEvent.notes && (
                    <div className="rounded-lg border border-zinc-200/80 p-3 sm:col-span-2">
                      <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                        Internal Planner Notes
                      </p>
                      <p className="mt-1 text-zinc-700">{selectedEvent.notes}</p>
                    </div>
                  )}
                </div>

                <div className="flex justify-end gap-2 border-t border-zinc-100 pt-3">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedEventId(null);
                      setIsEditing(false);
                    }}
                    className="rounded-lg border border-zinc-200 px-3.5 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
                  >
                    Close
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsEditing(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-950 px-4 py-2 text-xs font-medium text-white hover:bg-zinc-800"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Edit Event Info
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleEditSubmit} className="space-y-4 p-5">
                <p className="rounded-lg bg-zinc-50 px-3 py-2 text-xs text-zinc-600">
                  Updating event details keeps all existing members, payment records, and QR passes intact.
                </p>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-zinc-700">Event / Trip Name *</label>
                    <input
                      type="text"
                      required
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-950 outline-none focus:border-zinc-400"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-zinc-700">Trip Format</label>
                    <div className="mt-1 grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setEditType('round-trip')}
                        className={`rounded-lg border px-3 py-2 text-xs font-medium transition ${
                          editType === 'round-trip'
                            ? 'border-zinc-950 bg-zinc-950 text-white'
                            : 'border-zinc-200 bg-white text-zinc-600'
                        }`}
                      >
                        Round-Trip
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditType('single-entry')}
                        className={`rounded-lg border px-3 py-2 text-xs font-medium transition ${
                          editType === 'single-entry'
                            ? 'border-zinc-950 bg-zinc-950 text-white'
                            : 'border-zinc-200 bg-white text-zinc-600'
                        }`}
                      >
                        Single-Entry
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-xs font-medium text-zinc-700">Date</label>
                      <DatePicker value={editDate} onChange={setEditDate} ariaLabel="Edit event date" />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-zinc-700">Time</label>
                      <TimePicker value={editTime} onChange={setEditTime} ariaLabel="Edit event time" />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-zinc-700">
                      {editType === 'round-trip' ? 'Departure Point *' : 'Venue *'}
                    </label>
                    <input
                      type="text"
                      required
                      value={editOrigin}
                      onChange={(e) => setEditOrigin(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm outline-none focus:border-zinc-400"
                    />
                  </div>

                  {editType === 'round-trip' && (
                    <div>
                      <label className="block text-xs font-medium text-zinc-700">Destination</label>
                      <input
                        type="text"
                        value={editDestination}
                        onChange={(e) => setEditDestination(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm outline-none focus:border-zinc-400"
                      />
                    </div>
                  )}

                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="block text-xs font-medium text-zinc-700">Currency</label>
                      <SelectDropdown
                        ariaLabel="Edit Currency"
                        className="mt-1"
                        menuClassName="w-44"
                        value={editCurrency}
                        onChange={setEditCurrency}
                        options={CURRENCY_OPTIONS}
                      />
                    </div>
                    <div className="col-span-2">
                      <label className="block text-xs font-medium text-zinc-700">Ticket Price</label>
                      <input
                        type="number"
                        min={0}
                        value={editTicketPrice}
                        onChange={(e) => setEditTicketPrice(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm outline-none focus:border-zinc-400"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-zinc-700">Capacity</label>
                    <input
                      type="number"
                      min={1}
                      value={editCapacity}
                      onChange={(e) => setEditCapacity(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm outline-none focus:border-zinc-400"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-zinc-700">
                      Traveler Welcome Message
                    </label>
                    <textarea
                      rows={2}
                      value={editWelcomeMessage}
                      onChange={(e) => setEditWelcomeMessage(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm outline-none focus:border-zinc-400"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-zinc-700">Internal Planner Notes</label>
                    <input
                      type="text"
                      value={editNotes}
                      onChange={(e) => setEditNotes(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm outline-none focus:border-zinc-400"
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-2 border-t border-zinc-100 pt-3">
                  <button
                    type="button"
                    onClick={() => setIsEditing(false)}
                    className="rounded-lg border border-zinc-200 px-3.5 py-2 text-xs font-medium text-zinc-600 hover:bg-zinc-50"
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
            )}
          </div>
        </div>
      )}
    </div>
  );
}
