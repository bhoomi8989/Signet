import mongoose from 'mongoose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { FRAUD_DETECTION_THRESHOLDS, FRAUD_SCORE_WEIGHTS, ROLE_CTC_CEILINGS } from '../../config/constants.ts';
import { env } from '../../config/env.ts';
import { Company, ICompany } from '../../models/Company.ts';
import { IDuplicateFlag } from '../../models/Offer.ts';
import { evaluateOfferRisk, getRoleCtcCeiling } from '../../services/verificationService.ts';

function makeVerifiedCompany(overrides: Partial<ICompany> = {}): ICompany {
  return new Company({
    name: 'Acme Technologies',
    slug: 'acme-technologies',
    domain: 'acmetech.com',
    officialEmailDomains: ['careers.acmetech.com'],
    isVerified: true,
    verificationStatus: 'verified',
    ...overrides,
  });
}

describe('Fraud Risk Scorer (verificationService)', () => {
  const originalGeminiKey = env.geminiApiKey;
  const originalAnthropicKey = env.anthropicApiKey;

  beforeAll(() => {
    // Force deterministic rule-based evaluation without external AI API calls
    env.geminiApiKey = '';
    env.anthropicApiKey = '';
  });

  afterAll(() => {
    env.geminiApiKey = originalGeminiKey;
    env.anthropicApiKey = originalAnthropicKey;
  });

  describe('getRoleCtcCeiling', () => {
    it('returns intern ceiling for intern roles', () => {
      expect(getRoleCtcCeiling('Software Engineering Intern')).toBe(ROLE_CTC_CEILINGS.INTERN);
      expect(getRoleCtcCeiling('Summer INTERN')).toBe(ROLE_CTC_CEILINGS.INTERN);
    });

    it('returns executive ceiling for principal, staff, and director roles', () => {
      expect(getRoleCtcCeiling('Principal Architect')).toBe(ROLE_CTC_CEILINGS.EXECUTIVE);
      expect(getRoleCtcCeiling('Staff Software Engineer')).toBe(ROLE_CTC_CEILINGS.EXECUTIVE);
      expect(getRoleCtcCeiling('Engineering Director')).toBe(ROLE_CTC_CEILINGS.EXECUTIVE);
    });

    it('returns senior ceiling for senior, lead, and manager roles', () => {
      expect(getRoleCtcCeiling('Senior Backend Engineer')).toBe(ROLE_CTC_CEILINGS.SENIOR);
      expect(getRoleCtcCeiling('Tech Lead')).toBe(ROLE_CTC_CEILINGS.SENIOR);
      expect(getRoleCtcCeiling('Product Manager')).toBe(ROLE_CTC_CEILINGS.SENIOR);
    });

    it('returns default ceiling for standard roles', () => {
      expect(getRoleCtcCeiling('Software Engineer')).toBe(ROLE_CTC_CEILINGS.DEFAULT);
      expect(getRoleCtcCeiling('Data Analyst')).toBe(ROLE_CTC_CEILINGS.DEFAULT);
    });
  });

  describe('evaluateOfferRisk', () => {
    it('scores 0 with all authenticity checks passing on a clean verified offer', async () => {
      const company = makeVerifiedCompany();
      const result = await evaluateOfferRisk({
        company,
        companyName: 'Acme Technologies',
        role: 'Software Engineer',
        ctc: 1_800_000,
        fixedPay: 1_500_000,
        variablePay: 200_000,
        joiningBonus: 100_000,
        senderEmail: 'hr@acmetech.com',
        source: 'hr_issued',
        duplicateFlags: [],
        expectedSha256: 'abc123',
        actualSha256: 'abc123',
        ocr: {
          rawText: 'Acme Technologies official offer letter for Software Engineer 1800000',
          company: 'Acme Technologies',
          ctc: 1_800_000,
          confidence: 95,
          engine: 'pdf-parse',
          metadata: {},
        },
      });

      expect(result.fraudRiskScore).toBe(0);
      expect(result.fraudReasons).toHaveLength(0);
      expect(result.authenticityChecks).toEqual({
        hashMatch: true,
        ocrConsistency: true,
        metadataCheck: true,
        companyRecordMatch: true,
        notes: [],
      });
      expect(result.aiAnalysis.provider).toBe('rule-based');
    });

    it('flags HASH_MISMATCH when expected and actual SHA-256 hashes differ', async () => {
      const result = await evaluateOfferRisk({
        company: makeVerifiedCompany(),
        companyName: 'Acme Technologies',
        role: 'Software Engineer',
        ctc: 1_500_000,
        fixedPay: 1_500_000,
        variablePay: 0,
        joiningBonus: 0,
        source: 'candidate_uploaded',
        duplicateFlags: [],
        expectedSha256: 'hash-expected',
        actualSha256: 'hash-actual',
      });

      expect(result.authenticityChecks.hashMatch).toBe(false);
      expect(result.fraudRiskScore).toBe(FRAUD_SCORE_WEIGHTS.HASH_MISMATCH);
      expect(result.fraudReasons.map((r) => r.code)).toContain('HASH_MISMATCH');
    });

    it('scores COMPANY_UNREGISTERED when company is missing and COMPANY_NOT_VERIFIED when pending', async () => {
      const unregistered = await evaluateOfferRisk({
        company: null,
        companyName: 'Unknown Corp',
        role: 'Software Engineer',
        ctc: 1_200_000,
        fixedPay: 1_200_000,
        variablePay: 0,
        joiningBonus: 0,
        source: 'candidate_uploaded',
        duplicateFlags: [],
      });

      expect(unregistered.authenticityChecks.companyRecordMatch).toBe(false);
      expect(unregistered.fraudRiskScore).toBe(FRAUD_SCORE_WEIGHTS.COMPANY_UNREGISTERED);
      expect(unregistered.fraudReasons.map((r) => r.code)).toContain('COMPANY_UNREGISTERED');

      const unverifiedCompany = makeVerifiedCompany({
        isVerified: false,
        verificationStatus: 'pending',
      });
      const unverified = await evaluateOfferRisk({
        company: unverifiedCompany,
        companyName: 'Acme Technologies',
        role: 'Software Engineer',
        ctc: 1_200_000,
        fixedPay: 1_200_000,
        variablePay: 0,
        joiningBonus: 0,
        source: 'candidate_uploaded',
        duplicateFlags: [],
      });

      expect(unverified.authenticityChecks.companyRecordMatch).toBe(false);
      expect(unverified.fraudRiskScore).toBe(FRAUD_SCORE_WEIGHTS.COMPANY_NOT_VERIFIED);
      expect(unverified.fraudReasons.map((r) => r.code)).toContain('COMPANY_NOT_VERIFIED');
    });

    it('adds risk weights for duplicate flags (same_file_hash, reused_offer_id, fuzzy)', async () => {
      const oid = new mongoose.Types.ObjectId();
      const flags: IDuplicateFlag[] = [
        {
          type: 'same_file_hash',
          matchedOfferId: 'SG-2026-AAA111',
          matchedObjectId: oid,
          similarityScore: 100,
          details: 'Same file hash',
        },
        {
          type: 'fuzzy_company_ctc_date',
          matchedOfferId: 'SG-2026-BBB222',
          matchedObjectId: oid,
          similarityScore: 82,
          details: 'Fuzzy match',
        },
      ];

      const result = await evaluateOfferRisk({
        company: makeVerifiedCompany(),
        companyName: 'Acme Technologies',
        role: 'Software Engineer',
        ctc: 1_500_000,
        fixedPay: 1_500_000,
        variablePay: 0,
        joiningBonus: 0,
        source: 'candidate_uploaded',
        duplicateFlags: flags,
      });

      expect(result.fraudRiskScore).toBe(
        FRAUD_SCORE_WEIGHTS.HASH_ALREADY_USED + FRAUD_SCORE_WEIGHTS.FUZZY_DUPLICATE
      );
      expect(result.fraudReasons.map((r) => r.code)).toEqual([
        'HASH_ALREADY_USED',
        'FUZZY_DUPLICATE',
      ]);
    });

    it('detects CTC breakdown mismatch beyond 15% tolerance and role CTC outliers', async () => {
      const result = await evaluateOfferRisk({
        company: makeVerifiedCompany(),
        companyName: 'Acme Technologies',
        role: 'Software Engineering Intern',
        ctc: 3_000_000, // exceeds INTERN ceiling (2.4M)
        fixedPay: 1_500_000, // sum = 1.5M vs 3.0M (50% deviation > 15%)
        variablePay: 0,
        joiningBonus: 0,
        source: 'candidate_uploaded',
        duplicateFlags: [],
      });

      expect(result.fraudReasons.map((r) => r.code)).toEqual([
        'CTC_BREAKDOWN_MISMATCH',
        'CTC_OUTLIER',
      ]);
      expect(result.fraudRiskScore).toBe(
        FRAUD_SCORE_WEIGHTS.CTC_BREAKDOWN_MISMATCH + FRAUD_SCORE_WEIGHTS.CTC_OUTLIER
      );
    });

    it('detects free public sender email domains and mismatched corporate domains', async () => {
      const freeEmailRes = await evaluateOfferRisk({
        company: makeVerifiedCompany(),
        companyName: 'Acme Technologies',
        role: 'Software Engineer',
        ctc: 1_500_000,
        fixedPay: 1_500_000,
        variablePay: 0,
        joiningBonus: 0,
        senderEmail: 'recruiter@gmail.com',
        source: 'candidate_uploaded',
        duplicateFlags: [],
      });
      expect(freeEmailRes.fraudReasons.map((r) => r.code)).toContain('SUSPICIOUS_SENDER_DOMAIN');
      expect(freeEmailRes.fraudRiskScore).toBe(FRAUD_SCORE_WEIGHTS.SUSPICIOUS_SENDER_DOMAIN);

      const altOfficialRes = await evaluateOfferRisk({
        company: makeVerifiedCompany(),
        companyName: 'Acme Technologies',
        role: 'Software Engineer',
        ctc: 1_500_000,
        fixedPay: 1_500_000,
        variablePay: 0,
        joiningBonus: 0,
        senderEmail: 'talent@careers.acmetech.com',
        source: 'hr_issued',
        duplicateFlags: [],
      });
      expect(altOfficialRes.fraudRiskScore).toBe(0);

      const domainMismatchRes = await evaluateOfferRisk({
        company: makeVerifiedCompany(),
        companyName: 'Acme Technologies',
        role: 'Software Engineer',
        ctc: 1_500_000,
        fixedPay: 1_500_000,
        variablePay: 0,
        joiningBonus: 0,
        senderEmail: 'hr@imposter-domain.com',
        source: 'candidate_uploaded',
        duplicateFlags: [],
      });
      expect(domainMismatchRes.fraudReasons.map((r) => r.code)).toContain('DOMAIN_MISMATCH');
      expect(domainMismatchRes.fraudRiskScore).toBe(FRAUD_SCORE_WEIGHTS.DOMAIN_MISMATCH);
    });

    it('flags OCR CTC/company mismatches and suspicious PDF editing metadata', async () => {
      const result = await evaluateOfferRisk({
        company: makeVerifiedCompany(),
        companyName: 'Acme Technologies',
        role: 'Software Engineer',
        ctc: 2_000_000,
        fixedPay: 2_000_000,
        variablePay: 0,
        joiningBonus: 0,
        source: 'candidate_uploaded',
        duplicateFlags: [],
        ocr: {
          rawText: 'Offer letter issued by Totally Different Co for CTC 1200000 INR',
          company: 'Totally Different Co',
          ctc: 1_200_000,
          confidence: 90,
          engine: 'pdf-parse',
          metadata: { Creator: 'Canva', Producer: 'Canva PDF Exporter' },
        },
      });

      expect(result.authenticityChecks.ocrConsistency).toBe(false);
      expect(result.authenticityChecks.metadataCheck).toBe(false);
      expect(result.fraudReasons.map((r) => r.code)).toEqual([
        'OCR_CTC_MISMATCH',
        'OCR_COMPANY_MISMATCH',
        'METADATA_EDIT_TOOL',
      ]);
      expect(result.fraudRiskScore).toBe(
        FRAUD_SCORE_WEIGHTS.OCR_CTC_MISMATCH +
          FRAUD_SCORE_WEIGHTS.OCR_COMPANY_MISMATCH +
          FRAUD_SCORE_WEIGHTS.METADATA_EDIT_TOOL
      );
    });

    it('caps total fraud risk score at MAX_SCORE (100)', async () => {
      const oid = new mongoose.Types.ObjectId();
      const result = await evaluateOfferRisk({
        company: null,
        companyName: 'Acme Technologies',
        role: 'Intern',
        ctc: 4_000_000,
        fixedPay: 1_000_000,
        variablePay: 0,
        joiningBonus: 0,
        senderEmail: 'scam@tempmail.com',
        source: 'candidate_uploaded',
        expectedSha256: 'a',
        actualSha256: 'b',
        duplicateFlags: [
          {
            type: 'same_file_hash',
            matchedOfferId: 'SG-2026-DUP111',
            matchedObjectId: oid,
            similarityScore: 100,
            details: 'Duplicate hash',
          },
          {
            type: 'reused_offer_id',
            matchedOfferId: 'SG-2026-DUP222',
            matchedObjectId: oid,
            similarityScore: 100,
            details: 'Reused offer ID',
          },
        ],
        ocr: {
          rawText: 'Modified offer letter text with different values and metadata',
          company: 'Other Org',
          ctc: 900_000,
          confidence: 88,
          engine: 'pdf-parse',
          metadata: { Producer: 'Adobe Photoshop' },
        },
      });

      expect(result.fraudRiskScore).toBe(FRAUD_DETECTION_THRESHOLDS.MAX_SCORE);
      expect(result.aiAnalysis.summary).toContain('High-risk');
    });
  });
});
