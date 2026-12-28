import { useState } from 'react';
import { Calendar, Check, MapPin, Plus, Tag, Trash2, Users } from 'lucide-react';
import type { EventItem, EventType, Participant } from '../types';
import { SelectDropdown } from './SelectDropdown';

interface EventsViewProps {
  events: EventItem[];
  participants: Participant[];
  activeEventId: string | null;
  onSelectEvent: (id: string) => void;
  onCreateEvent: (data: Omit<EventItem, 'id' | 'createdAt' | 'signingSecret'>) => void;
  onDeleteEvent: (id: string) => void;
}

export function EventsView({
  events,
  participants,
  activeEventId,
  onSelectEvent,
  onCreateEvent,
  onDeleteEvent,
}: EventsViewProps) {
  const [showForm, setShowForm] = useState(events.length === 0);
  const [name, setName] = useState('');
  const [type, setType] = useState<EventType>('round-trip');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [time, setTime] = useState('08:00');
  const [origin, setOrigin] = useState('');
  const [destination, setDestination] = useState('');
  const [capacity, setCapacity] = useState('40');
  const [ticketPrice, setTicketPrice] = useState('2500');
  const [currency, setCurrency] = useState('KES');
  const [welcomeMessage, setWelcomeMessage] = useState(
    'Welcome aboard! Please arrive 20 minutes early with your digital QR pass ready for boarding.'
  );
  const [notes, setNotes] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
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
    setShowForm(false);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-zinc-950">Events &amp; Trips</h2>
          <p className="text-xs text-zinc-500">
            Configure trip pricing, welcome messages, and active event selection.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-950 px-3.5 py-2 text-xs font-medium text-white transition hover:bg-zinc-800"
        >
          <Plus className="h-3.5 w-3.5" />
          {showForm ? 'Close' : 'New Event'}
        </button>
      </div>

      {showForm && (
        <form onSubmit={handleSubmit} className="animate-enter rounded-xl border border-zinc-200 bg-white p-5">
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
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm outline-none focus:border-zinc-400"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700">Time</label>
                <input
                  type="time"
                  value={time}
                  onChange={(e) => setTime(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm outline-none focus:border-zinc-400"
                />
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
                  options={[
                    { value: 'KES', label: 'KES', hint: 'Kenyan Shilling' },
                    { value: 'USD', label: 'USD', hint: 'US Dollar' },
                    { value: 'EUR', label: 'EUR', hint: 'Euro' },
                    { value: 'GBP', label: 'GBP', hint: 'British Pound' },
                  ]}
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
                Traveller Welcome Message (shown on shared ticket link)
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
              onClick={() => setShowForm(false)}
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

      <div className="grid gap-3 md:grid-cols-2">
        {events.map((evt) => {
          const isActive = evt.id === activeEventId;
          const count = participants.filter((p) => p.eventId === evt.id).length;

          return (
            <div
              key={evt.id}
              className={`flex flex-col justify-between rounded-xl border bg-white p-4 transition ${
                isActive ? 'border-zinc-950 ring-1 ring-zinc-950' : 'border-zinc-200/80 hover:border-zinc-300'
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
                      {evt.ticketPrice > 0 ? `${evt.currency} ${evt.ticketPrice.toLocaleString()}` : 'Free / Complimentary'}
                    </span>
                  </p>
                  <p className="flex items-center gap-1.5">
                    <Users className="h-3.5 w-3.5 text-zinc-400" />
                    <span className="tabular-nums font-medium text-zinc-800">{count}</span> registered
                    {evt.capacity ? ` / ${evt.capacity}` : ''}
                  </p>
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-zinc-100 pt-3">
                <button
                  type="button"
                  onClick={() => onSelectEvent(evt.id)}
                  disabled={isActive}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                    isActive
                      ? 'bg-zinc-100 text-zinc-400 cursor-default'
                      : 'border border-zinc-200 bg-white text-zinc-800 hover:bg-zinc-50'
                  }`}
                >
                  {isActive ? 'Selected' : 'Set Active'}
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteEvent(evt.id)}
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
    </div>
  );
}
