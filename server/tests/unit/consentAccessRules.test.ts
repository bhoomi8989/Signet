import mongoose from 'mongoose';
import { describe, expect, it } from 'vitest';
import {
  ConsentActorContext,
  ConsentGrantLike,
  ConsentOfferContext,
  evaluateHrOfferAccess,
  isGrantActive,
} from '../../services/consentService.ts';

describe('Consent Access Rules (consentService)', () => {
  const companyA = new mongoose.Types.ObjectId();
  const companyB = new mongoose.Types.ObjectId();
  const fixedNow = new Date('2026-07-01T12:00:00.000Z');

  describe('isGrantActive', () => {
    it('returns false for null, undefined, revoked, or expired grants', () => {
      expect(isGrantActive(null, fixedNow)).toBe(false);
      expect(isGrantActive(undefined, fixedNow)).toBe(false);
      expect(isGrantActive({ status: 'revoked', expiresAt: null }, fixedNow)).toBe(false);
      expect(isGrantActive({ status: 'expired', expiresAt: null }, fixedNow)).toBe(false);
      expect(
        isGrantActive({ status: 'active', expiresAt: '2026-06-30T23:59:59.000Z' }, fixedNow)
      ).toBe(false);
    });

    it('returns true for active grant with no expiry or future expiry', () => {
      expect(isGrantActive({ status: 'active', expiresAt: null }, fixedNow)).toBe(true);
      expect(isGrantActive({ status: 'active' }, fixedNow)).toBe(true);
      expect(
        isGrantActive({ status: 'active', expiresAt: new Date('2026-07-10T00:00:00.000Z') }, fixedNow)
      ).toBe(true);
    });
  });

  describe('evaluateHrOfferAccess', () => {
    const privateOffer: ConsentOfferContext = {
      companyId: companyA,
      consentSettings: {
        mode: 'private',
        allowedCompanyIds: [],
        visibility: {
          existence: true,
          company: true,
          role: true,
          ctcBreakdown: false,
          documentDownload: false,
        },
      },
    };

    it('grants full access to HR or company admin belonging to the same company even in private mode', () => {
      const sameCompanyHr: ConsentActorContext = {
        role: 'hr',
        hrVerificationStatus: 'approved',
        companyId: companyA,
      };

      expect(evaluateHrOfferAccess(privateOffer, sameCompanyHr, null, fixedNow)).toEqual({
        permitted: true,
        sameCompany: true,
        viaGrant: false,
        canSeeExistence: true,
        canSeeCompany: true,
        canSeeRole: true,
        canSeeComp: true,
        canDownloadDoc: true,
      });
    });

    it('denies cross-company access for unapproved HR or non-HR roles', () => {
      const pendingHr: ConsentActorContext = {
        role: 'hr',
        hrVerificationStatus: 'pending',
        companyId: companyB,
      };
      const candidateActor: ConsentActorContext = {
        role: 'candidate',
      };

      const publicOffer: ConsentOfferContext = {
        companyId: companyA,
        consentSettings: {
          mode: 'all_verified_hr',
          allowedCompanyIds: [],
          visibility: {
            existence: true,
            company: true,
            role: true,
            ctcBreakdown: true,
            documentDownload: true,
          },
        },
      };

      expect(evaluateHrOfferAccess(publicOffer, pendingHr, null, fixedNow).permitted).toBe(false);
      expect(evaluateHrOfferAccess(publicOffer, candidateActor, null, fixedNow).permitted).toBe(false);
    });

    it('denies cross-company verified HR when offer consent mode is private and no active grant exists', () => {
      const otherHr: ConsentActorContext = {
        role: 'hr',
        hrVerificationStatus: 'approved',
        companyId: companyB,
      };

      expect(evaluateHrOfferAccess(privateOffer, otherHr, null, fixedNow)).toEqual({
        permitted: false,
        sameCompany: false,
        viaGrant: false,
        canSeeExistence: false,
        canSeeCompany: false,
        canSeeRole: false,
        canSeeComp: false,
        canDownloadDoc: false,
      });
    });

    it('overrides private mode when an active unexpired ConsentGrant is present and enforces scopes', () => {
      const otherHr: ConsentActorContext = {
        role: 'hr',
        hrVerificationStatus: 'approved',
        companyId: companyB,
      };

      const basicGrant: ConsentGrantLike = {
        status: 'active',
        scope: ['basic_verification'],
        expiresAt: new Date('2026-07-15T00:00:00.000Z'),
      };
      expect(evaluateHrOfferAccess(privateOffer, otherHr, basicGrant, fixedNow)).toEqual({
        permitted: true,
        sameCompany: false,
        viaGrant: true,
        canSeeExistence: true,
        canSeeCompany: true,
        canSeeRole: true,
        canSeeComp: false,
        canDownloadDoc: false,
      });

      const compAndDocGrant: ConsentGrantLike = {
        status: 'active',
        scope: ['compensation_details', 'document_download'],
      };
      expect(evaluateHrOfferAccess(privateOffer, otherHr, compAndDocGrant, fixedNow)).toEqual({
        permitted: true,
        sameCompany: false,
        viaGrant: true,
        canSeeExistence: true,
        canSeeCompany: true,
        canSeeRole: true,
        canSeeComp: true,
        canDownloadDoc: true,
      });

      const fullGrant: ConsentGrantLike = {
        status: 'active',
        scope: ['full_profile'],
      };
      expect(evaluateHrOfferAccess(privateOffer, otherHr, fullGrant, fixedNow)).toEqual({
        permitted: true,
        sameCompany: false,
        viaGrant: true,
        canSeeExistence: true,
        canSeeCompany: true,
        canSeeRole: true,
        canSeeComp: true,
        canDownloadDoc: true,
      });
    });

    it('falls back to offer consentSettings when a ConsentGrant is expired or revoked', () => {
      const otherAdmin: ConsentActorContext = {
        role: 'company_admin',
        companyId: companyB,
      };
      const expiredGrant: ConsentGrantLike = {
        status: 'active',
        scope: ['full_profile'],
        expiresAt: new Date('2026-06-01T00:00:00.000Z'),
      };

      expect(evaluateHrOfferAccess(privateOffer, otherAdmin, expiredGrant, fixedNow).permitted).toBe(
        false
      );

      const revokedGrant: ConsentGrantLike = {
        status: 'revoked',
        scope: ['full_profile'],
      };
      expect(evaluateHrOfferAccess(privateOffer, otherAdmin, revokedGrant, fixedNow).permitted).toBe(
        false
      );
    });

    it('enforces all_verified_hr granular visibility toggles', () => {
      const otherHr: ConsentActorContext = {
        role: 'hr',
        hrVerificationStatus: 'approved',
        companyId: companyB,
      };

      const selectiveOffer: ConsentOfferContext = {
        companyId: companyA,
        consentSettings: {
          mode: 'all_verified_hr',
          allowedCompanyIds: [],
          visibility: {
            existence: true,
            company: false,
            role: true,
            ctcBreakdown: true,
            documentDownload: false,
          },
        },
      };

      expect(evaluateHrOfferAccess(selectiveOffer, otherHr, null, fixedNow)).toEqual({
        permitted: true,
        sameCompany: false,
        viaGrant: false,
        canSeeExistence: true,
        canSeeCompany: false,
        canSeeRole: true,
        canSeeComp: true,
        canDownloadDoc: false,
      });

      const hiddenExistenceOffer: ConsentOfferContext = {
        companyId: companyA,
        consentSettings: {
          mode: 'all_verified_hr',
          allowedCompanyIds: [],
          visibility: {
            existence: false,
            company: true,
            role: true,
            ctcBreakdown: true,
            documentDownload: true,
          },
        },
      };

      expect(evaluateHrOfferAccess(hiddenExistenceOffer, otherHr, null, fixedNow).permitted).toBe(
        false
      );
    });

    it('allows only listed companies under specific_company mode', () => {
      const companyC = new mongoose.Types.ObjectId();
      const allowedHr: ConsentActorContext = {
        role: 'hr',
        hrVerificationStatus: 'approved',
        companyId: companyB,
      };
      const unlistedHr: ConsentActorContext = {
        role: 'hr',
        hrVerificationStatus: 'approved',
        companyId: companyC,
      };

      const specificOffer: ConsentOfferContext = {
        companyId: companyA,
        consentSettings: {
          mode: 'specific_company',
          allowedCompanyIds: [companyB],
          visibility: {
            existence: true,
            company: true,
            role: true,
            ctcBreakdown: false,
            documentDownload: true,
          },
        },
      };

      expect(evaluateHrOfferAccess(specificOffer, allowedHr, null, fixedNow)).toEqual({
        permitted: true,
        sameCompany: false,
        viaGrant: false,
        canSeeExistence: true,
        canSeeCompany: true,
        canSeeRole: true,
        canSeeComp: false,
        canDownloadDoc: true,
      });

      expect(evaluateHrOfferAccess(specificOffer, unlistedHr, null, fixedNow).permitted).toBe(false);
    });
  });
});
