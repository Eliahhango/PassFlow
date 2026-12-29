import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import cors from 'cors';
import express, { type NextFunction, type Request, type Response } from 'express';
import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import { requireAuth, signAuthToken, type AuthedRequest } from './auth.js';
import { initDatabase, pool } from './db.js';
import { buildOtpAuthUrl, generateMfaSecret, verifyTotp } from './mfa.js';
import { PostgresRateLimitStore } from './rateLimitStore.js';
import {
  BREACHED_PASSWORD_ERROR,
  BREACH_CHECK_UNAVAILABLE_ERROR,
  isBreachedPassword,
  passwordPolicyError,
} from './security.js';
import { verifyScannedQrInput } from './tickets.js';

const app = express();
const PORT = Number(process.env.PORT || 4000);

const allowedOrigins = (
  process.env.CORS_ORIGIN ||
  'https://passflow.eliflix.space,https://pass-flow-sigma.vercel.app,http://localhost:5173,http://localhost:4173'
)
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

function getClientIp(req: Request): string {
  const vff = req.headers['x-vercel-forwarded-for'];
  if (typeof vff === 'string' && vff.trim()) {
    return vff.split(',')[0].trim();
  }
  const xff = req.headers['x-forwarded-for'];
  const realIp = req.headers['x-real-ip'];
  if (
    typeof realIp === 'string' &&
    realIp.trim() &&
    typeof xff === 'string' &&
    xff.includes(',')
  ) {
    return realIp.trim();
  }
  return req.ip || req.socket.remoteAddress || 'unknown';
}

app.set('trust proxy', 1);
app.use(helmet());
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
      } else {
        callback(null, false);
      }
    },
    credentials: false,
  })
);

app.use('/api', (_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  next();
});

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 600,
  keyGenerator: getClientIp,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests. Please wait a few minutes and try again.' },
  store: new PostgresRateLimitStore('api'),
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  skipSuccessfulRequests: true,
  keyGenerator: getClientIp,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many authentication attempts. Please wait a few minutes and try again.' },
  store: new PostgresRateLimitStore('auth'),
});

const signupLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 10,
  keyGenerator: getClientIp,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many sign-up attempts. Please wait and try again later.' },
  store: new PostgresRateLimitStore('signup'),
});

const forgotPasswordLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  keyGenerator: getClientIp,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many password reset requests. Please wait a few minutes and try again.' },
  store: new PostgresRateLimitStore('forgot'),
});

const changePasswordLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  keyGenerator: getClientIp,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many password change attempts. Please wait a few minutes.' },
  store: new PostgresRateLimitStore('change-password'),
});

const mfaLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  keyGenerator: getClientIp,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many two-factor authentication attempts. Please wait a few minutes.' },
  store: new PostgresRateLimitStore('mfa'),
});

const publicTicketLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 120,
  keyGenerator: getClientIp,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many ticket requests. Please try again shortly.' },
  store: new PostgresRateLimitStore('public-ticket'),
});

app.use('/api', apiLimiter);
app.use(express.json({ limit: '250kb' }));

let dummyHashPromise: Promise<string> | null = null;
function getDummyHash(): Promise<string> {
  if (!dummyHashPromise) {
    dummyHashPromise = bcrypt.hash('passflow-dummy-password-value', 10);
  }
  return dummyHashPromise;
}

async function rejectIfBreached(res: Response, password: string): Promise<boolean> {
  try {
    if (await isBreachedPassword(password)) {
      res.status(400).json({ error: BREACHED_PASSWORD_ERROR });
      return true;
    }
    return false;
  } catch {
    res.status(503).json({ error: BREACH_CHECK_UNAVAILABLE_ERROR });
    return true;
  }
}

const SIGNUP_NEUTRAL_MESSAGE =
  'If this email is available, your account has been created. Please sign in with your details.';

const MAX_LOGIN_FAILURES = 5;
const LOGIN_LOCK_MINUTES = 15;

function loginAttemptKey(email: string, ip: string): string {
  return crypto.createHash('sha256').update(`${email}|${ip}`).digest('hex');
}

let loginFailureWrites = 0;

async function recordLoginFailure(key: string): Promise<void> {
  loginFailureWrites += 1;
  if (loginFailureWrites % 200 === 0) {
    void pool
      .query("delete from login_attempts where updated_at < now() - interval '1 day'")
      .catch(() => undefined);
  }
  await pool.query(
    `insert into login_attempts (key, attempts, locked_until, updated_at)
     values ($1, 1, null, now())
     on conflict (key) do update set
       attempts = case
         when login_attempts.locked_until is not null and login_attempts.locked_until <= now() then 1
         else login_attempts.attempts + 1
       end,
       locked_until = case
         when login_attempts.locked_until is not null and login_attempts.locked_until > now()
           then login_attempts.locked_until
         when (case
           when login_attempts.locked_until is not null and login_attempts.locked_until <= now() then 1
           else login_attempts.attempts + 1
         end) >= $2
           then now() + make_interval(mins => $3)
         else null
       end,
       updated_at = now()`,
    [key, MAX_LOGIN_FAILURES, LOGIN_LOCK_MINUTES]
  );
}

function clampTimestamp(value: unknown, earliest?: string | Date | null): string {
  const now = Date.now();
  const maxFuture = now + 5 * 60 * 1000;
  let t = NaN;
  if (typeof value === 'string' && value.trim()) {
    t = Date.parse(value);
  }
  if (Number.isNaN(t) || t > maxFuture) t = now;
  if (earliest) {
    const earliestMs = earliest instanceof Date ? earliest.getTime() : Date.parse(earliest);
    if (!Number.isNaN(earliestMs) && t < earliestMs) t = earliestMs;
  }
  return new Date(t).toISOString();
}

