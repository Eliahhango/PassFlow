import type { ScanLogEntry } from '../types';
import { insertScanLogInDb, updateParticipantScanInDb } from './db';

export type OfflineOp =
  | {
      kind: 'scan';
      participantId: string;
      field: 'departed_at' | 'returned_at';
      timestamp: string;
    }
  | {
      kind: 'log';
      entry: Omit<ScanLogEntry, 'id' | 'timestamp'> & { timestamp: string };
    };

function getQueueKey(userId: string): string {
  return `passflow_offline_queue_v1_${userId}`;
}

export function loadOfflineQueue(userId: string): OfflineOp[] {
  try {
    const raw = localStorage.getItem(getQueueKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as OfflineOp[]) : [];
  } catch {
    return [];
  }
}

function saveOfflineQueue(userId: string, queue: OfflineOp[]): void {
  try {
    if (queue.length === 0) {
      localStorage.removeItem(getQueueKey(userId));
    } else {
      localStorage.setItem(getQueueKey(userId), JSON.stringify(queue));
    }
  } catch {
    // Ignore storage errors
  }
}

export function enqueueOfflineOp(userId: string, op: OfflineOp): number {
  const current = loadOfflineQueue(userId);
  const next = [...current, op];
  saveOfflineQueue(userId, next);
  return next.length;
}

export async function flushOfflineQueue(userId: string): Promise<number> {
  const queue = loadOfflineQueue(userId);
  if (queue.length === 0) return 0;

  const remaining: OfflineOp[] = [];
  for (let i = 0; i < queue.length; i++) {
    const op = queue[i];
    try {
      if (op.kind === 'scan') {
        await updateParticipantScanInDb(userId, op.participantId, op.field, op.timestamp);
      } else {
        await insertScanLogInDb(userId, op.entry);
      }
    } catch {
      remaining.push(...queue.slice(i));
      break;
    }
  }

  saveOfflineQueue(userId, remaining);
  return remaining.length;
}
