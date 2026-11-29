import crypto from 'crypto';
import mongoose from 'mongoose';
import { AuditLog, IAuditLog } from '../models/AuditLog.ts';

const GENESIS_HASH = '0'.repeat(64);
let auditQueue: Promise<unknown> = Promise.resolve();

export interface AuditInput {
  action: string;
  actorId?: string | mongoose.Types.ObjectId;
  actorRole: string;
  actorEmail?: string;
  ipAddress?: string;
  targetType: string;
  targetId: string;
  previousValue?: unknown;
  newValue?: unknown;
  details?: string;
}

function computeAuditHash(params: {
  sequence: number;
  action: string;
  actorId: string;
  actorRole: string;
  ipAddress: string;
  targetType: string;
  targetId: string;
  previousValue: string;
  newValue: string;
  timestamp: string;
  prevHash: string;
}): string {
  const serialized = JSON.stringify([
    params.sequence,
    params.action,
    params.actorId,
    params.actorRole,
    params.ipAddress,
    params.targetType,
    params.targetId,
    params.previousValue,
    params.newValue,
    params.timestamp,
    params.prevHash,
  ]);
  return crypto.createHash('sha256').update(serialized).digest('hex');
}

function stableJson(val: unknown): string {
  if (val === undefined) return 'null';
  return JSON.stringify(val);
}

/**
 * Appends a serialized, SHA-256 hash-chained audit entry to the immutable audit trail.
 * Writes are queued sequentially to prevent concurrent sequence/prevHash collisions.
 */
export function logAudit(input: AuditInput): Promise<IAuditLog> {
  const task = auditQueue.then(async () => {
    const last = await AuditLog.findOne().sort({ sequence: -1 }).lean();
    const sequence = last ? last.sequence + 1 : 1;
    const prevHash = last ? last.hash : GENESIS_HASH;
    const timestamp = new Date().toISOString();
    const actorIdStr = input.actorId ? String(input.actorId) : '';
    const ipAddress = input.ipAddress || 'unknown';

    const hash = computeAuditHash({
      sequence,
      action: input.action,
      actorId: actorIdStr,
      actorRole: input.actorRole,
      ipAddress,
      targetType: input.targetType,
      targetId: input.targetId,
      previousValue: stableJson(input.previousValue),
      newValue: stableJson(input.newValue),
      timestamp,
      prevHash,
    });

    const entry = await AuditLog.create({
      sequence,
      action: input.action,
      actorId: input.actorId || undefined,
      actorRole: input.actorRole,
      actorEmail: input.actorEmail,
      ipAddress,
      targetType: input.targetType,
      targetId: input.targetId,
      previousValue: input.previousValue ?? null,
      newValue: input.newValue ?? null,
      details: input.details,
      timestamp,
      prevHash,
      hash,
    });

    return entry;
  });

  auditQueue = task.catch(() => undefined);
  return task;
}

/**
 * Walks the full AuditLog collection from sequence #1 to head, verifying sequential
 * numbering, prevHash linkage, and recomputed SHA-256 integrity for every entry.
 */
export async function verifyAuditChain(): Promise<{
  valid: boolean;
  totalEntries: number;
  brokenAtSequence: number | null;
  reason?: string;
}> {
  const entries = await AuditLog.find().sort({ sequence: 1 }).lean();
  let expectedPrevHash = GENESIS_HASH;

  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    const expectedSequence = i + 1;

    if (entry.sequence !== expectedSequence) {
      return {
        valid: false,
        totalEntries: entries.length,
        brokenAtSequence: entry.sequence,
        reason: `Sequence gap detected: expected ${expectedSequence}, found ${entry.sequence}`,
      };
    }

    if (entry.prevHash !== expectedPrevHash) {
      return {
        valid: false,
        totalEntries: entries.length,
        brokenAtSequence: entry.sequence,
        reason: `Broken prevHash link at sequence ${entry.sequence}`,
      };
    }

    const recomputed = computeAuditHash({
      sequence: entry.sequence,
      action: entry.action,
      actorId: entry.actorId ? String(entry.actorId) : '',
      actorRole: entry.actorRole,
      ipAddress: entry.ipAddress,
      targetType: entry.targetType,
      targetId: entry.targetId,
      previousValue: stableJson(entry.previousValue),
      newValue: stableJson(entry.newValue),
      timestamp: entry.timestamp,
      prevHash: entry.prevHash,
    });

    if (recomputed !== entry.hash) {
      return {
        valid: false,
        totalEntries: entries.length,
        brokenAtSequence: entry.sequence,
        reason: `Hash mismatch at sequence ${entry.sequence} (entry tampered)`,
      };
    }

    expectedPrevHash = entry.hash;
  }

  return {
    valid: true,
    totalEntries: entries.length,
    brokenAtSequence: null,
  };
}