app.get('/health', async (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    await pool.query('select 1');
    res.json({ ok: true });
  } catch {
    res.status(503).json({ ok: false });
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
app.post('/api/auth/signup', signupLimiter, async (req, res) => {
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
    const policyError = passwordPolicyError(password);
    if (policyError) {
      return res.status(400).json({ error: policyError });
    }
    if (await rejectIfBreached(res, password)) return;

    const passwordHash = await bcrypt.hash(password, 10);
    const existing = await pool.query('select id from users where email = $1', [email]);
    if (!existing.rowCount || existing.rowCount === 0) {
      try {
        await pool.query(
          `insert into users (name, email, organization, password_hash)
           values ($1, $2, $3, $4)`,
          [name, email, organization, passwordHash]
        );
      } catch (err) {
        const code = (err as { code?: string })?.code;
        if (code !== '23505') throw err;
      }
    }
    return res.status(202).json({ ok: true, message: SIGNUP_NEUTRAL_MESSAGE });
  } catch (err) {
    console.error('Signup error:', err);
    return res.status(500).json({ error: 'Could not complete your request. Please try again.' });
  }
});

app.post('/api/auth/login', authLimiter, async (req, res) => {
  try {
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    const password = String(req.body?.password ?? '');

    if (!email || !password) {
      return res.status(400).json({ error: 'Please enter both your email and password.' });
    }

    const attemptKey = loginAttemptKey(email, getClientIp(req));
    const attemptRes = await pool.query(
      'select attempts, locked_until from login_attempts where key = $1',
      [attemptKey]
    );
    if (
      attemptRes.rowCount &&
      attemptRes.rows[0].locked_until &&
      new Date(attemptRes.rows[0].locked_until).getTime() > Date.now()
    ) {
      return res.status(429).json({
        error: 'Too many failed sign-in attempts. Please wait 15 minutes and try again.',
      });
    }

    const result = await pool.query(
      `select id, name, email, organization, password_hash, token_version,
              failed_login_attempts, locked_until, mfa_enabled, mfa_secret, mfa_last_step
       from users where email = $1`,
      [email]
    );

    if (!result.rowCount || result.rowCount === 0) {
      await bcrypt.compare(password, await getDummyHash());
      await recordLoginFailure(attemptKey);
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const user = result.rows[0];
    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) {
      await recordLoginFailure(attemptKey);
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    if (user.mfa_enabled) {
      const totp = String(req.body?.totp ?? '').trim();
      if (!totp) {
        return res.status(401).json({
          error: 'Enter the 6-digit code from your authenticator app.',
          mfaRequired: true,
        });
      }
      const mfaResult = verifyTotp(
        user.mfa_secret ?? '',
        totp,
        user.mfa_last_step != null ? Number(user.mfa_last_step) : null
      );
      if (!mfaResult.valid || mfaResult.step == null) {
        await recordLoginFailure(attemptKey);
        return res.status(401).json({
          error: 'Invalid authentication code. Please try again.',
          mfaRequired: true,
        });
      }
      await pool.query('update users set mfa_last_step = $1 where id = $2', [
        mfaResult.step,
        user.id,
      ]);
    }

    await pool.query('delete from login_attempts where key = $1', [attemptKey]);
    if (Number(user.failed_login_attempts ?? 0) > 0 || user.locked_until) {
      await pool.query(
        'update users set failed_login_attempts = 0, locked_until = null where id = $1',
        [user.id]
      );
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
        mfaEnabled: Boolean(user.mfa_enabled),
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
      iss?: string;
      sub?: string;
      email?: string;
      email_verified?: string | boolean;
      name?: string;
    };

    const validIssuer =
      claims.iss === 'https://accounts.google.com' || claims.iss === 'accounts.google.com';
    const emailVerified = claims.email_verified === 'true' || claims.email_verified === true;
    if (
      claims.aud !== googleClientId ||
      !validIssuer ||
      !claims.sub ||
      !emailVerified ||
      !claims.email
    ) {
      return res.status(401).json({ error: 'Google account verification failed.' });
    }

    const email = claims.email.toLowerCase();
    const name = claims.name?.trim() || email.split('@')[0];

    let result = await pool.query(
      `select id, name, email, organization, token_version, mfa_enabled
       from users where google_sub = $1`,
      [claims.sub]
    );

    if (!result.rowCount || result.rowCount === 0) {
      const byEmail = await pool.query('select id from users where email = $1', [email]);
      if (byEmail.rowCount && byEmail.rowCount > 0) {
        return res.status(409).json({
          error:
            'An account with this email already exists. Please sign in with your email and password.',
        });
      }

      const placeholderHash = await bcrypt.hash(crypto.randomBytes(32).toString('hex'), 10);
      result = await pool.query(
        `insert into users (name, email, password_hash, google_sub)
         values ($1, $2, $3, $4)
         returning id, name, email, organization, token_version, mfa_enabled`,
        [name, email, placeholderHash, claims.sub]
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
        mfaEnabled: Boolean(user.mfa_enabled),
      },
    });
  } catch (err) {
    console.error('Google auth error:', err);
    return res.status(500).json({ error: 'Could not complete Google sign-in.' });
  }
});

app.post('/api/auth/logout', requireAuth, async (req: AuthedRequest, res) => {
  try {
    await pool.query('update users set token_version = token_version + 1 where id = $1', [
      req.userId,
    ]);
    return res.json({ ok: true });
  } catch {
    return res.status(500).json({ error: 'Failed to sign out.' });
  }
});

app.post(
  '/api/auth/change-password',
  requireAuth,
  changePasswordLimiter,
  async (req: AuthedRequest, res) => {
    try {
      const currentPassword = String(req.body?.currentPassword ?? '');
      const newPassword = String(req.body?.newPassword ?? '');

      if (!currentPassword) {
        return res.status(400).json({ error: 'Current password is required.' });
      }
      const policyError = passwordPolicyError(newPassword);
      if (policyError) {
        return res.status(400).json({ error: policyError });
      }
      if (await rejectIfBreached(res, newPassword)) return;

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
      const sameAsCurrent = await bcrypt.compare(newPassword, user.password_hash);
      if (sameAsCurrent) {
        return res.status(400).json({ error: 'New password must be different from your current password.' });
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
  }
);

app.post('/api/auth/forgot-password', forgotPasswordLimiter, async (req, res) => {
  const neutralMessage =
    "If an account exists for that email, we've sent a password reset link.";
  try {
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    if (!email || !email.includes('@') || email.length > 200) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }

    const resendKey = process.env.RESEND_API_KEY;
    const userRes = await pool.query('select id, name, email from users where email = $1', [email]);
    if (resendKey && userRes.rowCount && userRes.rowCount > 0) {
      const user = userRes.rows[0];
      const recentRes = await pool.query(
        "select 1 from password_resets where user_id = $1 and created_at > now() - interval '60 seconds' limit 1",
        [user.id]
      );
      if (recentRes.rowCount && recentRes.rowCount > 0) {
        return res.json({ ok: true, message: neutralMessage });
      }
      const rawToken = crypto.randomBytes(32).toString('hex');
      const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
      const expiresAt = new Date(Date.now() + 30 * 60 * 1000);

      await pool.query('delete from password_resets where user_id = $1 and used_at is null', [
        user.id,
      ]);
      await pool.query(
        'insert into password_resets (user_id, token_hash, expires_at) values ($1, $2, $3)',
        [user.id, tokenHash, expiresAt]
      );

      const appOrigin = (process.env.APP_URL || allowedOrigins[0] || 'https://pass-flow-sigma.vercel.app').replace(
        /\/$/,
        ''
      );
      const resetUrl = `${appOrigin}/reset-password?token=${rawToken}`;

      const fromEmail = process.env.RESEND_FROM_EMAIL || 'PassFlow <no-reply@passflow.app>';
      void fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: fromEmail,
          to: [user.email],
          subject: 'Reset your PassFlow password',
          text: `Hi ${user.name},\n\nUse the link below to reset your PassFlow password (valid for 30 minutes):\n${resetUrl}\n\nIf you did not request this, you can safely ignore this email.`,
        }),
      })
        .then((mailRes) => {
          if (!mailRes.ok) {
            console.error('Reset email dispatch failed with status', mailRes.status);
          }
        })
        .catch(() => console.error('Reset email dispatch failed.'));
    } else if (!resendKey) {
      console.warn('Password reset requested but email delivery is not configured.');
    }

    return res.json({ ok: true, message: neutralMessage });
  } catch (err) {
    console.error('Forgot password error:', err);
    return res.json({ ok: true, message: neutralMessage });
  }
});

app.post('/api/auth/reset-password', authLimiter, async (req, res) => {
  try {
    const rawToken = String(req.body?.token ?? '').trim();
    const newPassword = String(req.body?.newPassword ?? '');

    if (!rawToken) {
      return res.status(400).json({ error: 'Reset token is missing or invalid.' });
    }
    const policyError = passwordPolicyError(newPassword);
    if (policyError) {
      return res.status(400).json({ error: policyError });
    }
    if (await isBreachedPassword(newPassword)) {
      return res.status(400).json({ error: BREACHED_PASSWORD_ERROR });
    }

    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    const resetRes = await pool.query(
      `select pr.id, pr.user_id, u.token_version
       from password_resets pr
       join users u on u.id = pr.user_id
       where pr.token_hash = $1 and pr.used_at is null and pr.expires_at > now()`,
      [tokenHash]
    );

    if (!resetRes.rowCount || resetRes.rowCount === 0) {
      return res.status(400).json({
        error: 'This password reset link is invalid or has expired. Please request a new one.',
      });
    }

    const row = resetRes.rows[0];
    const newHash = await bcrypt.hash(newPassword, 10);
    const nextTv = Number(row.token_version ?? 0) + 1;

    const client = await pool.connect();
    try {
      await client.query('begin');
      await client.query(
        'update users set password_hash = $1, token_version = $2, failed_login_attempts = 0, locked_until = null where id = $3',
        [newHash, nextTv, row.user_id]
      );
      await client.query('update password_resets set used_at = now() where id = $1', [row.id]);
      await client.query('commit');
    } catch (txErr) {
      await client.query('rollback');
      throw txErr;
    } finally {
      client.release();
    }

    return res.json({ ok: true });
  } catch (err) {
    console.error('Reset password error:', err);
    return res.status(500).json({ error: 'Could not reset password. Please try again.' });
  }
});

app.get('/api/auth/me', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const result = await pool.query(
      'select id, name, email, organization, mfa_enabled from users where id = $1',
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
        mfaEnabled: Boolean(user.mfa_enabled),
      },
    });
  } catch {
    return res.status(500).json({ error: 'Failed to load profile.' });
  }
});

app.post('/api/auth/mfa/setup', requireAuth, mfaLimiter, async (req: AuthedRequest, res) => {
  try {
    const password = String(req.body?.password ?? '');
    if (!password) {
      return res.status(400).json({ error: 'Current password is required.' });
    }
    const userRes = await pool.query(
      'select id, email, password_hash, mfa_enabled from users where id = $1',
      [req.userId]
    );
    if (!userRes.rowCount || userRes.rowCount === 0) {
      return res.status(404).json({ error: 'Account not found.' });
    }
    const user = userRes.rows[0];
    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) {
      return res.status(401).json({ error: 'Current password is incorrect.' });
    }
    if (user.mfa_enabled) {
      return res.status(400).json({ error: 'Two-factor authentication is already enabled.' });
    }
    const secret = generateMfaSecret();
    await pool.query('update users set mfa_secret = $1, mfa_last_step = null where id = $2', [
      secret,
      req.userId,
    ]);
    return res.json({ secret, otpauthUrl: buildOtpAuthUrl(user.email, secret) });
  } catch {
    return res.status(500).json({ error: 'Could not start two-factor setup.' });
  }
});

app.post('/api/auth/mfa/enable', requireAuth, mfaLimiter, async (req: AuthedRequest, res) => {
  try {
    const code = String(req.body?.code ?? '').trim();
    const userRes = await pool.query(
      'select mfa_secret, mfa_enabled from users where id = $1',
      [req.userId]
    );
    if (!userRes.rowCount || userRes.rowCount === 0) {
      return res.status(404).json({ error: 'Account not found.' });
    }
    const user = userRes.rows[0];
    if (user.mfa_enabled) {
      return res.status(400).json({ error: 'Two-factor authentication is already enabled.' });
    }
    if (!user.mfa_secret) {
      return res.status(400).json({ error: 'Start two-factor setup before verifying a code.' });
    }
    const verified = verifyTotp(user.mfa_secret, code, null);
    if (!verified.valid || verified.step == null) {
      return res.status(400).json({ error: 'Invalid authentication code. Please try again.' });
    }
    await pool.query(
      'update users set mfa_enabled = true, mfa_last_step = $1 where id = $2',
      [verified.step, req.userId]
    );
    return res.json({ ok: true });
  } catch {
    return res.status(500).json({ error: 'Could not enable two-factor authentication.' });
  }
});

