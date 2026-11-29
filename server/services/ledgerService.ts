import crypto from 'crypto';
import mongoose from 'mongoose';
import { ILedgerBlock, LedgerBlock } from '../models/LedgerBlock.ts';

const GENESIS_HASH = '0'.repeat(64);
let ledgerQueue: Promise<unknown> = Promise.resolve();

export interface LedgerAppendInput {
  offerObjectId: mongoose.Types.ObjectId;
  offerId: string;
  documentHash: string;
  digitalSignature: string;
  keyId: string;
  issuerId?: mongoose.Types.ObjectId;
  candidateEmail: string;
  companyName: string;
  role: string;
  status: string;
}

function computeBlockHash(params: {
  index: number;
  timestamp: string;
  offerObjectId: string;
  offerId: string;
  documentHash: string;
  digitalSignature: string;
  keyId: string;
  candidateEmail: string;
  companyName: string;
  role: string;
  status: string;
  prevHash: string;
}): string {
  const payload = JSON.stringify([
    params.index,
    params.timestamp,
    params.offerObjectId,
    params.offerId,
    params.documentHash,
    params.digitalSignature,
    params.keyId,
    params.candidateEmail.toLowerCase(),
    params.companyName,
    params.role,
    params.status,
    params.prevHash,
  ]);
  return crypto.createHash('sha256').update(payload).digest('hex');
}

/**
 * Appends a verified offer's cryptographic signature and SHA-256 block hash to the
 * public OfferTrust ledger. Idempotent per offerId and serialized through an internal queue.
 */
export function appendLedgerBlock(input: LedgerAppendInput): Promise<ILedgerBlock> {
  const task = ledgerQueue.then(async () => {
    const existing = await LedgerBlock.findOne({ offerId: input.offerId });
    if (existing) return existing;

    const last = await LedgerBlock.findOne().sort({ index: -1 }).lean();
    const index = last ? last.index + 1 : 0;
    const prevHash = last ? last.hash : GENESIS_HASH;
    const timestamp = new Date().toISOString();

    const hash = computeBlockHash({
      index,
      timestamp,
      offerObjectId: String(input.offerObjectId),
      offerId: input.offerId,
      documentHash: input.documentHash,
      digitalSignature: input.digitalSignature,
      keyId: input.keyId,
      candidateEmail: input.candidateEmail.toLowerCase(),
      companyName: input.companyName,
      role: input.role,
      status: input.status,
      prevHash,
    });

    return LedgerBlock.create({
      index,
      timestamp,
      offerObjectId: input.offerObjectId,
      offerId: input.offerId,
      documentHash: input.documentHash,
      digitalSignature: input.digitalSignature,
      keyId: input.keyId,
      issuerId: input.issuerId,
      candidateEmail: input.candidateEmail.toLowerCase(),
      companyName: input.companyName,
      role: input.role,
      status: input.status,
      prevHash,
      hash,
    });
  });

  ledgerQueue = task.catch(() => undefined);
  return task;
}

/**
 * Audits every block in the OfferTrust ledger from Genesis (#0) to head, validating
 * index continuity, prevHash chaining, and recomputed SHA-256 block hashes.
 */
export async function verifyLedgerChain(): Promise<{
  valid: boolean;
  totalBlocks: number;
  brokenAtIndex: number | null;
  latestHash: string | null;
  reason?: string;
}> {
  const blocks = await LedgerBlock.find().sort({ index: 1 }).lean();
  let expectedPrevHash = GENESIS_HASH;

  for (let i = 0; i < blocks.length; i++) {
    const block = blocks[i];
    if (block.index !== i) {
      return {
        valid: false,
        totalBlocks: blocks.length,
        brokenAtIndex: block.index,
        latestHash: blocks.length ? blocks[blocks.length - 1].hash : null,
        reason: `Block index mismatch: expected ${i}, got ${block.index}`,
      };
    }

    if (block.prevHash !== expectedPrevHash) {
      return {
        valid: false,
        totalBlocks: blocks.length,
        brokenAtIndex: block.index,
        latestHash: blocks.length ? blocks[blocks.length - 1].hash : null,
        reason: `Broken prevHash at block #${block.index}`,
      };
    }

    const recomputed = computeBlockHash({
      index: block.index,
      timestamp: block.timestamp,
      offerObjectId: String(block.offerObjectId),
      offerId: block.offerId,
      documentHash: block.documentHash,
      digitalSignature: block.digitalSignature,
      keyId: block.keyId,
      candidateEmail: block.candidateEmail,
      companyName: block.companyName,
      role: block.role,
      status: block.status,
      prevHash: block.prevHash,
    });

    if (recomputed !== block.hash) {
      return {
        valid: false,
        totalBlocks: blocks.length,
        brokenAtIndex: block.index,
        latestHash: blocks.length ? blocks[blocks.length - 1].hash : null,
        reason: `Block #${block.index} hash mismatch (tampered block)`,
      };
    }

    expectedPrevHash = block.hash;
  }

  return {
    valid: true,
    totalBlocks: blocks.length,
    brokenAtIndex: null,
    latestHash: blocks.length ? blocks[blocks.length - 1].hash : null,
  };
}
