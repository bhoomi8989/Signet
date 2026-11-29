import { Request } from 'express';
import { ConsentGrant, ConsentScope, IConsentGrant } from '../models/ConsentGrant.ts';
import { IOffer, IOfferConsentSettings } from '../models/Offer.ts';

export interface ConsentOfferContext {
  _id?: unknown;
  companyId?: unknown;
  consentSettings?: IOfferConsentSettings;
}

export interface ConsentActorContext {
  role: string;
  hrVerificationStatus?: string;
  companyId?: unknown;
}

export interface ConsentGrantLike {
  status: 'active' | 'revoked' | 'expired';
  expiresAt?: Date | string | null;
  scope: ConsentScope[];
}

export interface HrOfferAccessResult {
  permitted: boolean;
  sameCompany: boolean;
  viaGrant: boolean;
  canSeeExistence: boolean;
  canSeeCompany: boolean;
  canSeeRole: boolean;
  canSeeComp: boolean;
  canDownloadDoc: boolean;
}

/**
 * Checks whether a ConsentGrant record is currently active and unexpired.
 */
export function isGrantActive(
  grant: Pick<ConsentGrantLike, 'status' | 'expiresAt'> | null | undefined,
  now: Date = new Date()
): boolean {
  if (!grant || grant.status !== 'active') {
    return false;
  }
  if (!grant.expiresAt) {
    return true;
  }
  return new Date(grant.expiresAt).getTime() > now.getTime();
}

/**
 * Queries MongoDB for an active, unexpired ConsentGrant given an offer ObjectId and user ID.
 */
export async function getActiveGrant(offerId: IOffer['_id'], userId: string) {
  return ConsentGrant.findOne({
    offerId,
    grantedToUserId: userId,
    status: 'active',
    $or: [{ expiresAt: { $exists: false } }, { expiresAt: null }, { expiresAt: { $gt: new Date() } }],
  }).lean();
}

/**
 * Evaluates per-offer consent visibility rules for a verified HR or Company Admin actor.
 * Priority order:
 * 1. Same issuing company gets full visibility.
 * 2. Active non-expired ConsentGrant overrides private settings with granted scopes.
 * 3. Per-offer consentSettings (`all_verified_hr` or `specific_company`) governs field-level visibility.
 */
export function evaluateHrOfferAccess(
  offer: ConsentOfferContext,
  actor: ConsentActorContext | NonNullable<Request['user']>,
  grant?: ConsentGrantLike | IConsentGrant | null,
  now: Date = new Date()
): HrOfferAccessResult {
  const isSameCompany = Boolean(
    actor.companyId && offer.companyId && String(actor.companyId) === String(offer.companyId)
  );

  if (isSameCompany) {
    return {
      permitted: true,
      sameCompany: true,
      viaGrant: false,
      canSeeExistence: true,
      canSeeCompany: true,
      canSeeRole: true,
      canSeeComp: true,
      canDownloadDoc: true,
    };
  }

  const isVerifiedHrOrAdmin =
    actor.role === 'company_admin' ||
    (actor.role === 'hr' && actor.hrVerificationStatus === 'approved');

  if (!isVerifiedHrOrAdmin) {
    return {
      permitted: false,
      sameCompany: false,
      viaGrant: false,
      canSeeExistence: false,
      canSeeCompany: false,
      canSeeRole: false,
      canSeeComp: false,
      canDownloadDoc: false,
    };
  }

  if (isGrantActive(grant, now) && grant) {
    const hasComp =
      grant.scope.includes('compensation_details') || grant.scope.includes('full_profile');
    const hasDoc =
      grant.scope.includes('document_download') || grant.scope.includes('full_profile');

    return {
      permitted: true,
      sameCompany: false,
      viaGrant: true,
      canSeeExistence: true,
      canSeeCompany: true,
      canSeeRole: true,
      canSeeComp: hasComp,
      canDownloadDoc: hasDoc,
    };
  }

  const settings = offer.consentSettings;
  if (!settings || settings.mode === 'private') {
    return {
      permitted: false,
      sameCompany: false,
      viaGrant: false,
      canSeeExistence: false,
      canSeeCompany: false,
      canSeeRole: false,
      canSeeComp: false,
      canDownloadDoc: false,
    };
  }

  const modeAllowed =
    settings.mode === 'all_verified_hr' ||
    (settings.mode === 'specific_company' &&
      Boolean(actor.companyId) &&
      settings.allowedCompanyIds.some((cid) => String(cid) === String(actor.companyId)));

  if (!modeAllowed || settings.visibility?.existence === false) {
    return {
      permitted: false,
      sameCompany: false,
      viaGrant: false,
      canSeeExistence: false,
      canSeeCompany: false,
      canSeeRole: false,
      canSeeComp: false,
      canDownloadDoc: false,
    };
  }

  return {
    permitted: true,
    sameCompany: false,
    viaGrant: false,
    canSeeExistence: true,
    canSeeCompany: settings.visibility?.company ?? true,
    canSeeRole: settings.visibility?.role ?? true,
    canSeeComp: Boolean(settings.visibility?.ctcBreakdown),
    canDownloadDoc: Boolean(settings.visibility?.documentDownload),
  };
}