app.post('/api/auth/mfa/disable', requireAuth, mfaLimiter, async (req: AuthedRequest, res) => {
  try {
    const password = String(req.body?.password ?? '');
    const code = String(req.body?.code ?? '').trim();
    if (!password || !code) {
      return res.status(400).json({ error: 'Password and authentication code are required.' });
    }
    const userRes = await pool.query(
      'select password_hash, mfa_secret, mfa_enabled from users where id = $1',
      [req.userId]
    );
    if (!userRes.rowCount || userRes.rowCount === 0) {
      return res.status(404).json({ error: 'Account not found.' });
    }
    const user = userRes.rows[0];
    if (!user.mfa_enabled || !user.mfa_secret) {
      return res.status(400).json({ error: 'Two-factor authentication is not enabled.' });
    }
    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) {
      return res.status(401).json({ error: 'Current password is incorrect.' });
    }
    const verified = verifyTotp(user.mfa_secret, code, null);
    if (!verified.valid) {
      return res.status(400).json({ error: 'Invalid authentication code. Please try again.' });
    }
    await pool.query(
      'update users set mfa_enabled = false, mfa_secret = null, mfa_last_step = null where id = $1',
      [req.userId]
    );
    return res.json({ ok: true });
  } catch {
    return res.status(500).json({ error: 'Could not disable two-factor authentication.' });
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
  const b = req.body ?? {};
  const name = String(b.name ?? '').trim();
  if (!name) return res.status(400).json({ error: 'Participant name is required.' });

  const client = await pool.connect();
  try {
    await client.query('begin');
    const evtCheck = await client.query(
      'select id, capacity from events where id = $1 and user_id = $2 for update',
      [b.eventId, req.userId]
    );
    if (!evtCheck.rowCount) {
      await client.query('rollback');
      return res.status(404).json({ error: 'Event not found.' });
    }
    const capacity = evtCheck.rows[0].capacity;
    if (capacity != null) {
      const countRes = await client.query(
        'select count(*)::int as count from participants where event_id = $1',
        [b.eventId]
      );
      if (countRes.rows[0].count >= capacity) {
        await client.query('rollback');
        return res.status(409).json({ error: 'This event has reached its capacity.' });
      }
    }

    const result = await client.query(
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
    await client.query('commit');
    return res.status(201).json({ participant: result.rows[0] });
  } catch (err) {
    await client.query('rollback').catch(() => {});
    console.error('Create participant error:', err);
    return res.status(400).json({ error: 'Failed to register participant.' });
  } finally {
    client.release();
  }
});

app.post('/api/participants/bulk', requireAuth, async (req: AuthedRequest, res) => {
  const { eventId, items } = req.body ?? {};
  if (!eventId || !Array.isArray(items) || items.length === 0 || items.length > 500) {
    return res.status(400).json({ error: 'Provide between 1 and 500 participants.' });
  }

  const validItems = items.filter((item: { name?: unknown }) => String(item?.name ?? '').trim());
  const client = await pool.connect();
  try {
    await client.query('begin');
    const evtCheck = await client.query(
      'select id, capacity from events where id = $1 and user_id = $2 for update',
      [eventId, req.userId]
    );
    if (!evtCheck.rowCount) {
      await client.query('rollback');
      return res.status(404).json({ error: 'Event not found.' });
    }
    const capacity = evtCheck.rows[0].capacity;
    if (capacity != null) {
      const countRes = await client.query(
        'select count(*)::int as count from participants where event_id = $1',
        [eventId]
      );
      if (countRes.rows[0].count + validItems.length > capacity) {
        await client.query('rollback');
        return res.status(409).json({
          error: `Importing ${validItems.length} participants would exceed this event's capacity of ${capacity}.`,
        });
      }
    }

    const inserted = [];
    for (const item of validItems) {
      const name = String(item?.name ?? '').trim();
      const result = await client.query(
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
    await client.query('commit');
    return res.status(201).json({ participants: inserted });
  } catch (err) {
    await client.query('rollback').catch(() => {});
    console.error('Bulk import error:', err);
    return res.status(400).json({ error: 'Bulk import failed. Check CSV formatting.' });
  } finally {
    client.release();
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
    const result = await pool.query(
      `update participants set payment_status = $1, amount_paid = $2
       where id = $3 and user_id = $4
       returning id`,
      [
        paymentStatus === 'unpaid' ? 'unpaid' : 'paid',
        Math.max(0, Number(amountPaid ?? 0)),
        req.params.id,
        req.userId,
      ]
    );
    if (!result.rowCount) return res.status(404).json({ error: 'Participant not found.' });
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
    const participantRes = await pool.query(
      'select created_at from participants where id = $1 and user_id = $2',
      [req.params.id, req.userId]
    );
    if (!participantRes.rowCount) return res.status(404).json({ error: 'Participant not found.' });
    const cleanTimestamp = clampTimestamp(timestamp, participantRes.rows[0].created_at);
    const result = await pool.query(
      `update participants set ${column} = coalesce(${column}, $1)
       where id = $2 and user_id = $3 returning id`,
      [cleanTimestamp, req.params.id, req.userId]
    );
    if (!result.rowCount) return res.status(404).json({ error: 'Participant not found.' });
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

// Server-authoritative scan verification, duplicate detection, payment gating & logging
app.post('/api/events/:eventId/scan', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const mode = req.body?.mode === 'return' ? 'return' : req.body?.mode === 'departure' ? 'departure' : null;
    const rawInput = String(req.body?.rawInput ?? '');
    if (!mode) {
      return res.status(400).json({ error: 'Scan mode must be departure or return.' });
    }

    const eventRes = await pool.query(
      'select id, name, type, signing_secret from events where id = $1 and user_id = $2',
      [req.params.eventId, req.userId]
    );
    if (!eventRes.rowCount || eventRes.rowCount === 0) {
      return res.status(404).json({ error: 'Event not found.' });
    }
    const event = eventRes.rows[0];
    if (mode === 'return' && event.type !== 'round-trip') {
      return res.status(400).json({ error: 'Return scans are only available for round-trip events.' });
    }

    const now = new Date().toISOString();

    const writeLog = async (fields: {
      participantId: string | null;
      participantName: string | null;
      qrToken: string;
      outcome: 'verified' | 'duplicate' | 'unpaid' | 'invalid';
      message: string;
    }) => {
      const r = await pool.query(
        `insert into scan_logs
          (user_id, event_id, participant_id, participant_name, qr_token, mode, outcome, message, timestamp)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         returning *`,
        [
          req.userId,
          event.id,
          fields.participantId,
          fields.participantName,
          fields.qrToken,
          mode,
          fields.outcome,
          fields.message,
          now,
        ]
      );
      return r.rows[0];
    };

    const verification = verifyScannedQrInput(rawInput, event.signing_secret ?? '');
    if (!verification.valid) {
      const token = verification.token || 'INVALID';
      const message = `Blocked fake or edited pass — ${verification.reason}`;
      const log = await writeLog({
        participantId: null,
        participantName: null,
        qrToken: token.slice(0, 120),
        outcome: 'invalid',
        message,
      });
      return res.json({
        outcome: 'invalid',
        kind: 'fake',
        token,
        mode,
        timestamp: now,
        message,
        reason: verification.reason,
        participant: null,
        firstScanAt: null,
        log,
      });
    }

    const normalizedToken = verification.token.toUpperCase();
    const matchRes = await pool.query(
      `select * from participants
       where event_id = $1 and user_id = $2 and upper(qr_token) = $3
       limit 1`,
      [event.id, req.userId, normalizedToken]
    );

    if (!matchRes.rowCount || matchRes.rowCount === 0) {
      const message = 'Ticket not found for this trip';
      const log = await writeLog({
        participantId: null,
        participantName: null,
        qrToken: normalizedToken.slice(0, 120),
        outcome: 'invalid',
        message,
      });
      return res.json({
        outcome: 'invalid',
        kind: 'not_found',
        token: normalizedToken,
        mode,
        timestamp: now,
        message,
        reason: null,
        participant: null,
        firstScanAt: null,
        log,
      });
    }

    const match = matchRes.rows[0];

    if (match.payment_status !== 'paid') {
      const message = 'Blocked — payment not completed';
      const log = await writeLog({
        participantId: match.id,
        participantName: match.name,
        qrToken: match.qr_token,
        outcome: 'unpaid',
        message,
      });
      return res.json({
        outcome: 'unpaid',
        kind: 'unpaid',
        token: match.qr_token,
        mode,
        timestamp: now,
        message,
        reason: null,
        participant: match,
        firstScanAt: null,
        log,
      });
    }

    const column = mode === 'departure' ? 'departed_at' : 'returned_at';
    const updated = await pool.query(
      `update participants
       set ${column} = $1
       where id = $2 and user_id = $3 and event_id = $4
         and payment_status = 'paid' and ${column} is null
       returning *`,
      [now, match.id, req.userId, event.id]
    );

    if (updated.rowCount && updated.rowCount > 0) {
      const row = updated.rows[0];
      const message =
        mode === 'departure'
          ? `Departure verified${row.seat_or_group ? ` (${row.seat_or_group})` : ''}`
          : row.departed_at
            ? 'Return journey verified'
            : 'Return verified (no prior departure scan)';
      const log = await writeLog({
        participantId: row.id,
        participantName: row.name,
        qrToken: row.qr_token,
        outcome: 'verified',
        message,
      });
      return res.json({
        outcome: 'verified',
        kind: 'verified',
        token: row.qr_token,
        mode,
        timestamp: now,
        message,
        reason: null,
        participant: row,
        firstScanAt: null,
        log,
      });
    }

    const refreshedRes = await pool.query(
      'select * from participants where id = $1 and user_id = $2',
      [match.id, req.userId]
    );
    const current = refreshedRes.rows[0] ?? match;

    if (current.payment_status !== 'paid') {
      const message = 'Blocked — payment not completed';
      const log = await writeLog({
        participantId: current.id,
        participantName: current.name,
        qrToken: current.qr_token,
        outcome: 'unpaid',
        message,
      });
      return res.json({
        outcome: 'unpaid',
        kind: 'unpaid',
        token: current.qr_token,
        mode,
        timestamp: now,
        message,
        reason: null,
        participant: current,
        firstScanAt: null,
        log,
      });
    }

    const firstScanAt: string | null =
      mode === 'departure' ? current.departed_at : current.returned_at;
    const message =
      mode === 'departure'
        ? `Reused ticket — ${current.name} already scanned`
        : `Reused return ticket — ${current.name} already scanned`;
    const log = await writeLog({
      participantId: current.id,
      participantName: current.name,
      qrToken: current.qr_token,
      outcome: 'duplicate',
      message,
    });
    return res.json({
      outcome: 'duplicate',
      kind: 'duplicate',
      token: current.qr_token,
      mode,
      timestamp: now,
      message,
      reason: null,
      participant: current,
      firstScanAt,
      log,
    });
  } catch (err) {
    console.error('Scan processing error:', err);
    return res.status(500).json({ error: 'Could not process this scan. Please try again.' });
  }
});

app.post('/api/scan-logs', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const b = req.body ?? {};
    const validOutcomes = ['verified', 'duplicate', 'unpaid', 'invalid'];
    if (!validOutcomes.includes(b.outcome)) {
      return res.status(400).json({ error: 'Invalid scan outcome.' });
    }

    const evtCheck = await pool.query(
      'select id, created_at from events where id = $1 and user_id = $2',
      [b.eventId, req.userId]
    );
    if (!evtCheck.rowCount) {
      return res.status(404).json({ error: 'Event not found.' });
    }

    let participantId: string | null = null;
    if (b.participantId != null) {
      const partCheck = await pool.query(
        'select id from participants where id = $1 and user_id = $2 and event_id = $3',
        [b.participantId, req.userId, b.eventId]
      );
      if (!partCheck.rowCount) {
        return res.status(400).json({ error: 'Participant does not belong to this event.' });
      }
      participantId = partCheck.rows[0].id;
    }

    const timestamp = clampTimestamp(b.timestamp, evtCheck.rows[0].created_at);
    const result = await pool.query(
      `insert into scan_logs
        (user_id, event_id, participant_id, participant_name, qr_token, mode, outcome, message, timestamp)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       returning *`,
      [
        req.userId,
        b.eventId,
        participantId,
        b.participantName == null ? null : String(b.participantName).slice(0, 160),
        String(b.qrToken ?? '').slice(0, 120),
        b.mode === 'return' ? 'return' : 'departure',
        b.outcome,
        String(b.message ?? '').slice(0, 500),
        timestamp,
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

function normalizePersonNameServer(raw: string): string {
  const collapsed = raw.trim().replace(/^\d+[.)]\s*/, '').replace(/^[-*•]\s*/, '').replace(/\s+/g, ' ');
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

function parseNamesFallback(text: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of text.split(/[\r\n,;]+|\s+and\s+/i)) {
    const clean = normalizePersonNameServer(part);
    if (!clean || clean.length > 160) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
  }
  return out.slice(0, 100);
}

app.post('/api/ai/parse-names', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const text = String(req.body?.text ?? '').trim();
    if (!text) {
      return res.status(400).json({ error: 'Please enter at least one name.' });
    }
    if (text.length > 4000) {
      return res.status(400).json({ error: 'Text is too long (max 4000 characters).' });
    }

    const apiKey = process.env.OPENROUTER_API_KEY?.trim();
    if (!apiKey) {
      return res.json({ names: parseNamesFallback(text), source: 'local' });
    }

    try {
      const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        signal: AbortSignal.timeout(8000),
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
          'HTTP-Referer': 'https://passflow.eliflix.space',
          'X-Title': 'PassFlow',
        },
        body: JSON.stringify({
          model: 'openrouter/free',
          temperature: 0,
          messages: [
            {
              role: 'system',
              content:
                'Extract all person names from the input text. Normalize each name to clean Title Case (e.g., "amina   hassan" -> "Amina Hassan", "john o\'connor" -> "John O\'Connor"). Remove numbering, bullets, extra spaces, and filler words like "and". Respond ONLY with a valid JSON array of strings, nothing else.',
            },
            {
              role: 'user',
              content: text,
            },
          ],
        }),
      });

      if (!response.ok) {
        return res.json({ names: parseNamesFallback(text), source: 'local' });
      }

      const payload = (await response.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const rawContent = payload.choices?.[0]?.message?.content?.trim() || '';
      const jsonMatch = /\[[\s\S]*\]/.exec(rawContent);
      if (!jsonMatch) {
        return res.json({ names: parseNamesFallback(text), source: 'local' });
      }

      const parsed = JSON.parse(jsonMatch[0]);
      if (!Array.isArray(parsed)) {
        return res.json({ names: parseNamesFallback(text), source: 'local' });
      }

      const seen = new Set<string>();
      const names: string[] = [];
      for (const item of parsed) {
        if (typeof item !== 'string') continue;
        const clean = normalizePersonNameServer(item);
        if (!clean || clean.length > 160) continue;
        const key = clean.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        names.push(clean);
      }

      if (names.length === 0) {
        return res.json({ names: parseNamesFallback(text), source: 'local' });
      }

      return res.json({ names: names.slice(0, 100), source: 'openrouter' });
    } catch {
      return res.json({ names: parseNamesFallback(text), source: 'local' });
    }
  } catch {
    return res.status(400).json({ error: 'Could not process names.' });
  }
});

interface AssistContext {
  view?: string;
  eventName?: string;
  eventType?: string;
  participantCount?: number;
  unpaidCount?: number;
  boardedCount?: number;
  returnedCount?: number;
}

function extractNumberedOrListedNames(text: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const m = /^(?:\d+[.)]\s+|[-*•]\s+)(.+)$/.exec(line);
    if (!m) continue;
    // Normalize dots between initials like "Abdulrazaq.B.Faraji" -> "Abdulrazaq B. Faraji"
    const spaced = m[1].replace(/\.([A-Za-z])/g, '. $1').replace(/([A-Za-z])\./g, '$1. ');
    const clean = normalizePersonNameServer(spaced);
    if (!clean || clean.length > 160) continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(clean);
    }
  }
  return out.slice(0, 200);
}

