import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AuditLog } from '../../models/AuditLog.ts';
import { LedgerBlock } from '../../models/LedgerBlock.ts';
import { logAudit, verifyAuditChain } from '../../services/auditService.ts';
import { appendLedgerBlock, verifyLedgerChain } from '../../services/ledgerService.ts';

describe('Audit & Ledger Hash-Chain Integrity', () => {
  let mongoServer: MongoMemoryServer;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());
  });

  beforeEach(async () => {
    await AuditLog.deleteMany({});
    await LedgerBlock.deleteMany({});
  });

  afterAll(async () => {
    await mongoose.disconnect();
    await mongoServer.stop();
  });

  describe('AuditLog hash-chain (logAudit & verifyAuditChain)', () => {
    it('validates an empty audit chain', async () => {
      const check = await verifyAuditChain();
      expect(check).toEqual({
        valid: true,
        totalEntries: 0,
        brokenAtSequence: null,
      });
    });

    it('chains sequential entries from GENESIS_HASH and passes verification', async () => {
      const actorId = new mongoose.Types.ObjectId();
      const first = await logAudit({
        action: 'OFFER_UPLOADED',
        actorId,
        actorRole: 'candidate',
        actorEmail: 'cand@demo.com',
        targetType: 'Offer',
        targetId: 'SG-2026-AUD001',
        newValue: { status: 'Pending Verification' },
      });

      const second = await logAudit({
        action: 'OFFER_VERIFIED',
        actorId,
        actorRole: 'hr',
        actorEmail: 'hr@demo.com',
        targetType: 'Offer',
        targetId: 'SG-2026-AUD001',
        previousValue: { status: 'Pending Verification' },
        newValue: { status: 'Verified' },
      });

      expect(first.sequence).toBe(1);
      expect(first.prevHash).toBe('0'.repeat(64));
      expect(second.sequence).toBe(2);
      expect(second.prevHash).toBe(first.hash);

      const check = await verifyAuditChain();
      expect(check.valid).toBe(true);
      expect(check.totalEntries).toBe(2);
      expect(check.brokenAtSequence).toBeNull();
    });

    it('detects payload tampering when an audit entry field is modified', async () => {
      await logAudit({
        action: 'CONSENT_GRANTED',
        actorRole: 'candidate',
        targetType: 'ConsentGrant',
        targetId: 'grant-1',
        newValue: { scope: ['basic_verification'] },
      });
      await logAudit({
        action: 'CONSENT_REVOKED',
        actorRole: 'candidate',
        targetType: 'ConsentGrant',
        targetId: 'grant-1',
      });

      await AuditLog.updateOne({ sequence: 1 }, { $set: { action: 'TAMPERED_ACTION' } });

      const check = await verifyAuditChain();
      expect(check.valid).toBe(false);
      expect(check.brokenAtSequence).toBe(1);
      expect(check.reason).toContain('Hash mismatch');
    });

    it('detects broken prevHash linkage and sequence gaps', async () => {
      await logAudit({
        action: 'ENTRY_1',
        actorRole: 'platform_admin',
        targetType: 'System',
        targetId: '1',
      });
      await logAudit({
        action: 'ENTRY_2',
        actorRole: 'platform_admin',
        targetType: 'System',
        targetId: '2',
      });

      await AuditLog.updateOne({ sequence: 2 }, { $set: { prevHash: 'f'.repeat(64) } });
      const brokenLink = await verifyAuditChain();
      expect(brokenLink.valid).toBe(false);
      expect(brokenLink.brokenAtSequence).toBe(2);
      expect(brokenLink.reason).toContain('Broken prevHash');

      await AuditLog.deleteOne({ sequence: 1 });
      const seqGap = await verifyAuditChain();
      expect(seqGap.valid).toBe(false);
      expect(seqGap.brokenAtSequence).toBe(2);
      expect(seqGap.reason).toContain('Sequence gap');
    });
  });

  describe('LedgerBlock hash-chain (appendLedgerBlock & verifyLedgerChain)', () => {
    it('validates an empty ledger chain', async () => {
      const check = await verifyLedgerChain();
      expect(check).toEqual({
        valid: true,
        totalBlocks: 0,
        brokenAtIndex: null,
        latestHash: null,
      });
    });

    it('appends Genesis (#0) and linked blocks, preserves idempotency per offerId, and verifies chain', async () => {
      const offerObj1 = new mongoose.Types.ObjectId();
      const offerObj2 = new mongoose.Types.ObjectId();

      const block0 = await appendLedgerBlock({
        offerObjectId: offerObj1,
        offerId: 'SG-2026-LED001',
        documentHash: 'doc-hash-1',
        digitalSignature: 'sig-1',
        keyId: 'sg-rsa-test',
        candidateEmail: 'Candidate@Demo.com',
        companyName: 'Acme Tech',
        role: 'SDE I',
        status: 'Verified',
      });

      // Second append for same offerId must return existing block without creating #1
      const duplicateAppend = await appendLedgerBlock({
        offerObjectId: offerObj1,
        offerId: 'SG-2026-LED001',
        documentHash: 'doc-hash-1',
        digitalSignature: 'sig-1',
        keyId: 'sg-rsa-test',
        candidateEmail: 'candidate@demo.com',
        companyName: 'Acme Tech',
        role: 'SDE I',
        status: 'Verified',
      });
      expect(duplicateAppend.index).toBe(0);
      expect(duplicateAppend.hash).toBe(block0.hash);

      const block1 = await appendLedgerBlock({
        offerObjectId: offerObj2,
        offerId: 'SG-2026-LED002',
        documentHash: 'doc-hash-2',
        digitalSignature: 'sig-2',
        keyId: 'sg-rsa-test',
        candidateEmail: 'other@demo.com',
        companyName: 'Beta Systems',
        role: 'Data Engineer',
        status: 'Verified',
      });

      expect(block0.index).toBe(0);
      expect(block0.prevHash).toBe('0'.repeat(64));
      expect(block1.index).toBe(1);
      expect(block1.prevHash).toBe(block0.hash);

      const check = await verifyLedgerChain();
      expect(check.valid).toBe(true);
      expect(check.totalBlocks).toBe(2);
      expect(check.brokenAtIndex).toBeNull();
      expect(check.latestHash).toBe(block1.hash);
    });

    it('detects tampered block contents, broken prevHash links, and index gaps', async () => {
      const b0 = await appendLedgerBlock({
        offerObjectId: new mongoose.Types.ObjectId(),
        offerId: 'SG-2026-TAMP0',
        documentHash: 'hash-0',
        digitalSignature: 'sig-0',
        keyId: 'sg-rsa-test',
        candidateEmail: 'a@demo.com',
        companyName: 'Acme',
        role: 'Engineer',
        status: 'Verified',
      });
      const b1 = await appendLedgerBlock({
        offerObjectId: new mongoose.Types.ObjectId(),
        offerId: 'SG-2026-TAMP1',
        documentHash: 'hash-1',
        digitalSignature: 'sig-1',
        keyId: 'sg-rsa-test',
        candidateEmail: 'b@demo.com',
        companyName: 'Acme',
        role: 'Senior Engineer',
        status: 'Verified',
      });

      // Tamper block #0 status
      await LedgerBlock.updateOne({ index: 0 }, { $set: { status: 'Rejected' } });
      const tamperedCheck = await verifyLedgerChain();
      expect(tamperedCheck.valid).toBe(false);
      expect(tamperedCheck.brokenAtIndex).toBe(0);
      expect(tamperedCheck.reason).toContain('hash mismatch');

      // Restore #0 status, break #1 prevHash
      await LedgerBlock.updateOne({ index: 0 }, { $set: { status: b0.status } });
      await LedgerBlock.updateOne({ index: 1 }, { $set: { prevHash: 'bad'.padEnd(64, '0') } });
      const linkCheck = await verifyLedgerChain();
      expect(linkCheck.valid).toBe(false);
      expect(linkCheck.brokenAtIndex).toBe(1);
      expect(linkCheck.reason).toContain('Broken prevHash');

      // Restore #1 prevHash, delete #0 to create index mismatch
      await LedgerBlock.updateOne({ index: 1 }, { $set: { prevHash: b1.prevHash } });
      await LedgerBlock.deleteOne({ index: 0 });
      const indexCheck = await verifyLedgerChain();
      expect(indexCheck.valid).toBe(false);
      expect(indexCheck.brokenAtIndex).toBe(1);
      expect(indexCheck.reason).toContain('index mismatch');
    });
  });
});
