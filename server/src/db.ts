import { Pool } from 'pg';

const connectionString = process.env.DATABASE_URL ?? '';

if (!connectionString) {
  throw new Error('DATABASE_URL environment variable is required.');
}

if (connectionString.includes('\0')) {
  throw new Error('DATABASE_URL must not contain NUL bytes (CVE-2026-142201 mitigation).');
}

export const pool = new Pool({
  connectionString,
  ssl:
    process.env.DATABASE_SSL === 'true'
      ? {
          rejectUnauthorized: process.env.DATABASE_SSL_REJECT_UNAUTHORIZED !== 'false',
        }
      : undefined,
  max: 10,
  idleTimeoutMillis: 30000,
});

export async function initDatabase(): Promise<void> {
  await pool.query(`
    create extension if not exists pgcrypto;

    create table if not exists users (
      id uuid primary key default gen_random_uuid(),
      name text not null check (char_length(name) between 1 and 160),
      email text not null unique,
      organization text,
      password_hash text not null,
      token_version integer not null default 0,
      created_at timestamptz not null default now()
    );

    alter table users add column if not exists token_version integer not null default 0;
    alter table users add column if not exists google_sub text;
    alter table users add column if not exists failed_login_attempts integer not null default 0;
    alter table users add column if not exists locked_until timestamptz;
    alter table users add column if not exists mfa_secret text;
    alter table users add column if not exists mfa_enabled boolean not null default false;
    alter table users add column if not exists mfa_last_step bigint;
    create unique index if not exists users_google_sub_idx on users (google_sub) where google_sub is not null;

    create table if not exists password_resets (
      id uuid primary key default gen_random_uuid(),
      user_id uuid not null references users(id) on delete cascade,
      token_hash text not null unique,
      expires_at timestamptz not null,
      used_at timestamptz,
      created_at timestamptz not null default now()
    );

    create index if not exists password_resets_user_id_idx on password_resets (user_id);

    create table if not exists events (
      id uuid primary key default gen_random_uuid(),
      user_id uuid not null references users(id) on delete cascade,
      name text not null check (char_length(name) between 1 and 160),
      type text not null check (type in ('round-trip', 'single-entry')),
      date text not null,
      time text not null,
      origin text not null check (char_length(origin) between 1 and 200),
      destination text not null default '',
      capacity integer check (capacity is null or capacity > 0),
      ticket_price numeric(12, 2) not null default 0 check (ticket_price >= 0),
      currency text not null default 'TSH' check (char_length(currency) between 1 and 10),
      welcome_message text not null default '',
      signing_secret text not null,
      notes text,
      created_at timestamptz not null default now()
    );

    create index if not exists events_user_id_idx on events (user_id);

    create table if not exists participants (
      id uuid primary key default gen_random_uuid(),
      user_id uuid not null references users(id) on delete cascade,
      event_id uuid not null references events(id) on delete cascade,
      name text not null check (char_length(name) between 1 and 160),
      phone text not null default '',
      seat_or_group text not null default '',
      payment_status text not null check (payment_status in ('paid', 'unpaid')),
      amount_paid numeric(12, 2) not null default 0 check (amount_paid >= 0),
      qr_token text not null,
      qr_payload text not null,
      departed_at timestamptz,
      returned_at timestamptz,
      created_at timestamptz not null default now(),
      unique (event_id, qr_token)
    );

    create index if not exists participants_user_id_idx on participants (user_id);
    create index if not exists participants_event_id_idx on participants (event_id);

    create table if not exists scan_logs (
      id uuid primary key default gen_random_uuid(),
      user_id uuid not null references users(id) on delete cascade,
      event_id uuid not null references events(id) on delete cascade,
      participant_id uuid references participants(id) on delete set null,
      participant_name text,
      qr_token text not null,
      mode text not null check (mode in ('departure', 'return')),
      outcome text not null check (outcome in ('verified', 'duplicate', 'unpaid', 'invalid')),
      message text not null,
      timestamp timestamptz not null default now()
    );

    create index if not exists scan_logs_user_id_idx on scan_logs (user_id);
    create index if not exists scan_logs_event_id_idx on scan_logs (event_id);
    create index if not exists scan_logs_participant_id_idx on scan_logs (participant_id);

    create table if not exists rate_limit_hits (
      key text primary key,
      hits integer not null,
      reset_at timestamptz not null
    );

    create table if not exists ai_conversations (
      id uuid primary key default gen_random_uuid(),
      user_id uuid not null references users(id) on delete cascade,
      title text not null default 'New conversation' check (char_length(title) between 1 and 160),
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now()
    );

    create index if not exists ai_conversations_user_id_idx on ai_conversations (user_id, updated_at desc);

    create table if not exists ai_messages (
      id uuid primary key default gen_random_uuid(),
      conversation_id uuid not null references ai_conversations(id) on delete cascade,
      user_id uuid not null references users(id) on delete cascade,
      role text not null check (role in ('user', 'assistant')),
      content text not null,
      feedback text check (feedback is null or feedback in ('up', 'down')),
      proposed_action jsonb,
      action_status text check (action_status is null or action_status in ('pending', 'creating', 'created', 'dismissed')),
      created_at timestamptz not null default now()
    );

    create index if not exists ai_messages_conv_id_idx on ai_messages (conversation_id, created_at asc);

    create index if not exists rate_limit_hits_reset_at_idx on rate_limit_hits (reset_at);

    create table if not exists login_attempts (
      key text primary key,
      attempts integer not null default 0,
      locked_until timestamptz,
      updated_at timestamptz not null default now()
    );

    create index if not exists login_attempts_updated_at_idx on login_attempts (updated_at);
  `);

  try {
    await pool.query("delete from login_attempts where updated_at < now() - interval '1 day'");
    await pool.query(
      `delete from password_resets
       where expires_at < now() - interval '1 day'
          or (used_at is not null and used_at < now() - interval '1 day')`
    );
    const sslRes = await pool.query(
      'select coalesce(bool_or(ssl), false) as encrypted from pg_stat_ssl where pid = pg_backend_pid()'
    );
    console.log(
      `Database connection is ${sslRes.rows[0]?.encrypted ? 'TLS-encrypted' : 'unencrypted'} (host: ${connectionString.includes('railway.internal') ? 'Railway private network' : 'external'}).`
    );
  } catch (err) {
    console.error('Database startup diagnostics failed:', err);
  }
}