function extractEventFromConversation(
  history: Array<{ role: 'user' | 'assistant'; content: string }>,
  currentMessage: string
): {
  isCreatingEvent: boolean;
  proposedAction: AssistantProposedEventAction | null;
  missingPrompt?: string;
} {
  const userTexts = [
    ...history.filter((m) => m.role === 'user').map((m) => m.content),
    currentMessage,
  ];
  const combined = userTexts.join('\n');
  const lower = combined.toLowerCase();

  const wantsEvent =
    /\b(create|make|set\s*up|add|new|organize|organise|start|plan)\b[\s\S]{0,40}\b(event|trip|journey|tour|tout|bus)\b/i.test(
      combined
    ) ||
    (/\bname\s+(?:is|:)\s*/i.test(combined) && /\bfrom\s+.+?\s+to\s+/i.test(combined));

  if (!wantsEvent) {
    return { isCreatingEvent: false, proposedAction: null };
  }

  let origin = '';
  let destination = '';
  const routeMatch =
    /\bfrom\s+([A-Za-z0-9\s.'-]{1,60}?)\s+to\s+([A-Za-z0-9\s.'-]{1,60}?)(?=\s+(?:on|at|date|time|price|ticket|capacity|total|here|with|for|tomorrow|tommorow|today|\d)\b|[,\n.;]|$)/i.exec(
      combined
    );
  if (routeMatch) {
    origin = normalizePersonNameServer(routeMatch[1]).slice(0, 200);
    destination = normalizePersonNameServer(routeMatch[2]).slice(0, 200);
  } else {
    const originMatch = /(?:origin|departure(?:\s+point)?|venue|from)\s*(?:is|:|=)\s*([^,\n.;]+)/i.exec(
      combined
    );
    if (originMatch) origin = normalizePersonNameServer(originMatch[1]).slice(0, 200);
    const destMatch = /(?:destination|to)\s*(?:is|:|=)\s*([^,\n.;]+)/i.exec(combined);
    if (destMatch) destination = normalizePersonNameServer(destMatch[1]).slice(0, 200);
  }

  let name = '';
  const nameMatch =
    /(?:event\s+name|trip\s+name|name)\s*(?:is|:|=)\s*["']?([^,\n.;]+)["']?/i.exec(combined) ||
    /(?:called|named|titled)\s+["']?([^,\n.;]+)["']?/i.exec(combined) ||
    /\babout\s+([A-Za-z0-9\s&'-]{3,60}?)(?=\s+(?:total|totakl|capacity|people|from|on|at|for|with|but|tomorrow|tommorow|today|\d)\b|[,\n.;]|$)/i.exec(
      combined
    );
  if (nameMatch) {
    name = normalizePersonNameServer(nameMatch[1]).slice(0, 160);
  } else if (origin && destination) {
    name = `${origin} to ${destination}`;
  } else if (origin) {
    name = `${origin} Event`;
  }

  if (!name || !origin) {
    const missing: string[] = [];
    if (!name) missing.push('the **event name**');
    if (!origin) missing.push('the **departure point / venue** (and destination if round-trip)');
    return {
      isCreatingEvent: true,
      proposedAction: null,
      missingPrompt: `I'd be happy to set that up for you! Could you share ${missing.join(' and ')}? You can also include the date, time, and ticket price (defaults to 3,000 TSH if you'd like).`,
    };
  }

  const eventType: 'round-trip' | 'single-entry' =
    /\bsingle[\s-]?entry\b|\bone[\s-]?way\b/i.test(lower) ? 'single-entry' : 'round-trip';

  const dateMatch = /\b(\d{4}-\d{2}-\d{2})\b/.exec(combined);
  let date = new Date().toISOString().slice(0, 10);
  if (dateMatch) {
    date = dateMatch[1];
  } else if (/\b(tomorrow|tommorow|kesho)\b/i.test(lower)) {
    const tmr = new Date(Date.now() + 24 * 60 * 60 * 1000);
    date = tmr.toISOString().slice(0, 10);
  }

  const timeMatch = /\b(\d{1,2}):(\d{2})\b/.exec(combined);
  const time = timeMatch
    ? `${timeMatch[1].padStart(2, '0')}:${timeMatch[2]}`
    : '08:00';

  const priceMatch =
    /(?:ticket\s*price|price|cost|fee|amount)\s*(?:is|of|:|=)?\s*(\d[\d,]*)\s*(TSH|KES|USD|EUR|GBP)?/i.exec(
      combined
    ) || /\b(\d[\d,]*)\s*(TSH|KES|USD|EUR|GBP)\b/i.exec(combined);
  const ticketPrice = priceMatch ? Number(priceMatch[1].replace(/,/g, '')) : 3000;
  const currency = priceMatch?.[2] ? priceMatch[2].toUpperCase() : 'TSH';

  const capMatch =
    /\b(?:capacity|total\s+people|totakl\s+people|max\s+people)\s*(?:is|of|:|=)?\s*(\d+)\b/i.exec(
      combined
    ) || /\b(\d+)\s+people\b/i.exec(combined);
  const capacity = capMatch ? Number(capMatch[1]) : null;

  const initialTravelers = extractNumberedOrListedNames(combined);

  return {
    isCreatingEvent: true,
    proposedAction: {
      type: 'create_event',
      event: {
        name,
        eventType,
        date,
        time,
        origin,
        destination: eventType === 'round-trip' ? destination : '',
        capacity: capacity && capacity > 0 ? capacity : null,
        ticketPrice: Number.isFinite(ticketPrice) && ticketPrice >= 0 ? ticketPrice : 3000,
        currency,
        welcomeMessage:
          'Welcome aboard! Please arrive 20 minutes early with your digital QR pass ready.',
        ...(initialTravelers.length > 0 ? { initialTravelers } : {}),
      },
    },
  };
}

function extractTravelersFromConversation(
  history: Array<{ role: 'user' | 'assistant'; content: string }>,
  currentMessage: string,
  ctx: AssistContext
): {
  handled: boolean;
  reply?: string;
  proposedAction?: AssistantProposedAction | null;
} {
  const recentText = history.slice(-4).map((m) => m.content).join('\n');
  const hasAttachment = /\[Attached file:/i.test(currentMessage);
  const inAddFlow =
    hasAttachment ||
    /\b(add\s+travelers?|one\s+name|two\s+names?|three\s+names?|paste\s+as\s+many|names?\s+per\s+person)\b/i.test(
      recentText
    ) ||
    /\b(add|register|import)\b[\s\S]{0,30}\b(travelers?|passengers?|participants?|names?|people)\b/i.test(
      currentMessage
    );

  if (!inAddFlow) {
    return { handled: false };
  }

  const combinedHistory = [...history.map((m) => m.content), currentMessage].join('\n');
  const wordsPerPerson = /\b(two|2)\s+names?\b/i.test(combinedHistory)
    ? 2
    : /\b(one|1|single)\s+name\b/i.test(combinedHistory)
      ? 1
      : /\b(three|3)\s+names?\b/i.test(combinedHistory)
        ? 3
        : null;

  const trimmed = currentMessage.trim();
  const isOnlyPreference =
    /^(one|two|three|1|2|3|single|full)?\s*(names?)?\s*(per\s*(each|person)|each)?[\s!.,?]*$/i.test(
      trimmed
    ) ||
    /^(yes|yeah|sure|ok|okay|let'?s\s+do\s+it)[\s!.,?]*$/i.test(trimmed);

  if (isOnlyPreference) {
    const modeLabel =
      wordsPerPerson === 2
        ? '**two names per person**'
        : wordsPerPerson === 1
          ? '**one name per person**'
          : wordsPerPerson === 3
            ? '**three names per person**'
            : 'your preferred format';
    const eventPart = ctx.eventName ? ` for **${ctx.eventName}**` : '';
    return {
      handled: true,
      reply: `Got it — ${modeLabel}${eventPart}! Paste as many names as you have (separated by commas, new lines, or spaces), and let me know if they should be marked **Paid** or **Unpaid**.`,
      proposedAction: null,
    };
  }

  // Strip attached file header and leading instruction words if any
  const withoutAttachmentHeader = trimmed
    .replace(/\[Attached file:[^\]]+\]\s*/gi, '\n')
    .trim();
  const cleanedInput = withoutAttachmentHeader
    .replace(/^(here\s+(?:are|is)\s+(?:the\s+)?names?:?|add\s+(?:these\s+)?(?:names?|participants?|travelers?)(?:\s+from\s+file)?:?)\s*/i, '')
    .replace(/\b(mark\s+(?:all\s+)?as\s+(?:paid|unpaid)|paid|unpaid)\b/gi, '')
    .trim();

  const paymentStatus: 'paid' | 'unpaid' = /\bunpaid\b/i.test(trimmed) ? 'unpaid' : 'paid';

  let rawNames: string[] = [];
  if (/[\r\n]/.test(cleanedInput)) {
    for (const line of cleanedInput.split(/\r?\n/)) {
      const l = line.trim();
      if (!l) continue;
      // Skip common spreadsheet/PDF table header rows
      if (/^(full\s*)?name(\s*,|\s*$)/i.test(l) || /^no\.?\s*[,|]/i.test(l)) continue;
      if (l.includes(',')) {
        const cols = l.split(',').map((c) => c.trim()).filter(Boolean);
        // If row looks like "Name, Phone/Seat/Status", take first column; otherwise split all columns as names
        if (cols.length >= 2 && (/^\+?\d{6,}/.test(cols[1]) || /^(seat|paid|unpaid|\d+$)/i.test(cols[1]))) {
          rawNames.push(cols[0]);
        } else {
          rawNames.push(...cols);
        }
      } else {
        rawNames.push(l);
      }
    }
  } else if (/[,;]/.test(cleanedInput)) {
    rawNames = cleanedInput.split(/[,;]+|\s+and\s+/i);
  } else if (wordsPerPerson && wordsPerPerson >= 1) {
    const words = cleanedInput.split(/\s+/).filter(Boolean);
    if (words.length >= wordsPerPerson) {
      for (let i = 0; i < words.length; i += wordsPerPerson) {
        rawNames.push(words.slice(i, i + wordsPerPerson).join(' '));
      }
    }
  } else {
    const words = cleanedInput.split(/\s+/).filter(Boolean);
    if (words.length >= 2) {
      rawNames = [cleanedInput];
    }
  }

  const seen = new Set<string>();
  const names: string[] = [];
  for (const r of rawNames) {
    const clean = normalizePersonNameServer(r);
    if (!clean || clean.length > 160) continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      names.push(clean);
    }
  }

  if (names.length === 0) {
    return {
      handled: true,
      reply:
        'I am ready whenever you are! Will you send **one name per person** or **two names per person**, and please paste the names you want to add.',
      proposedAction: null,
    };
  }

  const eventLabel = ctx.eventName || 'your active event';
  return {
    handled: true,
    reply: `I normalized **${names.length} ${names.length === 1 ? 'traveler' : 'travelers'}** for **${eventLabel}**. Review the names below and confirm to generate their unique QR passes:`,
    proposedAction: {
      type: 'add_participants',
      eventName: eventLabel,
      names: names.slice(0, 200),
      paymentStatus,
    },
  };
}

function localPassFlowHint(
  message: string,
  ctx: AssistContext,
  history: Array<{ role: 'user' | 'assistant'; content: string }> = []
): { reply: string; proposedAction: AssistantProposedAction | null } {
  const q = message.toLowerCase().trim();

  if (/^(hi|hello|hey|habari|mambo|salam|good\s+(morning|afternoon|evening))[\s!.,?]*$/i.test(q)) {
    const eventPart = ctx.eventName ? `**${ctx.eventName}**` : 'your event or trip';
    return {
      reply: `Hi! I'm here to help you run ${eventPart} smoothly. What are you working on right now — setting up an event, adding travelers, sharing ticket links, or scanning passes at the gate?`,
      proposedAction: null,
    };
  }

  if (/^(thanks|thank you|asante|ok|okay|cool|got it|great|nice)[\s!.,?]*$/i.test(q)) {
    return {
      reply:
        "You're welcome! Let me know what you'd like to tackle next, or ask if anything comes up while managing your event.",
      proposedAction: null,
    };
  }

  const travelerExtraction = extractTravelersFromConversation(history, message, ctx);
  if (travelerExtraction.handled && travelerExtraction.reply) {
    return {
      reply: travelerExtraction.reply,
      proposedAction: travelerExtraction.proposedAction ?? null,
    };
  }

  const eventExtraction = extractEventFromConversation(history, message);
  if (eventExtraction.isCreatingEvent) {
    if (eventExtraction.proposedAction) {
      const ev = eventExtraction.proposedAction.event;
      const routeText = ev.destination ? `${ev.origin} → ${ev.destination}` : ev.origin;
      const capText = ev.capacity ? `, capacity **${ev.capacity}**` : '';
      const travelersNote =
        ev.initialTravelers && ev.initialTravelers.length > 0
          ? ` I also extracted **${ev.initialTravelers.length} travelers** from your list.`
          : '';
      return {
        reply: `I have all the details ready for **${ev.name}** (${routeText} on **${ev.date}** at **${ev.time}**${capText}, **${ev.currency} ${ev.ticketPrice.toLocaleString()}**).${travelersNote} Would you like me to create and set up this event for you now?`,
        proposedAction: eventExtraction.proposedAction,
      };
    }
    return {
      reply: eventExtraction.missingPrompt || 'Tell me the event name and departure point so I can set it up for you.',
      proposedAction: null,
    };
  }

  if (q.includes('camera') || (q.includes('scan') && q.includes('not working'))) {
    return {
      reply:
        'If the camera is not opening, make sure your browser has camera permission enabled and you are on HTTPS (`passflow.eliflix.space`). While we sort that out, you can also type or paste any `PF-...` ticket code in the manual check-in box right below the scanner. Are you testing on a phone or a laptop?',
      proposedAction: null,
    };
  }
  if (q.includes('duplicate') || q.includes('already')) {
    return {
      reply:
        'A **Duplicate** alert means that ticket was already scanned on the current leg (Departure or Return), and PassFlow shows who scanned it and when. Is this someone trying to reuse a screenshot, or are they boarding the return trip?',
      proposedAction: null,
    };
  }
  if (q.includes('unpaid') || q.includes('payment')) {
    return {
      reply:
        'Unpaid tickets are blocked at the gate automatically. Open **People**, find the traveler, click **Edit** (or toggle **Paid**), and save — their existing QR pass will work right away. Would you like to update one person or a whole group?',
      proposedAction: null,
    };
  }
  if (q.includes('share') || q.includes('link')) {
    return {
      reply:
        'Open **People**, find the traveler, and click **Share Link** (or open **QR Pass** and copy the link) to send via WhatsApp or SMS — travelers open it directly with no login or app install needed. Are you sharing links one by one or preparing a group trip?',
      proposedAction: null,
    };
  }
  if (q.includes('return') || q.includes('missing') || q.includes('back')) {
    return {
      reply:
        'For **Round-Trip** events, open **Scanner** and switch the top toggle from **Departure** to **Return Leg** before heading back. Anyone who boarded earlier but has not scanned back in appears under **Not Yet Returned**. Are you getting ready for the return trip now?',
      proposedAction: null,
    };
  }
  if (q.includes('name') || q.includes('multiple') || q.includes('csv') || q.includes('bulk')) {
    return {
      reply:
        'Under **People** → **Register Traveler**, switch to **Multiple Names** to type or paste names (AI Auto-Add normalizes them automatically), or use **Import CSV** (`Name, Phone, Seat, Paid/Unpaid`). How many travelers are you adding today?',
      proposedAction: null,
    };
  }
  if (q.includes('fake') || q.includes('tamper') || q.includes('invalid') || q.includes('signature')) {
    return {
      reply:
        'Every PassFlow QR code is signed with your event secret. An **Invalid Signature** alert means the QR was altered, belongs to another event, or is not a genuine PassFlow pass. Did this happen on a specific traveler’s ticket?',
      proposedAction: null,
    };
  }

  const eventLabel = ctx.eventName ? ` for **${ctx.eventName}**` : '';
  return {
    reply: `I'd be glad to help${eventLabel}! Tell me a bit more about what you want to do — for example, are you setting up an event, registering travelers, sharing ticket links, or scanning passes at the gate?`,
    proposedAction: null,
  };
}

interface AssistantProposedEventAction {
  type: 'create_event';
  event: {
    name: string;
    eventType: 'round-trip' | 'single-entry';
    date: string;
    time: string;
    origin: string;
    destination: string;
    capacity: number | null;
    ticketPrice: number;
    currency: string;
    welcomeMessage: string;
    initialTravelers?: string[];
  };
}

interface AssistantProposedParticipantsAction {
  type: 'add_participants';
  eventName: string;
  names: string[];
  paymentStatus: 'paid' | 'unpaid';
}

type AssistantProposedAction =
  | AssistantProposedEventAction
  | AssistantProposedParticipantsAction;

function extractProposedEventFromReply(
  rawReply: string,
  ctx?: AssistContext
): {
  cleanReply: string;
  proposedAction: AssistantProposedAction | null;
} {
  const blockRegex = /```(?:json)?\s*(\{[\s\S]*?(?:"proposedEvent"|"proposedParticipants")[\s\S]*?\})\s*```/i;
  const match = blockRegex.exec(rawReply);
  if (!match) {
    return { cleanReply: rawReply.trim(), proposedAction: null };
  }
  const cleanReply = rawReply.replace(blockRegex, '').trim();
  try {
    const parsed = JSON.parse(match[1]) as {
      proposedEvent?: Record<string, unknown>;
      proposedParticipants?: {
        names?: unknown[];
        paymentStatus?: unknown;
      };
    };

    if (parsed?.proposedParticipants && Array.isArray(parsed.proposedParticipants.names)) {
      const seen = new Set<string>();
      const names: string[] = [];
      for (const raw of parsed.proposedParticipants.names) {
        if (typeof raw !== 'string') continue;
        const clean = normalizePersonNameServer(raw);
        if (!clean || clean.length > 160) continue;
        const key = clean.toLowerCase();
        if (!seen.has(key)) {
          seen.add(key);
          names.push(clean);
        }
      }
      if (names.length > 0) {
        return {
          cleanReply,
          proposedAction: {
            type: 'add_participants',
            eventName: ctx?.eventName || 'Active Event',
            names: names.slice(0, 200),
            paymentStatus:
              parsed.proposedParticipants.paymentStatus === 'unpaid' ? 'unpaid' : 'paid',
          },
        };
      }
    }

    const ev = parsed?.proposedEvent;
    if (!ev || typeof ev !== 'object') {
      return { cleanReply, proposedAction: null };
    }
    const name = String(ev.name ?? '').trim().slice(0, 160);
    const origin = String(ev.origin ?? '').trim().slice(0, 200);
    if (!name || !origin) {
      return { cleanReply, proposedAction: null };
    }
    const eventType = ev.eventType === 'single-entry' ? 'single-entry' : 'round-trip';
    const today = new Date().toISOString().slice(0, 10);
    const date = /^\d{4}-\d{2}-\d{2}$/.test(String(ev.date ?? ''))
      ? String(ev.date)
      : today;
    const time = /^\d{2}:\d{2}$/.test(String(ev.time ?? '')) ? String(ev.time) : '08:00';
    const destination =
      eventType === 'round-trip' ? String(ev.destination ?? '').trim().slice(0, 200) : '';
    const capNum = Number(ev.capacity);
    const capacity = Number.isFinite(capNum) && capNum > 0 ? Math.floor(capNum) : null;
    const priceNum = Number(ev.ticketPrice);
    const ticketPrice = Number.isFinite(priceNum) && priceNum >= 0 ? priceNum : 3000;
    const currency = String(ev.currency ?? 'TSH').trim().toUpperCase().slice(0, 10) || 'TSH';
    const welcomeMessage =
      String(ev.welcomeMessage ?? '').trim().slice(0, 1000) ||
      'Welcome aboard! Please arrive 20 minutes early with your digital QR pass ready.';

    return {
      cleanReply,
      proposedAction: {
        type: 'create_event',
        event: {
          name,
          eventType,
          date,
          time,
          origin,
          destination,
          capacity,
          ticketPrice,
          currency,
          welcomeMessage,
        },
      },
    };
  } catch {
    return { cleanReply, proposedAction: null };
  }
}

app.post('/api/ai/assist', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const message = String(req.body?.message ?? '').trim();
    if (!message) {
      return res.status(400).json({ error: 'Please enter a question.' });
    }
    if (message.length > 1500) {
      return res.status(400).json({ error: 'Question is too long (max 1500 characters).' });
    }

    const ctx: AssistContext =
      req.body?.context && typeof req.body.context === 'object' ? req.body.context : {};
    const historyRaw = Array.isArray(req.body?.history) ? req.body.history : [];
    const history = historyRaw
      .slice(-6)
      .filter(
        (m: unknown): m is { role: 'user' | 'assistant'; content: string } =>
          Boolean(m) &&
          typeof m === 'object' &&
          ((m as { role?: string }).role === 'user' ||
            (m as { role?: string }).role === 'assistant') &&
          typeof (m as { content?: unknown }).content === 'string'
      )
      .map((m: { role: 'user' | 'assistant'; content: string }) => ({
        role: m.role,
        content: m.content.slice(0, 600),
      }));

    const apiKey = process.env.OPENROUTER_API_KEY?.trim();
    if (!apiKey) {
      const fb = localPassFlowHint(message, ctx, history);
      return res.json({ reply: fb.reply, source: 'local', proposedAction: fb.proposedAction });
    }

    const contextSummary = [
      `Current screen: ${ctx.view || 'overview'}`,
      ctx.eventName ? `Active event: ${ctx.eventName} (${ctx.eventType || 'event'})` : 'No active event selected',
      typeof ctx.participantCount === 'number' ? `Registered: ${ctx.participantCount}` : null,
      typeof ctx.unpaidCount === 'number' ? `Unpaid: ${ctx.unpaidCount}` : null,
      typeof ctx.boardedCount === 'number' ? `Boarded: ${ctx.boardedCount}` : null,
      typeof ctx.returnedCount === 'number' ? `Returned: ${ctx.returnedCount}` : null,
    ]
      .filter(Boolean)
      .join(' | ');

    try {
      const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        signal: AbortSignal.timeout(10000),
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
          'HTTP-Referer': 'https://passflow.eliflix.space',
          'X-Title': 'PassFlow',
        },
        body: JSON.stringify({
          model: 'openrouter/free',
          temperature: 0.3,
          max_tokens: 280,
          messages: [
            {
              role: 'system',
              content: `You are PassFlow Guide, a friendly, agentic AI assistant for event planners.
Unlike a static FAQ bot, you chat naturally with the organizer to understand what they want to do, gather any missing details, and offer to set it up for them.
- If the user greets you or sends a broad message, greet them warmly and ask what they are organizing or need help with.
- If the user wants to create/set up an event or trip:
  1. Check what details are still missing: Event Name, Type (round-trip or single-entry), Departure Point/Venue (origin), Destination (if round-trip), Date (YYYY-MM-DD, today is ${new Date().toISOString().slice(0, 10)}), Time (HH:MM, default 08:00), Ticket Price & Currency (default 3000 TSH), and optional Capacity.
  2. If key details (like Event Name or Departure/Venue) are missing, ask 1-2 short, friendly questions to collect them.
  3. Once you have enough details (at least Name and Origin/Venue, using sensible defaults for date/time/currency if they didn't specify), summarize the event details clearly and ask: "Would you like me to create and set up this event for you now?" AND append a JSON code block at the very end in this exact format:
\`\`\`json
{"proposedEvent":{"name":"...","eventType":"round-trip","date":"YYYY-MM-DD","time":"08:00","origin":"...","destination":"...","capacity":null,"ticketPrice":3000,"currency":"TSH","welcomeMessage":"Welcome aboard! Please arrive 20 minutes early with your digital QR pass ready."}}
\`\`\`
- For general questions (scanner, duplicates, sharing links, CSV/multiple names), answer clearly in plain English and offer a helpful next step.
Live context: ${contextSummary}.
PassFlow features:
- Events: create/edit Single-Entry or Round-Trip events (DatePicker, TimePicker, currency e.g. TSH, welcome message).
- People: register Single Person, Multiple Names (AI Auto-Add or Enter), or Import CSV (Name, Phone, Seat, Paid/Unpaid), Edit participant, Share Link (travelers open the link directly on any phone with NO login or app install needed), QR Pass, Export CSV.
- Scanner: camera QR scan or manual PF-... ticket code, Departure Leg vs Return Leg toggle, instant Duplicate warning with person & time, Unpaid block, Invalid/tampered signature block, offline queue auto-sync.
- Audit Log: filterable scan history + Export CSV.`,
            },
            ...history,
            { role: 'user', content: message },
          ],
        }),
      });

      if (!response.ok) {
        const fb = localPassFlowHint(message, ctx, history);
        return res.json({ reply: fb.reply, source: 'local', proposedAction: fb.proposedAction });
      }

      const payload = (await response.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const rawReply = payload.choices?.[0]?.message?.content?.trim();
      if (!rawReply) {
        const fb = localPassFlowHint(message, ctx, history);
        return res.json({ reply: fb.reply, source: 'local', proposedAction: fb.proposedAction });
      }

      const { cleanReply, proposedAction } = extractProposedEventFromReply(rawReply);
      return res.json({
        reply: cleanReply || 'Everything is ready — would you like me to create this event for you?',
        source: 'openrouter',
        proposedAction,
      });
    } catch {
      const fb = localPassFlowHint(message, ctx, history);
      return res.json({ reply: fb.reply, source: 'local', proposedAction: fb.proposedAction });
    }
  } catch {
    return res.status(400).json({ error: 'Could not get a hint right now.' });
  }
});

