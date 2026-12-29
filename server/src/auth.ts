import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { pool } from './db.js';

const rawSecret = process.env.JWT_SECRET;
const isDevelopment = process.env.NODE_ENV === 'development';
if (!rawSecret && !isDevelopment) {
  throw new Error('JWT_SECRET environment variable is required.');
}
const JWT_SECRET = rawSecret || crypto.randomBytes(32).toString('hex');

const TOKEN_TTL = '12h';

export interface AuthTokenPayload {
  userId: string;
  email: string;
  tv: number;
}

export interface AuthedRequest extends Request {
  userId?: string;
}

export function signAuthToken(payload: AuthTokenPayload): string {
  return jwt.sign(payload, JWT_SECRET, { algorithm: 'HS256', expiresIn: TOKEN_TTL });
}

export async function requireAuth(
  req: AuthedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }

  const token = header.slice('Bearer '.length).trim();
  try {
    const decoded = jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'] }) as AuthTokenPayload;
    if (!decoded.userId || typeof decoded.tv !== 'number') {
      res.status(401).json({ error: 'Invalid session. Please sign in again.' });
      return;
    }

    const userRes = await pool.query('select token_version from users where id = $1', [
      decoded.userId,
    ]);
    if (!userRes.rowCount) {
      res.status(401).json({ error: 'Account not found. Please sign in again.' });
      return;
    }
    const dbTv = Number(userRes.rows[0].token_version ?? 0);
    if (decoded.tv !== dbTv) {
      res.status(401).json({ error: 'Session expired. Please sign in again.' });
      return;
    }

    req.userId = decoded.userId;
    next();
  } catch {
    res.status(401).json({ error: 'Session expired. Please sign in again.' });
  }
}
