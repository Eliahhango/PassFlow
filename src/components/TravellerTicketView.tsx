import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  Calendar,
  Download,
  Info,
  MapPin,
  Printer,
  ShieldCheck,
} from 'lucide-react';
import type { SharedTicketData } from '../types';

interface TravellerTicketViewProps {
  ticket: SharedTicketData;
  onExitPreview?: () => void;
}

export function TravellerTicketView({ ticket, onExitPreview }: TravellerTicketViewProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');

  useEffect(() => {
    const title = `${ticket.participantName}'s Ticket — ${ticket.eventName}`;
    const priceLabel =
      ticket.amountPaid > 0
        ? `${ticket.currency} ${ticket.amountPaid.toLocaleString()} (${ticket.paymentStatus.toUpperCase()})`
        : ticket.paymentStatus === 'paid'
          ? 'PAID'
          : 'UNPAID';
    const desc = `${ticket.date} at ${ticket.time} · ${ticket.origin}${
      ticket.eventType === 'round-trip' && ticket.destination ? ` → ${ticket.destination}` : ''
    } · ${priceLabel}`;

    document.title = title;
    const setMeta = (selector: string, content: string) => {
      const el = document.querySelector(selector);
      if (el) el.setAttribute('content', content);
    };
    setMeta('meta[property="og:title"]', title);
    setMeta('meta[property="og:description"]', desc);
    setMeta('meta[property="og:image"]', '/og-ticket.jpg');
    setMeta('meta[name="twitter:title"]', title);
    setMeta('meta[name="twitter:description"]', desc);
    setMeta('meta[name="twitter:image"]', '/og-ticket.jpg');

    return () => {
      document.title = 'PassFlow — QR Event & Trip Check-In';
    };
  }, [ticket]);

  useEffect(() => {
    let cancelled = false;
    QRCode.toDataURL(ticket.qrPayload, {
      width: 360,
      margin: 2,
      errorCorrectionLevel: 'Q',
      color: {
        dark: '#09090B',
        light: '#FFFFFF',
      },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [ticket.qrPayload]);

  const handleDownload = () => {
    if (!qrDataUrl) return;
    const link = document.createElement('a');
    link.href = qrDataUrl;
    const safeName = ticket.participantName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    link.download = `ticket-${safeName}-${ticket.token}.png`;
    link.click();
  };

  const isPaid = ticket.paymentStatus === 'paid';
  const formattedPrice =
    ticket.amountPaid > 0
      ? `${ticket.currency} ${ticket.amountPaid.toLocaleString()}`
      : isPaid
        ? `${ticket.currency} 0 (Complimentary)`
        : 'Pending Payment';

  return (
    <div className="min-h-screen overflow-x-hidden bg-[#FAFAFA] px-4 py-6 text-zinc-950 sm:py-12 print:min-h-0 print:bg-white print:p-10">
      <div className="mx-auto max-w-md space-y-4">
        {/* Top Brand & Preview Exit */}
        <div className="flex items-center justify-between px-1 print:hidden">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-zinc-950 text-[11px] font-bold text-white">
              PF
            </span>
            <span className="text-xs font-semibold tracking-tight text-zinc-900">
              PassFlow Digital Ticket
            </span>
          </div>
          {onExitPreview && (
            <button
              type="button"
              onClick={onExitPreview}
              className="text-xs font-medium text-zinc-500 hover:text-zinc-950"
            >
              Back to Console →
            </button>
          )}
        </div>

        {/* Main Ticket Card */}
        <div className="animate-enter overflow-hidden rounded-2xl border border-zinc-200/90 bg-white shadow-sm print:shadow-none">
          {/* Dark Editorial Header */}
          <div className="bg-zinc-950 px-6 py-5 text-white">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1 rounded bg-white/15 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-zinc-200">
                {ticket.eventType === 'round-trip' ? 'Round-Trip Boarding Pass' : 'Event Entry Pass'}
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-400">
                <ShieldCheck className="h-3.5 w-3.5" />
                Verified Ticket
              </span>
            </div>

            <h1 className="mt-3 break-words text-lg font-semibold tracking-tight text-white sm:text-xl">
              Welcome, {ticket.participantName}
            </h1>
            <p className="mt-1 text-sm font-medium text-zinc-300">{ticket.eventName}</p>
          </div>

          {/* Welcome Message */}
          {ticket.welcomeMessage && (
            <div className="border-b border-zinc-100 bg-zinc-50/70 px-6 py-3.5">
              <div className="flex items-start gap-2.5">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-zinc-400" />
                <p className="text-xs leading-relaxed text-zinc-600">{ticket.welcomeMessage}</p>
              </div>
            </div>
          )}

          {/* Itinerary & Payment Receipt */}
          <div className="px-6 pt-5 pb-4">
            <div className="grid grid-cols-2 gap-4 text-xs">
              <div>
                <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                  Date &amp; Time
                </p>
                <p className="mt-1 flex items-center gap-1.5 font-medium text-zinc-900">
                  <Calendar className="h-3.5 w-3.5 text-zinc-400" />
                  {ticket.date} · {ticket.time}
                </p>
              </div>

              <div>
                <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                  Seat / Group
                </p>
                <p className="mt-1 font-medium text-zinc-900">
                  {ticket.seatOrGroup || 'General Boarding'}
                </p>
              </div>

              <div className="col-span-2">
                <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                  Route / Location
                </p>
                <p className="mt-1 flex items-center gap-1.5 font-medium text-zinc-900">
                  <MapPin className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
                  <span>
                    {ticket.origin}
                    {ticket.eventType === 'round-trip' && ticket.destination
                      ? ` → ${ticket.destination}`
                      : ''}
                  </span>
                </p>
              </div>
            </div>

            {/* Price & Payment Status Box */}
            <div className="mt-4 flex items-center justify-between rounded-xl border border-zinc-200/80 bg-zinc-50/70 px-4 py-3">
              <div>
                <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                  Amount Paid
                </p>
                <p className="mt-0.5 text-base font-semibold text-zinc-950 tabular-nums">
                  {formattedPrice}
                </p>
              </div>
              <span
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium ring-1 ring-inset ${
                  isPaid
                    ? 'bg-emerald-50 text-emerald-700 ring-emerald-200/80'
                    : 'bg-rose-50 text-rose-700 ring-rose-200/80'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${isPaid ? 'bg-emerald-500' : 'bg-rose-500'}`}
                />
                {isPaid ? 'PAID' : 'UNPAID'}
              </span>
            </div>

            {/* Perforated Divider with Side Notches */}
            <div className="relative my-5 flex items-center">
              <div className="absolute -left-8 h-4 w-4 rounded-full bg-[#FAFAFA] ring-1 ring-zinc-200/60" />
              <div className="w-full border-t border-dashed border-zinc-200" />
              <div className="absolute -right-8 h-4 w-4 rounded-full bg-[#FAFAFA] ring-1 ring-zinc-200/60" />
            </div>

            {/* High-Density Signed QR Code */}
            <div className="flex flex-col items-center">
              <div className="rounded-xl border border-zinc-200/80 bg-white p-3 shadow-2xs">
                {qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt={`Signed QR Ticket for ${ticket.participantName}`}
                    className="h-52 w-52"
                  />
                ) : (
                  <div className="flex h-52 w-52 items-center justify-center text-xs text-zinc-400">
                    Generating signed QR...
                  </div>
                )}
              </div>
              <p className="mt-3 font-mono-code text-xs font-medium text-zinc-700">{ticket.token}</p>
              <p className="mt-1 text-center text-[11px] text-zinc-400">
                Present this QR code when boarding and on the return journey.
              </p>
            </div>

            {/* Actions */}
            <div className="mt-5 flex gap-2 print:hidden">
              <button
                type="button"
                onClick={handleDownload}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-zinc-950 px-4 py-2.5 text-xs font-medium text-white transition hover:bg-zinc-800"
              >
                <Download className="h-3.5 w-3.5" />
                Save Ticket QR
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-4 py-2.5 text-xs font-medium text-zinc-700 transition hover:bg-zinc-50"
              >
                <Printer className="h-3.5 w-3.5" />
                Print
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