function buildAssistSystemPrompt(ctx: AssistContext): string {
  const contextSummary = [
    `Current screen: ${ctx.view || 'overview'}`,
    ctx.eventName
      ? `Active event: ${ctx.eventName} (${ctx.eventType || 'event'})`
      : 'No active event selected',
    typeof ctx.participantCount === 'number' ? `Registered: ${ctx.participantCount}` : null,
    typeof ctx.unpaidCount === 'number' ? `Unpaid: ${ctx.unpaidCount}` : null,
    typeof ctx.boardedCount === 'number' ? `Boarded: ${ctx.boardedCount}` : null,
    typeof ctx.returnedCount === 'number' ? `Returned: ${ctx.returnedCount}` : null,
  ]
    .filter(Boolean)
    .join(' | ');

  return `You are PassFlow Guide, a friendly, agentic AI assistant for event planners.
Unlike a static FAQ bot, you chat naturally with the organizer to understand what they want to do, gather any missing details, and offer to set it up for them.
- Format responses cleanly using Markdown (headings, bold, lists, tables, inline code) when helpful.
- If the user greets you or sends a broad message, greet them warmly and ask what they are organizing or need help with.
- If the user wants to create/set up an event or trip:
  1. Check what details are still missing: Event Name, Type (round-trip or single-entry), Departure Point/Venue (origin), Destination (if round-trip), Date (YYYY-MM-DD, today is ${new Date().toISOString().slice(0, 10)}), Time (HH:MM, default 08:00), Ticket Price & Currency (default 3000 TSH), and optional Capacity.
  2. If key details (like Event Name or Departure/Venue) are missing, ask 1-2 short, friendly questions to collect them.
  3. Once you have enough details (at least Name and Origin/Venue, using sensible defaults for date/time/currency if they didn't specify), summarize the event details clearly and ask: "Would you like me to create and set up this event for you now?" AND append a JSON code block at the very end in this exact format:
\`\`\`json
{"proposedEvent":{"name":"...","eventType":"round-trip","date":"YYYY-MM-DD","time":"08:00","origin":"...","destination":"...","capacity":null,"ticketPrice":3000,"currency":"TSH","welcomeMessage":"Welcome aboard! Please arrive 20 minutes early with your digital QR pass ready."}}
\`\`\`
- Never tell the user an event has been created or travelers have been added unless they confirm the action card.
- If the user wants to add travelers or pastes a list of names (and you know whether they are using 1 name per person, 2 names per person, or comma/line-separated full names), normalize each name to Title Case and append a JSON block at the very end:
\`\`\`json
{"proposedParticipants":{"names":["Amina Hassan","John Mushi"],"paymentStatus":"paid"}}
\`\`\`
- For general questions (scanner, duplicates, sharing links, CSV/multiple names), answer clearly in plain English and offer a helpful next step.
Live context: ${contextSummary}.
PassFlow features:
- Events: create/edit Single-Entry or Round-Trip events (DatePicker, TimePicker, currency e.g. TSH, welcome message).
- People: register Single Person, Multiple Names (AI Auto-Add or Enter), or Import CSV (Name, Phone, Seat, Paid/Unpaid), Edit participant, Share Link (travelers open the link directly on any phone with NO login or app install needed), QR Pass, Export CSV.
- Scanner: camera QR scan or manual PF-... ticket code, Departure Leg vs Return Leg toggle, instant Duplicate warning with person & time, Unpaid block, Invalid/tampered signature block, offline queue auto-sync.
- Audit Log: filterable scan history + Export CSV.`;
}

