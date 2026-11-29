import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { Offer } from '../../models/Offer.ts';
import { checkDuplicates } from '../../services/verificationService.ts';

describe('Duplicate Offer Detection (checkDuplicates)', () => {
  let mongoServer: MongoMemoryServer;
  const uploaderId = new mongoose.Types.ObjectId();

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());
  });

  beforeEach(async () => {
    await Offer.deleteMany({});
  });

  afterAll(async () => {
    await mongoose.disconnect();
    await mongoServer.stop();
  });

  async function seedOffer(overrides: Record<string, unknown> = {}) {
    return Offer.create({
      offerId: 'SG-2026-BASE01',
      candidateEmail: 'alice@student.edu',
      candidateName: 'Alice Verma',
      companyName: 'Acme Technologies',
      uploadedBy: uploaderId,
      source: 'hr_issued',
      role: 'Software Engineer',
      ctc: 1_800_000,
      fixedPay: 1_500_000,
      variablePay: 300_000,
      joiningBonus: 0,
      joiningDate: new Date('2026-07-01T00:00:00.000Z'),
      validUntil: new Date('2026-08-01T00:00:00.000Z'),
      status: 'Verified',
      document: {
        originalName: 'offer.pdf',
        mimeType: 'application/pdf',
        size: 1024,
        encryptedPath: '/tmp/offer.enc',
        iv: 'iv',
        authTag: 'tag',
        sha256Hash: 'sha256-base-document-hash',
      },
      ...overrides,
    });
  }

  it('returns clean result when no duplicate signals exist', async () => {
    await seedOffer();

    const result = await checkDuplicates({
      sha256Hash: 'sha256-distinct-hash',
      candidateEmail: 'bob@student.edu',
      companyName: 'Beta Cloud Systems',
      role: 'Platform Engineer',
      ctc: 2_200_000,
      joiningDate: new Date('2026-09-15T00:00:00.000Z'),
    });

    expect(result.blocked).toBe(false);
    expect(result.flagged).toBe(false);
    expect(result.flags).toHaveLength(0);
  });

  it('blocks duplicate submission with matching SHA-256 document hash', async () => {
    await seedOffer();

    const result = await checkDuplicates({
      sha256Hash: 'sha256-base-document-hash',
      candidateEmail: 'bob@student.edu',
      companyName: 'Different Corp',
      role: 'QA Engineer',
      ctc: 1_200_000,
      joiningDate: new Date('2026-10-01T00:00:00.000Z'),
    });

    expect(result.blocked).toBe(true);
    expect(result.flagged).toBe(true);
    expect(result.blockReason).toContain('SG-2026-BASE01');
    expect(result.flags.some((f) => f.type === 'same_file_hash' && f.similarityScore === 100)).toBe(
      true
    );
  });

  it('blocks case-insensitive duplicate for same candidate, company, and role when non-rejected', async () => {
    await seedOffer({ status: 'Pending Verification' });

    const result = await checkDuplicates({
      sha256Hash: 'sha256-different-file',
      candidateEmail: 'ALICE@student.edu',
      companyName: 'acme technologies',
      role: 'software engineer',
      ctc: 2_500_000,
      joiningDate: new Date('2026-11-01T00:00:00.000Z'),
    });

    expect(result.blocked).toBe(true);
    expect(result.flags.some((f) => f.type === 'same_candidate_company_role')).toBe(true);
  });

  it('allows re-submission when prior offer for candidate + company + role was Rejected', async () => {
    await seedOffer({
      status: 'Rejected',
      document: {
        originalName: 'old.pdf',
        mimeType: 'application/pdf',
        size: 512,
        encryptedPath: '/tmp/old.enc',
        iv: 'iv',
        authTag: 'tag',
        sha256Hash: 'sha256-old-rejected-file',
      },
    });

    const result = await checkDuplicates({
      sha256Hash: 'sha256-new-file',
      candidateEmail: 'alice@student.edu',
      companyName: 'Acme Technologies',
      role: 'Software Engineer',
      ctc: 1_800_000,
      joiningDate: new Date('2026-07-01T00:00:00.000Z'),
    });

    expect(result.blocked).toBe(false);
    expect(result.flagged).toBe(false);
  });

  it('flags (without blocking) fuzzy match within ±5% CTC and ±7 days joining window', async () => {
    await seedOffer();

    const result = await checkDuplicates({
      sha256Hash: 'sha256-unique-file',
      candidateEmail: 'charlie@student.edu',
      companyName: 'Acme',
      role: 'Backend Engineer',
      ctc: 1_850_000, // within ±5% of 1,800,000
      joiningDate: new Date('2026-07-05T00:00:00.000Z'), // within ±7 days of 2026-07-01
    });

    expect(result.blocked).toBe(false);
    expect(result.flagged).toBe(true);
    expect(result.flags).toHaveLength(1);
    expect(result.flags[0].type).toBe('fuzzy_company_ctc_date');
    expect(result.flags[0].matchedOfferId).toBe('SG-2026-BASE01');
  });

  it('does not flag fuzzy match outside the 7-day joining window', async () => {
    await seedOffer();

    const result = await checkDuplicates({
      sha256Hash: 'sha256-unique-file',
      candidateEmail: 'charlie@student.edu',
      companyName: 'Acme Technologies',
      role: 'Backend Engineer',
      ctc: 1_800_000,
      joiningDate: new Date('2026-07-20T00:00:00.000Z'), // > 7 days away
    });

    expect(result.blocked).toBe(false);
    expect(result.flagged).toBe(false);
  });

  it('blocks reused public Offer ID when claimed by a different candidate email', async () => {
    await seedOffer({ offerId: 'SG-2026-REUSED1' });

    const differentCandidate = await checkDuplicates({
      candidateEmail: 'imposter@student.edu',
      companyName: 'Another Company',
      role: 'Analyst',
      ctc: 900_000,
      joiningDate: new Date('2026-10-10T00:00:00.000Z'),
      requestedOfferId: 'sg-2026-reused1',
    });

    expect(differentCandidate.blocked).toBe(true);
    expect(differentCandidate.flags.some((f) => f.type === 'reused_offer_id')).toBe(true);

    const sameCandidate = await checkDuplicates({
      candidateEmail: 'alice@student.edu',
      companyName: 'Different Org',
      role: 'Different Role',
      ctc: 900_000,
      joiningDate: new Date('2026-10-10T00:00:00.000Z'),
      requestedOfferId: 'SG-2026-REUSED1',
    });

    expect(sameCandidate.flags.some((f) => f.type === 'reused_offer_id')).toBe(false);
  });
});
