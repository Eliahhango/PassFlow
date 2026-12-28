import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  MapPin,
  Printer,
  Share2,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { EventItem, Participant } from '../types';

interface QrPassModalProps {
  participant: Participant;
  event: EventItem;
  shareUrl: string;
  onOpenTicketPage: () => void;
  onClose: () => void;
}

export function QrPassModal({
  participant,
  event,
  shareUrl,
  onOpenTicketPage,
  onClose,
}: QrPassModalProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    let cancelled = false;
    QRCode.toDataURL(participant.qrPayload, {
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
  }, [participant.qrPayload]);

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(participant.qrToken);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // Clipboard may be restricted
    }
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // Clipboard may be restricted
    }
  };

  const handleDownload = () => {
    if (!qrDataUrl) return;
    const link = document.createElement('a');
    link.href = qrDataUrl;
    const safeName = participant.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    link.download = `pass-${safeName}-${participant.qrToken}.png`;
    link.click();
  };

  const isPaid = participant.paymentStatus === 'paid';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 p-4 backdrop-blur-xs print:static print:bg-white print:p-8"
      onClick={onClose}
    >
      <div
        className="animate-enter w-full max-w-sm overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl print:shadow-none"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Boarding Pass Header */}
        <div className="flex items-start justify-between bg-zinc-950 px-5 py-4 text-white">
          <div className="min-w-0 pr-2">
            <div className="flex items-center gap-2">
              <span className="inline-block rounded bg-white/15 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-zinc-200">
                {event.type === 'round-trip' ? 'Round-Trip Boarding Pass' : 'Event Entry Pass'}
              </span>
              <span className="inline-flex items-center gap-1 text-[10px] font-medium text-emerald-400">
                <ShieldCheck className="h-3 w-3" />
                Verified
              </span>
            </div>
            <h3 className="mt-2 truncate text-sm font-semibold">{event.name}</h3>
            <p className="mt-0.5 flex items-center gap-1 text-xs text-zinc-400">
              <MapPin className="h-3 w-3 shrink-0" />
              <span className="truncate">
                {event.origin}
                {event.type === 'round-trip' && event.destination ? ` → ${event.destination}` : ''}
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-zinc-400 transition hover:bg-white/10 hover:text-white print:hidden"
            aria-label="Close pass"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Traveller Details */}
        <div className="px-5 pt-4 pb-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                Traveller
              </p>
              <p className="text-base font-semibold text-zinc-950">{participant.name}</p>
              <p className="text-xs text-zinc-500">
                {[
                  participant.seatOrGroup,
                  isPaid && participant.amountPaid > 0
                    ? `${event.currency} ${participant.amountPaid.toLocaleString()}`
                    : null,
                ]
                  .filter(Boolean)
                  .join(' · ') || 'General'}
              </p>
            </div>
            <span
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium ring-1 ring-inset ${
                isPaid
                  ? 'bg-emerald-50 text-emerald-700 ring-emerald-200/80'
                  : 'bg-rose-50 text-rose-700 ring-rose-200/80'
              }`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${isPaid ? 'bg-emerald-500' : 'bg-rose-500'}`} />
              {isPaid ? 'PAID' : 'UNPAID'}
            </span>
          </div>

          {/* Perforated Ticket Divider with Side Notches */}
          <div className="relative my-4 flex items-center">
            <div className="absolute -left-7 h-4 w-4 rounded-full bg-zinc-950/60" />
            <div className="w-full border-t border-dashed border-zinc-200" />
            <div className="absolute -right-7 h-4 w-4 rounded-full bg-zinc-950/60" />
          </div>

          {/* High-Density Signed QR Frame */}
          <div className="flex flex-col items-center rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-4">
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt={`Signed QR Pass for ${participant.name}`}
                className="h-48 w-48 rounded-lg bg-white p-2 ring-1 ring-zinc-200/60"
              />
            ) : (
              <div className="flex h-48 w-48 items-center justify-center rounded-lg bg-white text-xs text-zinc-400">
                Generating signed QR...
              </div>
            )}
            <button
              type="button"
              onClick={handleCopyCode}
              className="mt-3 inline-flex items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-2.5 py-1 font-mono-code text-xs font-medium text-zinc-700 transition hover:bg-zinc-100"
            >
              <span>{participant.qrToken}</span>
              {copiedCode ? (
                <Check className="h-3.5 w-3.5 text-emerald-600" />
              ) : (
                <Copy className="h-3.5 w-3.5 text-zinc-400" />
              )}
            </button>
          </div>

          {/* Share Ticket Link Strip */}
          <div className="mt-3 flex items-center gap-2 rounded-lg border border-zinc-200/80 bg-zinc-50/60 p-2 print:hidden">
            <button
              type="button"
              onClick={handleCopyLink}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-md bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-800 ring-1 ring-zinc-200/80 transition hover:bg-zinc-100"
            >
              {copiedLink ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                  Link Copied
                </>
              ) : (
                <>
                  <Share2 className="h-3.5 w-3.5 text-zinc-500" />
                  Copy Ticket Link
                </>
              )}
            </button>
            <button
              type="button"
              onClick={onOpenTicketPage}
              className="inline-flex items-center gap-1 rounded-md bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-800 ring-1 ring-zinc-200/80 transition hover:bg-zinc-100"
            >
              <ExternalLink className="h-3.5 w-3.5 text-zinc-500" />
              Preview
            </button>
          </div>

          {/* Actions */}
          <div className="mt-4 flex gap-2 print:hidden">
            <button
              type="button"
              onClick={handleDownload}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-zinc-950 px-3 py-2 text-xs font-medium text-white transition hover:bg-zinc-800"
            >
              <Download className="h-3.5 w-3.5" />
              Save PNG
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-700 transition hover:bg-zinc-50"
              title="Print Pass"
            >
              <Printer className="h-3.5 w-3.5" />
              Print
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-zinc-200 bg-white px-3.5 py-2 text-xs font-medium text-zinc-700 transition hover:bg-zinc-50"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
