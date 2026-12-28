// Vercel Edge Middleware: injects personalized Open Graph & Twitter link preview
// metadata whenever a shared `/?t=...` or `/?ticket=...` URL is fetched by social crawlers
// (WhatsApp, Telegram, X/Twitter, iMessage, Slack, Discord).

export const config = {
  matcher: '/',
};

const API_BASE_URL = 'https://passflow-api-production.up.railway.app';

interface TicketClaims {
  v?: number;
  eventName?: string;
  eventType?: string;
  date?: string;
  time?: string;
  origin?: string;
  destination?: string;
  participantName?: string;
  seatOrGroup?: string;
  paymentStatus?: string;
  amountPaid?: number;
  currency?: string;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function decodeTicketParam(encoded: string): TicketClaims | null {
  try {
    const b64 = encoded.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((encoded.length + 3) % 4);
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const parsed = JSON.parse(new TextDecoder().decode(bytes)) as TicketClaims;
    if (parsed && parsed.v === 1 && parsed.participantName && parsed.eventName) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

async function fetchShortTicket(token: string): Promise<TicketClaims | null> {
  try {
    const res = await fetch(`${API_BASE_URL}/api/public/ticket/${encodeURIComponent(token.trim())}`);
    if (!res.ok) return null;
    const data = (await res.json()) as { ticket?: TicketClaims };
    return data.ticket ?? null;
  } catch {
    return null;
  }
}

export default async function middleware(request: Request): Promise<Response | undefined> {
  const url = new URL(request.url);
  const shortToken = url.searchParams.get('t');
  const ticketParam = url.searchParams.get('ticket');

  if (!shortToken && !ticketParam) return undefined;

  const ticket = shortToken
    ? await fetchShortTicket(shortToken)
    : ticketParam
      ? decodeTicketParam(ticketParam)
      : null;

  if (!ticket) return undefined;

  const indexUrl = new URL('/index.html', url.origin);
  const res = await fetch(indexUrl);
  if (!res.ok) return undefined;

  let html = await res.text();

  const title = escapeHtml(`${ticket.participantName}'s Ticket — ${ticket.eventName}`);
  const route =
    ticket.eventType === 'round-trip' && ticket.destination
      ? `${ticket.origin ?? ''} → ${ticket.destination}`
      : ticket.origin ?? '';
  const priceText =
    ticket.amountPaid && ticket.amountPaid > 0
      ? `${ticket.currency ?? ''} ${ticket.amountPaid.toLocaleString()} (${(ticket.paymentStatus ?? 'paid').toUpperCase()})`
      : (ticket.paymentStatus ?? 'paid').toUpperCase();
  const seatText = ticket.seatOrGroup ? `${ticket.seatOrGroup} · ` : '';
  const description = escapeHtml(
    `${seatText}${ticket.date ?? ''} at ${ticket.time ?? ''} · ${route} · ${priceText}. Tap to open your verified QR pass.`
  );
  const imageUrl = escapeHtml(`${url.origin}/og-ticket.jpg`);

  html = html
    .replace(/<title>[\s\S]*?<\/title>/, `<title>${title}</title>`)
    .replace(
      /<meta property="og:title" content="[^"]*"\s*\/>/,
      `<meta property="og:title" content="${title}" />`
    )
    .replace(
      /<meta property="og:description"[\s\S]*?content="[^"]*"\s*\/>/,
      `<meta property="og:description" content="${description}" />`
    )
    .replace(
      /<meta property="og:image" content="[^"]*"\s*\/>/,
      `<meta property="og:image" content="${imageUrl}" />`
    )
    .replace(
      /<meta property="og:image:secure_url" content="[^"]*"\s*\/>/,
      `<meta property="og:image:secure_url" content="${imageUrl}" />`
    )
    .replace(
      /<meta name="twitter:title" content="[^"]*"\s*\/>/,
      `<meta name="twitter:title" content="${title}" />`
    )
    .replace(
      /<meta name="twitter:description"[\s\S]*?content="[^"]*"\s*\/>/,
      `<meta name="twitter:description" content="${description}" />`
    )
    .replace(
      /<meta name="twitter:image" content="[^"]*"\s*\/>/,
      `<meta name="twitter:image" content="${imageUrl}" />`
    );

  return new Response(html, {
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'no-store',
    },
  });
}