// AI Conversation & Message Persistence (strictly scoped to req.userId)
app.get('/api/ai/conversations', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const result = await pool.query(
      `select id, title, created_at, updated_at
       from ai_conversations
       where user_id = $1
       order by updated_at desc
       limit 50`,
      [req.userId]
    );
    return res.json({ conversations: result.rows });
  } catch {
    return res.status(500).json({ error: 'Could not load conversations.' });
  }
});

app.post('/api/ai/conversations', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const title = String(req.body?.title ?? 'New conversation').trim().slice(0, 160) || 'New conversation';
    const result = await pool.query(
      `insert into ai_conversations (user_id, title)
       values ($1, $2)
       returning id, title, created_at, updated_at`,
      [req.userId, title]
    );
    return res.status(201).json({ conversation: result.rows[0] });
  } catch {
    return res.status(500).json({ error: 'Could not create conversation.' });
  }
});

app.patch('/api/ai/conversations/:id', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const title = String(req.body?.title ?? '').trim().slice(0, 160);
    if (!title) {
      return res.status(400).json({ error: 'Conversation title is required.' });
    }
    const result = await pool.query(
      `update ai_conversations
       set title = $1, updated_at = now()
       where id = $2 and user_id = $3
       returning id, title, created_at, updated_at`,
      [title, req.params.id, req.userId]
    );
    if (!result.rowCount) {
      return res.status(404).json({ error: 'Conversation not found.' });
    }
    return res.json({ conversation: result.rows[0] });
  } catch {
    return res.status(500).json({ error: 'Could not rename conversation.' });
  }
});

