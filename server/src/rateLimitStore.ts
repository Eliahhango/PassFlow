import type { IncrementResponse, Options, Store } from 'express-rate-limit';
import { pool } from './db.js';

interface MemoryEntry {
  hits: number;
  resetAt: number;
}

export class PostgresRateLimitStore implements Store {
  localKeys = false;
  private readonly keyPrefix: string;
  private windowMs = 15 * 60 * 1000;
  private readonly fallback = new Map<string, MemoryEntry>();
  private ops = 0;

  constructor(name: string) {
    this.keyPrefix = `rl:${name}`;
  }

  init(options: Options): void {
    this.windowMs = options.windowMs;
    void this.cleanup();
  }

  private async cleanup(): Promise<void> {
    try {
      await pool.query("delete from rate_limit_hits where reset_at < now() - interval '1 hour'");
    } catch {
      // Table may not exist yet during startup; ignore.
    }
  }

  private memoryIncrement(fullKey: string): IncrementResponse {
    const now = Date.now();
    const existing = this.fallback.get(fullKey);
    let hits = 1;
    let resetAt = now + this.windowMs;
    if (existing && existing.resetAt > now) {
      hits = existing.hits + 1;
      resetAt = existing.resetAt;
    }
    this.fallback.set(fullKey, { hits, resetAt });
    return { totalHits: hits, resetTime: new Date(resetAt) };
  }

  async increment(key: string): Promise<IncrementResponse> {
    const fullKey = `${this.keyPrefix}:${key}`;
    try {
      const res = await pool.query(
        `insert into rate_limit_hits (key, hits, reset_at)
         values ($1, 1, now() + ($2::double precision * interval '1 millisecond'))
         on conflict (key) do update set
           hits = case
             when rate_limit_hits.reset_at <= now() then 1
             else rate_limit_hits.hits + 1
           end,
           reset_at = case
             when rate_limit_hits.reset_at <= now()
               then now() + ($2::double precision * interval '1 millisecond')
             else rate_limit_hits.reset_at
           end
         returning hits, reset_at`,
        [fullKey, this.windowMs]
      );
      this.ops += 1;
      if (this.ops % 500 === 0) void this.cleanup();
      const row = res.rows[0];
      return {
        totalHits: Number(row.hits),
        resetTime: new Date(row.reset_at),
      };
    } catch {
      return this.memoryIncrement(fullKey);
    }
  }

  async decrement(key: string): Promise<void> {
    const fullKey = `${this.keyPrefix}:${key}`;
    try {
      await pool.query(
        `update rate_limit_hits
         set hits = greatest(hits - 1, 0)
         where key = $1 and reset_at > now()`,
        [fullKey]
      );
    } catch {
      // Ignore store errors; memory fallback is still adjusted below.
    }
    const current = this.fallback.get(fullKey);
    if (current && current.hits > 0) current.hits -= 1;
  }

  async resetKey(key: string): Promise<void> {
    const fullKey = `${this.keyPrefix}:${key}`;
    try {
      await pool.query('delete from rate_limit_hits where key = $1', [fullKey]);
    } catch {
      // Ignore store errors.
    }
    this.fallback.delete(fullKey);
  }
}
