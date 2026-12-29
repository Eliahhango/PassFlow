import bcrypt from 'bcryptjs';
import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { requireAuth, signAuthToken, type AuthedRequest } from './auth.js';
import { initDatabase, pool } from './db.js';

const app = express();
const PORT = Number(process.env.PORT || 4000);

const allowedOrigins = (
  process.env.CORS_ORIGIN ||
  'https://pass-flow-sigma.vercel.app,http://localhost:5173,http://localhost:4173'
)
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

app.set('trust proxy', 1);
app.use(helmet());
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
      } else {
        callback(new Error('Not allowed by CORS'));
      }
    },
    credentials: true,
  })
);
app.use(express.json({ limit: '250kb' }));

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many login attempts. Please wait a few minutes and try again.' },
});

const publicTicketLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many ticket requests. Please try again shortly.' },
});

app.get('/health', async (_req, res) => {
  try {
    await pool.query('select 1');
    res.json({ ok: true, db: 'connected' });
  } catch {
    res.status(500).json({ ok: false, db: 'error' });
  }
});

// Public Ticket Lookup (safe fields only; rate-limited; never exposes signing_secret or user_id)
app.get('/api/public/ticket/:token', publicTicketLimiter, async (req, res) => {
  try {
    const token = String(req.params.token ?? '').trim().toUpperCase();
    if (!token || token.length > 64) {
      return res.status(400).json({ error: 'Valid ticket code is required.' });
    }

    const result = await pool.query(
      `select
         p.qr_token,
         p.qr_payload,
         p.name as participant_name,
         p.seat_or_group,
         p.payment_status,
         p.amount_paid,
         e.name as event_name,
         e.type as event_type,
         e.date,
         e.time,
         e.origin,
         e.destination,
         e.welcome_message,
         e.currency
       from participants p
       join events e on e.id = p.event_id
       where upper(p.qr_token) = $1
       limit 1`,
      [token]
    );

    if (!result.rowCount || result.rowCount === 0) {
      return res.status(404).json({ error: 'Ticket not found.' });
    }

    const r = result.rows[0];
    return res.json({
      ticket: {
        v: 1,
        token: r.qr_token,
        qrPayload: r.qr_payload,
        eventName: r.event_name,
        eventType: r.event_type,
        date: r.date,
        time: r.time,
        origin: r.origin,
        destination: r.destination ?? '',
        welcomeMessage: r.welcome_message ?? '',
        participantName: r.participant_name,
        seatOrGroup: r.seat_or_group ?? '',
        paymentStatus: r.payment_status,
        amountPaid: Number(r.amount_paid ?? 0),
        currency: r.currency || 'TSH',
      },
    });
  } catch (err) {
    console.error('Public ticket lookup error:', err);
    return res.status(500).json({ error: 'Could not load ticket.' });
  }
});

