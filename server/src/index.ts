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
      if (!origin || allowedOrigins.includes(origin) || origin.endsWith('.vercel.app')) {
        callback(null, true);
      } else {
        callback(new Error('Not allowed by CORS'));
      }
    },
    credentials: true,
  })
);
app.use(express.json({ limit: '100kb' }));

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 40,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many login attempts. Please wait a few minutes and try again.' },
});

app.get('/health', async (_req, res) => {
  try {
    await pool.query('select 1');
    res.json({ ok: true, db: 'connected' });
  } catch {
    res.status(500).json({ ok: false, db: 'error' });
  }
});

// Public Ticket Lookup (safe fields only; never exposes signing_secret or user_id)
app.get('/api/public/ticket/:token', async (req, res) => {
  try {
    const token = String(req.params.token ?? '').trim().toUpperCase();
    if (!token) {
      return res.status(400).json({ error: 'Ticket code is required.' });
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

    if (!name) return res.status(400).json({ error: 'Please enter your full name.' });
    if (!email || !email.includes('@')) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters long.' });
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
       returning id, name, email, organization`,
      [name, email, organization, passwordHash]
    );

    const user = result.rows[0];
    const token = signAuthToken({ userId: user.id, email: user.email });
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
      'select id, name, email, organization, password_hash from users where email = $1',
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

    const token = signAuthToken({ userId: user.id, email: user.email });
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

app.post('/api/auth/google', authLimiter, async (req, res) => {
  try {
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    const name = String(req.body?.name ?? '').trim() || email.split('@')[0] || 'Google User';

    if (!email || !email.includes('@')) {
      return res.status(400).json({ error: 'Please enter a valid Google email address.' });
    }

    let result = await pool.query(
      'select id, name, email, organization from users where email = $1',
      [email]
    );

    if (!result.rowCount || result.rowCount === 0) {
      const placeholderHash = await bcrypt.hash(`google:${email}:${Date.now()}`, 10);
      result = await pool.query(
        `insert into users (name, email, password_hash)
         values ($1, $2, $3)
         returning id, name, email, organization`,
        [name, email, placeholderHash]
      );
    }

    const user = result.rows[0];
    const token = signAuthToken({ userId: user.id, email: user.email });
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
    const result = await pool.query(
      `insert into events
        (user_id, name, type, date, time, origin, destination, capacity, ticket_price, currency, welcome_message, signing_secret, notes)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
       returning *`,
      [
        req.userId,
        String(b.name ?? '').trim(),
        b.type === 'single-entry' ? 'single-entry' : 'round-trip',
        String(b.date ?? ''),
        String(b.time ?? ''),
        String(b.origin ?? '').trim(),
        String(b.destination ?? '').trim(),
        b.capacity ? Number(b.capacity) : null,
        Number(b.ticketPrice ?? 0),
        String(b.currency ?? 'TSH').trim() || 'TSH',
        String(b.welcomeMessage ?? '').trim(),
        String(b.signingSecret ?? ''),
        b.notes ? String(b.notes).trim() : null,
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
    const result = await pool.query(
      `update events set
        name = $1, type = $2, date = $3, time = $4, origin = $5,
        destination = $6, capacity = $7, ticket_price = $8, currency = $9,
        welcome_message = $10, notes = $11
       where id = $12 and user_id = $13
       returning *`,
      [
        String(b.name ?? '').trim(),
        b.type === 'single-entry' ? 'single-entry' : 'round-trip',
        String(b.date ?? ''),
        String(b.time ?? ''),
        String(b.origin ?? '').trim(),
        String(b.destination ?? '').trim(),
        b.capacity ? Number(b.capacity) : null,
        Number(b.ticketPrice ?? 0),
        String(b.currency ?? 'TSH').trim() || 'TSH',
        String(b.welcomeMessage ?? '').trim(),
        b.notes ? String(b.notes).trim() : null,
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
        String(b.name ?? '').trim(),
        String(b.phone ?? '').trim(),
        String(b.seatOrGroup ?? '').trim(),
        b.paymentStatus === 'unpaid' ? 'unpaid' : 'paid',
        Number(b.amountPaid ?? 0),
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

app.patch('/api/participants/:id/payment', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const { paymentStatus, amountPaid } = req.body ?? {};
    await pool.query(
      `update participants set payment_status = $1, amount_paid = $2
       where id = $3 and user_id = $4`,
      [paymentStatus === 'unpaid' ? 'unpaid' : 'paid', Number(amountPaid ?? 0), req.params.id, req.userId]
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
        String(b.message ?? ''),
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