app.delete('/api/ai/conversations/:id', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const result = await pool.query(
      'delete from ai_conversations where id = $1 and user_id = $2',
      [req.params.id, req.userId]
    );
    if (!result.rowCount) {
      return res.status(404).json({ error: 'Conversation not found.' });
    }
    return res.json({ ok: true });
  } catch {
    return res.status(500).json({ error: 'Could not delete conversation.' });
  }
});

app.get('/api/ai/conversations/:id/messages', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const convCheck = await pool.query(
      'select id from ai_conversations where id = $1 and user_id = $2',
      [req.params.id, req.userId]
    );
    if (!convCheck.rowCount) {
      return res.status(404).json({ error: 'Conversation not found.' });
    }
    const result = await pool.query(
      `select id, role, content, feedback, proposed_action, action_status, created_at
       from ai_messages
       where conversation_id = $1 and user_id = $2
       order by created_at asc, id asc`,
      [req.params.id, req.userId]
    );
    return res.json({ messages: result.rows });
  } catch {
    return res.status(500).json({ error: 'Could not load messages.' });
  }
});

app.delete('/api/ai/conversations/:id/messages', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const convCheck = await pool.query(
      'select id from ai_conversations where id = $1 and user_id = $2',
      [req.params.id, req.userId]
    );
    if (!convCheck.rowCount) {
      return res.status(404).json({ error: 'Conversation not found.' });
    }
    await pool.query('delete from ai_messages where conversation_id = $1 and user_id = $2', [
      req.params.id,
      req.userId,
    ]);
    await pool.query(
      "update ai_conversations set title = 'New conversation', updated_at = now() where id = $1 and user_id = $2",
      [req.params.id, req.userId]
    );
    return res.json({ ok: true });
  } catch {
    return res.status(500).json({ error: 'Could not clear conversation.' });
  }
});