// Auth Routes
app.post('/api/auth/signup', authLimiter, async (req, res) => {
  try {
    const name = String(req.body?.name ?? '').trim();
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    const organization = String(req.body?.organization ?? '').trim() || null;
    const password = String(req.body?.password ?? '');

    if (!name || name.length > 160) {
      return res.status(400).json({ error: 'Please enter a valid full name (max 160 chars).' });
    }
    if (!email || !email.includes('@') || email.length > 200) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }
    if (password.length < 6 || password.length > 128) {
      return res.status(400).json({ error: 'Password must be between 6 and 128 characters.' });
    }

    const existing = await pool.query('select id from users where email = $1', [email]);
    if (existing.rowCount && existing.rowCount > 0) {
      return res
        .status(409)
        .json({ error: 'An account with this email already exists. Please sign in.' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const result = await pool.query(
      `insert into users (name, email, organization, password_hash)
       values ($1, $2, $3, $4)
       returning id, name, email, organization, token_version`,
      [name, email, organization, passwordHash]
    );

    const user = result.rows[0];
    const token = signAuthToken({
      userId: user.id,
      email: user.email,
      tv: Number(user.token_version ?? 0),
    });
    return res.status(201).json({
      token,
      user: {
        userId: user.id,
        name: user.name,
        email: user.email,
        organization: user.organization ?? undefined,
      },
    });
  } catch (err) {
    console.error('Signup error:', err);
    return res.status(500).json({ error: 'Could not create your account. Please try again.' });
  }
});

app.post('/api/auth/login', authLimiter, async (req, res) => {
  try {
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    const password = String(req.body?.password ?? '');

    if (!email || !password) {
      return res.status(400).json({ error: 'Please enter both your email and password.' });
    }

    const result = await pool.query(
      'select id, name, email, organization, password_hash, token_version from users where email = $1',
      [email]
    );

    if (!result.rowCount || result.rowCount === 0) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const user = result.rows[0];
    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const token = signAuthToken({
      userId: user.id,
      email: user.email,
      tv: Number(user.token_version ?? 0),
    });
    return res.json({
      token,
      user: {
        userId: user.id,
        name: user.name,
        email: user.email,
        organization: user.organization ?? undefined,
      },
    });
  } catch (err) {
    console.error('Login error:', err);
    return res.status(500).json({ error: 'Could not sign in right now. Please try again.' });
  }
});

// Secure Google OAuth ID-token verification (requires GOOGLE_CLIENT_ID)
app.post('/api/auth/google', authLimiter, async (req, res) => {
  try {
    const googleClientId = process.env.GOOGLE_CLIENT_ID;
    const idToken = String(req.body?.idToken ?? '').trim();

    if (!googleClientId) {
      return res.status(501).json({
        error:
          'Google Sign-In is not configured yet. Please sign in or create an account with email and password.',
      });
    }
    if (!idToken) {
      return res.status(400).json({ error: 'Missing Google ID token.' });
    }

    const verifyRes = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`
    );
    if (!verifyRes.ok) {
      return res.status(401).json({ error: 'Invalid Google sign-in token.' });
    }
    const claims = (await verifyRes.json()) as {
      aud?: string;
      email?: string;
      email_verified?: string;
      name?: string;
    };

    if (claims.aud !== googleClientId || claims.email_verified !== 'true' || !claims.email) {
      return res.status(401).json({ error: 'Google account verification failed.' });
    }

    const email = claims.email.toLowerCase();
    const name = claims.name?.trim() || email.split('@')[0];

    let result = await pool.query(
      'select id, name, email, organization, token_version from users where email = $1',
      [email]
    );

    if (!result.rowCount || result.rowCount === 0) {
      const placeholderHash = await bcrypt.hash(`google-verified:${email}:${Date.now()}`, 10);
      result = await pool.query(
        `insert into users (name, email, password_hash)
         values ($1, $2, $3)
         returning id, name, email, organization, token_version`,
        [name, email, placeholderHash]
      );
    }

    const user = result.rows[0];
    const token = signAuthToken({
      userId: user.id,
      email: user.email,
      tv: Number(user.token_version ?? 0),
    });
    return res.json({
      token,
      user: {
        userId: user.id,
        name: user.name,
        email: user.email,
        organization: user.organization ?? undefined,
      },
    });
  } catch (err) {
    console.error('Google auth error:', err);
    return res.status(500).json({ error: 'Could not complete Google sign-in.' });
  }
});

app.post('/api/auth/change-password', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const currentPassword = String(req.body?.currentPassword ?? '');
    const newPassword = String(req.body?.newPassword ?? '');

    if (!currentPassword || newPassword.length < 6 || newPassword.length > 128) {
      return res.status(400).json({
        error: 'Current password is required and new password must be 6–128 characters.',
      });
    }

    const userRes = await pool.query(
      'select id, email, password_hash, token_version from users where id = $1',
      [req.userId]
    );
    if (!userRes.rowCount) {
      return res.status(404).json({ error: 'Account not found.' });
    }

    const user = userRes.rows[0];
    const valid = await bcrypt.compare(currentPassword, user.password_hash);
    if (!valid) {
      return res.status(401).json({ error: 'Current password is incorrect.' });
    }

    const newHash = await bcrypt.hash(newPassword, 10);
    const nextTv = Number(user.token_version ?? 0) + 1;
    await pool.query('update users set password_hash = $1, token_version = $2 where id = $3', [
      newHash,
      nextTv,
      req.userId,
    ]);

    const token = signAuthToken({ userId: user.id, email: user.email, tv: nextTv });
    return res.json({ ok: true, token });
  } catch {
    return res.status(500).json({ error: 'Failed to update password.' });
  }
});

app.get('/api/auth/me', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const result = await pool.query(
      'select id, name, email, organization from users where id = $1',
      [req.userId]
    );
    if (!result.rowCount || result.rowCount === 0) {
      return res.status(401).json({ error: 'Account not found.' });
    }
    const user = result.rows[0];
    return res.json({
      user: {
        userId: user.id,
        name: user.name,
        email: user.email,
        organization: user.organization ?? undefined,
      },
    });
  } catch {
    return res.status(500).json({ error: 'Failed to load profile.' });
  }
});

// Workspace Routes (strictly scoped by req.userId)
app.get('/api/workspace', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const [eventsRes, participantsRes, logsRes] = await Promise.all([
      pool.query('select * from events where user_id = $1 order by created_at desc', [req.userId]),
      pool.query('select * from participants where user_id = $1 order by created_at desc', [
        req.userId,
      ]),
      pool.query(
        'select * from scan_logs where user_id = $1 order by timestamp desc limit 200',
        [req.userId]
      ),
    ]);
    return res.json({
      events: eventsRes.rows,
      participants: participantsRes.rows,
      scanLogs: logsRes.rows,
    });
  } catch (err) {
    console.error('Workspace fetch error:', err);
    return res.status(500).json({ error: 'Unable to load your workspace.' });
  }
});

app.post('/api/events', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const b = req.body ?? {};
    const name = String(b.name ?? '').trim();
    const origin = String(b.origin ?? '').trim();
    const ticketPrice = Number(b.ticketPrice ?? 0);
    if (!name || !origin || Number.isNaN(ticketPrice) || ticketPrice < 0) {
      return res.status(400).json({ error: 'Valid event name, origin, and price are required.' });
    }

    const result = await pool.query(
      `insert into events
        (user_id, name, type, date, time, origin, destination, capacity, ticket_price, currency, welcome_message, signing_secret, notes)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
       returning *`,
      [
        req.userId,
        name.slice(0, 160),
        b.type === 'single-entry' ? 'single-entry' : 'round-trip',
        String(b.date ?? ''),
        String(b.time ?? ''),
        origin.slice(0, 200),
        String(b.destination ?? '').trim().slice(0, 200),
        b.capacity ? Number(b.capacity) : null,
        ticketPrice,
        (String(b.currency ?? 'TSH').trim() || 'TSH').slice(0, 10),
        String(b.welcomeMessage ?? '').trim().slice(0, 1000),
        String(b.signingSecret ?? ''),
        b.notes ? String(b.notes).trim().slice(0, 500) : null,
      ]
    );
    return res.status(201).json({ event: result.rows[0] });
  } catch (err) {
    console.error('Create event error:', err);
    return res.status(400).json({ error: 'Failed to create event.' });
  }
});

app.patch('/api/events/:id', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const b = req.body ?? {};
    const name = String(b.name ?? '').trim();
    const origin = String(b.origin ?? '').trim();
    const ticketPrice = Number(b.ticketPrice ?? 0);
    if (!name || !origin || Number.isNaN(ticketPrice) || ticketPrice < 0) {
      return res.status(400).json({ error: 'Valid event name, origin, and price are required.' });
    }

    const result = await pool.query(
      `update events set
        name = $1, type = $2, date = $3, time = $4, origin = $5,
        destination = $6, capacity = $7, ticket_price = $8, currency = $9,
        welcome_message = $10, notes = $11
       where id = $12 and user_id = $13
       returning *`,
      [
        name.slice(0, 160),
        b.type === 'single-entry' ? 'single-entry' : 'round-trip',
        String(b.date ?? ''),
        String(b.time ?? ''),
        origin.slice(0, 200),
        String(b.destination ?? '').trim().slice(0, 200),
        b.capacity ? Number(b.capacity) : null,
        ticketPrice,
        (String(b.currency ?? 'TSH').trim() || 'TSH').slice(0, 10),
        String(b.welcomeMessage ?? '').trim().slice(0, 1000),
        b.notes ? String(b.notes).trim().slice(0, 500) : null,
        req.params.id,
        req.userId,
      ]
    );
    if (!result.rowCount) return res.status(404).json({ error: 'Event not found.' });
    return res.json({ event: result.rows[0] });
  } catch (err) {
    console.error('Update event error:', err);
    return res.status(400).json({ error: 'Failed to update event.' });
  }
});

app.delete('/api/events/:id', requireAuth, async (req: AuthedRequest, res) => {
  try {
    await pool.query('delete from events where id = $1 and user_id = $2', [
      req.params.id,
      req.userId,
    ]);
    return res.json({ ok: true });
  } catch {
    return res.status(500).json({ error: 'Failed to delete event.' });
  }
});

app.post('/api/participants', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const b = req.body ?? {};
    const name = String(b.name ?? '').trim();
    if (!name) return res.status(400).json({ error: 'Participant name is required.' });

    const evtCheck = await pool.query('select id from events where id = $1 and user_id = $2', [
      b.eventId,
      req.userId,
    ]);
    if (!evtCheck.rowCount) {
      return res.status(404).json({ error: 'Event not found.' });
    }

    const result = await pool.query(
      `insert into participants
        (id, user_id, event_id, name, phone, seat_or_group, payment_status, amount_paid, qr_token, qr_payload)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       returning *`,
      [
        b.id,
        req.userId,
        b.eventId,
        name.slice(0, 160),
        String(b.phone ?? '').trim().slice(0, 40),
        String(b.seatOrGroup ?? '').trim().slice(0, 60),
        b.paymentStatus === 'unpaid' ? 'unpaid' : 'paid',
        Math.max(0, Number(b.amountPaid ?? 0)),
        String(b.qrToken ?? ''),
        String(b.qrPayload ?? ''),
      ]
    );
    return res.status(201).json({ participant: result.rows[0] });
  } catch (err) {
    console.error('Create participant error:', err);
    return res.status(400).json({ error: 'Failed to register participant.' });
  }
});

app.post('/api/participants/bulk', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const { eventId, items } = req.body ?? {};
    if (!eventId || !Array.isArray(items) || items.length === 0 || items.length > 500) {
      return res.status(400).json({ error: 'Provide between 1 and 500 participants.' });
    }

    const evtCheck = await pool.query('select id from events where id = $1 and user_id = $2', [
      eventId,
      req.userId,
    ]);
    if (!evtCheck.rowCount) {
      return res.status(404).json({ error: 'Event not found.' });
    }

    const inserted = [];
    for (const item of items) {
      const name = String(item?.name ?? '').trim();
      if (!name) continue;
      const result = await pool.query(
        `insert into participants
          (id, user_id, event_id, name, phone, seat_or_group, payment_status, amount_paid, qr_token, qr_payload)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         returning *`,
        [
          item.id,
          req.userId,
          eventId,
          name.slice(0, 160),
          String(item.phone ?? '').trim().slice(0, 40),
          String(item.seatOrGroup ?? '').trim().slice(0, 60),
          item.paymentStatus === 'unpaid' ? 'unpaid' : 'paid',
          Math.max(0, Number(item.amountPaid ?? 0)),
          String(item.qrToken ?? ''),
          String(item.qrPayload ?? ''),
        ]
      );
      inserted.push(result.rows[0]);
    }

    return res.status(201).json({ participants: inserted });
  } catch (err) {
    console.error('Bulk import error:', err);
    return res.status(400).json({ error: 'Bulk import failed. Check CSV formatting.' });
  }
});

app.patch('/api/participants/:id', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const b = req.body ?? {};
    const name = String(b.name ?? '').trim();
    if (!name) return res.status(400).json({ error: 'Participant name is required.' });

    const result = await pool.query(
      `update participants set
        name = $1, phone = $2, seat_or_group = $3, payment_status = $4, amount_paid = $5
       where id = $6 and user_id = $7
       returning *`,
      [
        name.slice(0, 160),
        String(b.phone ?? '').trim().slice(0, 40),
        String(b.seatOrGroup ?? '').trim().slice(0, 60),
        b.paymentStatus === 'unpaid' ? 'unpaid' : 'paid',
        Math.max(0, Number(b.amountPaid ?? 0)),
        req.params.id,
        req.userId,
      ]
    );
    if (!result.rowCount) return res.status(404).json({ error: 'Participant not found.' });
    return res.json({ participant: result.rows[0] });
  } catch {
    return res.status(400).json({ error: 'Failed to update participant.' });
  }
});

app.patch('/api/participants/:id/payment', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const { paymentStatus, amountPaid } = req.body ?? {};
    await pool.query(
      `update participants set payment_status = $1, amount_paid = $2
       where id = $3 and user_id = $4`,
      [
        paymentStatus === 'unpaid' ? 'unpaid' : 'paid',
        Math.max(0, Number(amountPaid ?? 0)),
        req.params.id,
        req.userId,
      ]
    );
    return res.json({ ok: true });
  } catch {
    return res.status(400).json({ error: 'Failed to update payment status.' });
  }
});

app.patch('/api/participants/:id/scan', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const { field, timestamp } = req.body ?? {};
    if (field !== 'departed_at' && field !== 'returned_at') {
      return res.status(400).json({ error: 'Invalid scan field.' });
    }
    const column = field === 'departed_at' ? 'departed_at' : 'returned_at';
    await pool.query(
      `update participants set ${column} = $1 where id = $2 and user_id = $3`,
      [timestamp, req.params.id, req.userId]
    );
    return res.json({ ok: true });
  } catch {
    return res.status(400).json({ error: 'Failed to update scan timestamp.' });
  }
});

app.delete('/api/participants/:id', requireAuth, async (req: AuthedRequest, res) => {
  try {
    await pool.query('delete from participants where id = $1 and user_id = $2', [
      req.params.id,
      req.userId,
    ]);
    return res.json({ ok: true });
  } catch {
    return res.status(500).json({ error: 'Failed to delete participant.' });
  }
});

app.post('/api/scan-logs', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const b = req.body ?? {};
    const validOutcomes = ['verified', 'duplicate', 'unpaid', 'invalid'];
    if (!validOutcomes.includes(b.outcome)) {
      return res.status(400).json({ error: 'Invalid scan outcome.' });
    }

    const result = await pool.query(
      `insert into scan_logs
        (user_id, event_id, participant_id, participant_name, qr_token, mode, outcome, message, timestamp)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       returning *`,
      [
        req.userId,
        b.eventId,
        b.participantId ?? null,
        b.participantName ?? null,
        String(b.qrToken ?? ''),
        b.mode === 'return' ? 'return' : 'departure',
        b.outcome,
        String(b.message ?? '').slice(0, 500),
        b.timestamp || new Date().toISOString(),
      ]
    );
    return res.status(201).json({ log: result.rows[0] });
  } catch {
    return res.status(400).json({ error: 'Failed to save scan log.' });
  }
});

app.delete('/api/scan-logs/event/:eventId', requireAuth, async (req: AuthedRequest, res) => {
  try {
    await pool.query('delete from scan_logs where event_id = $1 and user_id = $2', [
      req.params.eventId,
      req.userId,
    ]);
    return res.json({ ok: true });
  } catch {
    return res.status(500).json({ error: 'Failed to clear logs.' });
  }
});

initDatabase()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`PassFlow API listening on port ${PORT}`);
    });
  })
  .catch((err) => {
    console.error('Failed to initialize database:', err);
    process.exit(1);
  });