app.patch('/api/ai/messages/:id/feedback', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const fb = req.body?.feedback;
    if (fb !== null && fb !== 'up' && fb !== 'down') {
      return res.status(400).json({ error: 'Invalid feedback value.' });
    }
    const result = await pool.query(
      `update ai_messages
       set feedback = $1
       where id = $2 and user_id = $3
       returning id, feedback`,
      [fb, req.params.id, req.userId]
    );
    if (!result.rowCount) {
      return res.status(404).json({ error: 'Message not found.' });
    }
    return res.json({ message: result.rows[0] });
  } catch {
    return res.status(500).json({ error: 'Could not save feedback.' });
  }
});

app.patch('/api/ai/messages/:id/action-status', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const status = req.body?.actionStatus;
    if (status !== 'created' && status !== 'dismissed' && status !== 'pending') {
      return res.status(400).json({ error: 'Invalid action status.' });
    }
    const result = await pool.query(
      `update ai_messages
       set action_status = $1
       where id = $2 and user_id = $3
       returning id, action_status`,
      [status, req.params.id, req.userId]
    );
    if (!result.rowCount) {
      return res.status(404).json({ error: 'Message not found.' });
    }
    return res.json({ message: result.rows[0] });
  } catch {
    return res.status(500).json({ error: 'Could not update action status.' });
  }
});

// Streaming SSE Assistant Endpoint
app.post('/api/ai/assist/stream', requireAuth, async (req: AuthedRequest, res) => {
  const message = String(req.body?.message ?? '').trim();
  if (!message) {
    return res.status(400).json({ error: 'Please enter a message.' });
  }
  if (message.length > 4000) {
    return res.status(400).json({ error: 'Message is too long (max 4000 characters).' });
  }

  const conversationId =
    typeof req.body?.conversationId === 'string' && req.body.conversationId.trim()
      ? req.body.conversationId.trim()
      : null;
  const truncateFromMessageId =
    typeof req.body?.truncateFromMessageId === 'string' && req.body.truncateFromMessageId.trim()
      ? req.body.truncateFromMessageId.trim()
      : null;
  const skipUserInsert = Boolean(req.body?.skipUserInsert);

  let activeConvId = conversationId;
  let conversationTitle: string | undefined;

  if (activeConvId) {
    const convRes = await pool.query(
      'select id, title from ai_conversations where id = $1 and user_id = $2',
      [activeConvId, req.userId]
    );
    if (!convRes.rowCount) {
      return res.status(404).json({ error: 'Conversation not found.' });
    }
    conversationTitle = String(convRes.rows[0].title);

    if (truncateFromMessageId) {
      const targetRes = await pool.query(
        'select created_at from ai_messages where id = $1 and conversation_id = $2 and user_id = $3',
        [truncateFromMessageId, activeConvId, req.userId]
      );
      if (targetRes.rowCount) {
        await pool.query(
          'delete from ai_messages where conversation_id = $1 and user_id = $2 and created_at >= $3',
          [activeConvId, req.userId, targetRes.rows[0].created_at]
        );
      }
    }
  } else {
    const autoTitle = message.replace(/\s+/g, ' ').slice(0, 48) || 'New conversation';
    const createdConv = await pool.query(
      'insert into ai_conversations (user_id, title) values ($1, $2) returning id, title',
      [req.userId, autoTitle]
    );
    activeConvId = createdConv.rows[0].id;
    conversationTitle = createdConv.rows[0].title;
  }

  let savedUserMessageId: string | null = null;
  if (!skipUserInsert && activeConvId) {
    const uRes = await pool.query(
      `insert into ai_messages (conversation_id, user_id, role, content)
       values ($1, $2, 'user', $3)
       returning id`,
      [activeConvId, req.userId, message]
    );
    savedUserMessageId = uRes.rows[0].id;
    if (conversationTitle === 'New conversation') {
      const autoTitle = message.replace(/\s+/g, ' ').slice(0, 48) || 'New conversation';
      await pool.query(
        'update ai_conversations set title = $1, updated_at = now() where id = $2 and user_id = $3',
        [autoTitle, activeConvId, req.userId]
      );
      conversationTitle = autoTitle;
    } else {
      await pool.query('update ai_conversations set updated_at = now() where id = $1 and user_id = $2', [
        activeConvId,
        req.userId,
      ]);
    }
  }

  const ctx: AssistContext =
    req.body?.context && typeof req.body.context === 'object' ? req.body.context : {};
  const historyRaw = Array.isArray(req.body?.history) ? req.body.history : [];
  const history = historyRaw
    .slice(-10)
    .filter(
      (m: unknown): m is { role: 'user' | 'assistant'; content: string } =>
        Boolean(m) &&
        typeof m === 'object' &&
        ((m as { role?: string }).role === 'user' ||
          (m as { role?: string }).role === 'assistant') &&
        typeof (m as { content?: unknown }).content === 'string'
    )
    .map((m: { role: 'user' | 'assistant'; content: string }) => ({
      role: m.role,
      content: m.content.slice(0, 1200),
    }));

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  const sendSse = (event: string, data: Record<string, unknown>) => {
    if (res.writableEnded) return;
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  const abortController = new AbortController();
  let clientClosed = false;
  req.on('close', () => {
    if (!res.writableEnded) {
      clientClosed = true;
      abortController.abort();
    }
  });

  const finalizeAndSave = async (
    rawReply: string,
    source: 'openrouter' | 'local',
    explicitAction?: AssistantProposedAction | null
  ) => {
    const extracted = explicitAction
      ? { cleanReply: rawReply.trim(), proposedAction: explicitAction }
      : extractProposedEventFromReply(rawReply, ctx);
    const finalReply =
      extracted.cleanReply || 'Everything is ready — would you like me to create this event for you?';

    let savedAssistantId: string | null = null;
    if (activeConvId && finalReply) {
      const aRes = await pool.query(
        `insert into ai_messages (conversation_id, user_id, role, content, proposed_action, action_status)
         values ($1, $2, 'assistant', $3, $4, $5)
         returning id`,
        [
          activeConvId,
          req.userId,
          finalReply,
          extracted.proposedAction ? JSON.stringify(extracted.proposedAction) : null,
          extracted.proposedAction ? 'pending' : null,
        ]
      );
      savedAssistantId = aRes.rows[0].id;
      await pool.query('update ai_conversations set updated_at = now() where id = $1 and user_id = $2', [
        activeConvId,
        req.userId,
      ]);
    }

    sendSse('done', {
      conversationId: activeConvId,
      conversationTitle,
      userMessageId: savedUserMessageId,
      assistantMessageId: savedAssistantId,
      reply: finalReply,
      source,
      proposedAction: extracted.proposedAction,
    });
    if (!res.writableEnded) res.end();
  };

  const apiKey = process.env.OPENROUTER_API_KEY?.trim();
  if (!apiKey) {
    const fb = localPassFlowHint(message, ctx, history);
    sendSse('delta', { delta: fb.reply });
    await finalizeAndSave(fb.reply, 'local', fb.proposedAction);
    return;
  }

  try {
    const upstream = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      signal: AbortSignal.any([abortController.signal, AbortSignal.timeout(20000)]),
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': 'https://passflow.eliflix.space',
        'X-Title': 'PassFlow',
      },
      body: JSON.stringify({
        model: 'openrouter/free',
        stream: true,
        temperature: 0.35,
        max_tokens: 700,
        messages: [
          { role: 'system', content: buildAssistSystemPrompt(ctx) },
          ...history,
          ...(skipUserInsert ? [] : [{ role: 'user' as const, content: message }]),
        ],
      }),
    });

    if (!upstream.ok || !upstream.body) {
      if (clientClosed) return;
      const fb = localPassFlowHint(message, ctx, history);
      sendSse('delta', { delta: fb.reply });
      await finalizeAndSave(fb.reply, 'local', fb.proposedAction);
      return;
    }

    const reader = upstream.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let fullText = '';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (clientClosed) return;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';

      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line.startsWith('data:')) continue;
        const payloadStr = line.slice(5).trim();
        if (!payloadStr || payloadStr === '[DONE]') continue;
        try {
          const parsed = JSON.parse(payloadStr) as {
            choices?: Array<{ delta?: { content?: string } }>;
          };
          const delta = parsed.choices?.[0]?.delta?.content;
          if (delta) {
            fullText += delta;
            // Hide trailing JSON proposedEvent block while streaming
            const fenceIdx = fullText.indexOf('```json');
            if (fenceIdx === -1) {
              sendSse('delta', { delta });
            }
          }
        } catch {
          // Ignore malformed SSE chunk
        }
      }
    }

    if (clientClosed) return;
    if (!fullText.trim()) {
      const fb = localPassFlowHint(message, ctx, history);
      sendSse('delta', { delta: fb.reply });
      await finalizeAndSave(fb.reply, 'local', fb.proposedAction);
      return;
    }

    await finalizeAndSave(fullText, 'openrouter');
  } catch {
    if (clientClosed) return;
    const fb = localPassFlowHint(message, ctx, history);
    sendSse('delta', { delta: fb.reply });
    await finalizeAndSave(fb.reply, 'local', fb.proposedAction);
  }
});

app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API route not found.' });
});

app.use((_req, res) => {
  res.status(404).json({ error: 'Not found.' });
});

app.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
  if (res.headersSent) {
    next(err);
    return;
  }
  const e = err as { status?: number; type?: string; message?: string };
  if (e?.type === 'entity.too.large' || e?.status === 413) {
    res.status(413).json({ error: 'Request body is too large.' });
    return;
  }
  if (e?.type === 'entity.parse.failed' || e?.status === 400) {
    res.status(400).json({ error: 'Invalid request body.' });
    return;
  }
  if (e?.message === 'Not allowed by CORS') {
    res.status(403).json({ error: 'Origin not allowed.' });
    return;
  }
  console.error('Unhandled API error:', err);
  res.status(500).json({ error: 'Something went wrong.' });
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
