import { Request, Response } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { PAGINATION_LIMITS } from '../config/constants.ts';
import { extractClientIp } from '../middleware/auth.ts';
import { ConsentGrant, ConsentScope } from '../models/ConsentGrant.ts';
import { ConsentRequest } from '../models/ConsentRequest.ts';
import { Notification } from '../models/Notification.ts';
import { Offer } from '../models/Offer.ts';
import { User } from '../models/User.ts';
import { logAudit } from '../services/auditService.ts';
import { AppError } from '../utils/AppError.ts';
import { asyncHandler } from '../utils/asyncHandler.ts';
import { parsePagination } from '../utils/pagination.ts';

const scopeEnum = z.enum([
  'basic_verification',
  'compensation_details',
  'document_download',
  'full_profile',
]);

export const createConsentRequestSchema = z.object({
  offerId: z.string().min(1),
  requestedScope: z.array(scopeEnum).min(1),
  reason: z.string().min(3).max(500),
});

export const respondConsentRequestSchema = z.object({
  decision: z.enum(['approved', 'rejected']),
  grantedScope: z.array(scopeEnum).optional(),
  expiresInDays: z.number().int().min(1).max(365).optional(),
});

export const createDirectConsentGrantSchema = z.object({
  offerId: z.string().min(1),
  grantedToUserId: z.string().min(1),
  scope: z.array(scopeEnum).min(1),
  purpose: z.string().max(300).optional(),
  expiresInDays: z.number().int().min(1).max(365).optional(),
});

export const updateOfferConsentSettingsSchema = z.object({
  mode: z.enum(['all_verified_hr', 'specific_company', 'private']),
  allowedCompanyIds: z.array(z.string()).default([]),
  visibility: z.object({
    existence: z.boolean().default(true),
    company: z.boolean().default(true),
    role: z.boolean().default(true),
    ctcBreakdown: z.boolean().default(false),
    documentDownload: z.boolean().default(false),
  }),
});

async function resolveOffer(idOrCode: string) {
  const isObjectId = /^[0-9a-fA-F]{24}$/.test(idOrCode);
  return isObjectId
    ? Offer.findById(idOrCode)
    : Offer.findOne({ offerId: idOrCode.toUpperCase() });
}

async function resolveOfferLean(idOrCode: string) {
  const isObjectId = /^[0-9a-fA-F]{24}$/.test(idOrCode);
  return isObjectId
    ? Offer.findById(idOrCode).lean()
    : Offer.findOne({ offerId: idOrCode.toUpperCase() }).lean();
}

export const updateOfferConsentSettings = asyncHandler(async (req: Request, res: Response) => {
  const { offerId } = req.params;
  const data = req.body as z.infer<typeof updateOfferConsentSettingsSchema>;
  const ip = extractClientIp(req);

  const offer = await resolveOffer(offerId);
  if (!offer) {
    throw new AppError('Offer not found', 404, 'OFFER_NOT_FOUND');
  }

  const isOwner =
    (offer.candidateId && String(offer.candidateId) === String(req.user!._id)) ||
    offer.candidateEmail === req.user!.email;

  if (!isOwner && req.user!.role !== 'platform_admin') {
    throw new AppError('Only the candidate owner can configure per-offer consent settings', 403, 'FORBIDDEN');
  }

  const prevSettings = offer.consentSettings;
  offer.consentSettings = {
    mode: data.mode,
    allowedCompanyIds: data.allowedCompanyIds.map((id) => new mongoose.Types.ObjectId(id)),
    visibility: data.visibility,
    updatedAt: new Date(),
  };
  await offer.save();

  await logAudit({
    action: 'CONSENT_SETTINGS_UPDATED',
    actorId: req.user!._id,
    actorRole: req.user!.role,
    actorEmail: req.user!.email,
    ipAddress: ip,
    targetType: 'Offer',
    targetId: offer.offerId,
    previousValue: prevSettings,
    newValue: offer.consentSettings,
  });

  res.json({
    success: true,
    offerId: offer.offerId,
    consentSettings: offer.consentSettings,
  });
});

export const requestConsent = asyncHandler(async (req: Request, res: Response) => {
  const data = req.body as z.infer<typeof createConsentRequestSchema>;
  const ip = extractClientIp(req);

  const offer = await resolveOffer(data.offerId);
  if (!offer) {
    throw new AppError('Offer not found', 404, 'OFFER_NOT_FOUND');
  }

  let candidateId = offer.candidateId;
  if (!candidateId) {
    const candidateUser = await User.findOne({ email: offer.candidateEmail });
    if (candidateUser) {
      candidateId = candidateUser._id;
      offer.candidateId = candidateUser._id;
      await offer.save();
    }
  }

  if (!candidateId) {
    throw new AppError(
      'Candidate has not registered an account on Signet yet to approve consent requests',
      400,
      'CANDIDATE_NOT_REGISTERED'
    );
  }

  const request = await ConsentRequest.create({
    offerId: offer._id,
    candidateId,
    requesterId: req.user!._id,
    requesterCompanyId: req.user!.companyId,
    requestedScope: data.requestedScope,
    reason: data.reason,
  });

  await Notification.create({
    userId: candidateId,
    type: 'CONSENT_REQUESTED',
    title: 'New Consent Request',
    message: `${req.user!.name} requested [${data.requestedScope.join(', ')}] access for offer ${offer.offerId}.`,
    relatedOfferId: offer._id,
    relatedEntityId: request._id,
  });

  await logAudit({
    action: 'CONSENT_REQUESTED',
    actorId: req.user!._id,
    actorRole: req.user!.role,
    actorEmail: req.user!.email,
    ipAddress: ip,
    targetType: 'ConsentRequest',
    targetId: String(request._id),
    newValue: {
      offerId: offer.offerId,
      requestedScope: data.requestedScope,
      candidateId,
    },
  });

  res.status(201).json({
    success: true,
    consentRequest: request,
  });
});

export const listConsentRequests = asyncHandler(async (req: Request, res: Response) => {
  const filter: Record<string, unknown> = {};
  if (req.user!.role === 'candidate') {
    filter.candidateId = req.user!._id;
  } else if (req.user!.role === 'hr' || req.user!.role === 'company_admin') {
    filter.requesterId = req.user!._id;
  }

  const { limit, skip } = parsePagination(req.query, {
    defaultLimit: PAGINATION_LIMITS.DEFAULT_LIMIT,
    maxLimit: PAGINATION_LIMITS.MAX_LIMIT,
  });

  const requests = await ConsentRequest.find(filter)
    .populate('offerId', 'offerId companyName role status')
    .populate('requesterId', 'name email role')
    .populate('requesterCompanyId', 'name domain')
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit)
    .lean();

  res.json({
    success: true,
    count: requests.length,
    requests,
  });
});

export const respondConsentRequest = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  const data = req.body as z.infer<typeof respondConsentRequestSchema>;
  const ip = extractClientIp(req);

  const consentReq = await ConsentRequest.findById(id);
  if (!consentReq) {
    throw new AppError('Consent request not found', 404, 'CONSENT_REQUEST_NOT_FOUND');
  }

  if (
    String(consentReq.candidateId) !== String(req.user!._id) &&
    req.user!.role !== 'platform_admin'
  ) {
    throw new AppError('Only the candidate owner can respond to this consent request', 403, 'FORBIDDEN');
  }

  if (consentReq.status !== 'pending') {
    throw new AppError(`Consent request already ${consentReq.status}`, 400, 'ALREADY_RESPONDED');
  }

  const prevStatus = consentReq.status;
  consentReq.status = data.decision;
  consentReq.respondedAt = new Date();

  let grant = null;
  if (data.decision === 'approved') {
    const scopeToGrant: ConsentScope[] = data.grantedScope?.length
      ? data.grantedScope
      : consentReq.requestedScope;
    const expiresAt = data.expiresInDays
      ? new Date(Date.now() + data.expiresInDays * 24 * 60 * 60 * 1000)
      : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

    grant = await ConsentGrant.create({
      offerId: consentReq.offerId,
      candidateId: consentReq.candidateId,
      grantedToUserId: consentReq.requesterId,
      grantedToCompanyId: consentReq.requesterCompanyId,
      scope: scopeToGrant,
      status: 'active',
      purpose: consentReq.reason,
      expiresAt,
    });
    consentReq.grantId = grant._id;

    await Notification.create({
      userId: consentReq.requesterId,
      type: 'CONSENT_GRANTED',
      title: 'Consent Request Approved',
      message: `Candidate approved [${scopeToGrant.join(', ')}] access.`,
      relatedOfferId: consentReq.offerId,
      relatedEntityId: grant._id,
    });

    await logAudit({
      action: 'CONSENT_GRANTED',
      actorId: req.user!._id,
      actorRole: req.user!.role,
      actorEmail: req.user!.email,
      ipAddress: ip,
      targetType: 'ConsentGrant',
      targetId: String(grant._id),
      newValue: {
        offerId: consentReq.offerId,
        grantedToUserId: consentReq.requesterId,
        scope: scopeToGrant,
      },
    });
  }

  await consentReq.save();

  await logAudit({
    action: data.decision === 'approved' ? 'CONSENT_REQUEST_APPROVED' : 'CONSENT_REQUEST_REJECTED',
    actorId: req.user!._id,
    actorRole: req.user!.role,
    actorEmail: req.user!.email,
    ipAddress: ip,
    targetType: 'ConsentRequest',
    targetId: String(consentReq._id),
    previousValue: { status: prevStatus },
    newValue: { status: consentReq.status, grantId: consentReq.grantId },
  });

  res.json({
    success: true,
    consentRequest: consentReq,
    grant,
  });
});

export const grantConsent = asyncHandler(async (req: Request, res: Response) => {
  const data = req.body as z.infer<typeof createDirectConsentGrantSchema>;
  const ip = extractClientIp(req);

  const offer = await resolveOfferLean(data.offerId);
  if (!offer) {
    throw new AppError('Offer not found', 404, 'OFFER_NOT_FOUND');
  }

  const isOwner =
    (offer.candidateId && String(offer.candidateId) === String(req.user!._id)) ||
    offer.candidateEmail === req.user!.email;

  if (!isOwner) {
    throw new AppError('Only the candidate owner can grant consent for this offer', 403, 'FORBIDDEN');
  }

  const targetUser = await User.findById(data.grantedToUserId).lean();
  if (!targetUser) {
    throw new AppError('Recipient user not found', 404, 'USER_NOT_FOUND');
  }

  const expiresAt = data.expiresInDays
    ? new Date(Date.now() + data.expiresInDays * 24 * 60 * 60 * 1000)
    : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

  const grant = await ConsentGrant.create({
    offerId: offer._id,
    candidateId: req.user!._id,
    grantedToUserId: targetUser._id,
    grantedToCompanyId: targetUser.companyId,
    scope: data.scope,
    status: 'active',
    purpose: data.purpose || 'Direct candidate consent grant',
    expiresAt,
  });

  await Notification.create({
    userId: targetUser._id,
    type: 'CONSENT_GRANTED',
    title: 'New Consent Access Granted',
    message: `${req.user!.name} granted you [${data.scope.join(', ')}] access to offer ${offer.offerId}.`,
    relatedOfferId: offer._id,
    relatedEntityId: grant._id,
  });

  await logAudit({
    action: 'CONSENT_GRANTED',
    actorId: req.user!._id,
    actorRole: req.user!.role,
    actorEmail: req.user!.email,
    ipAddress: ip,
    targetType: 'ConsentGrant',
    targetId: String(grant._id),
    newValue: {
      offerId: offer.offerId,
      grantedToUserId: targetUser._id,
      scope: data.scope,
    },
  });

  res.status(201).json({
    success: true,
    grant,
  });
});

export const listConsentGrants = asyncHandler(async (req: Request, res: Response) => {
  const filter: Record<string, unknown> = {};
  if (req.user!.role === 'candidate') {
    filter.candidateId = req.user!._id;
  } else if (req.user!.role === 'hr' || req.user!.role === 'company_admin') {
    filter.grantedToUserId = req.user!._id;
  }

  const { limit, skip } = parsePagination(req.query, {
    defaultLimit: PAGINATION_LIMITS.DEFAULT_LIMIT,
    maxLimit: PAGINATION_LIMITS.MAX_LIMIT,
  });

  const grants = await ConsentGrant.find(filter)
    .populate('offerId', 'offerId companyName role status')
    .populate('grantedToUserId', 'name email role')
    .populate('grantedToCompanyId', 'name domain')
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit)
    .lean();

  res.json({
    success: true,
    count: grants.length,
    grants,
  });
});

export const revokeConsent = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  const ip = extractClientIp(req);

  const grant = await ConsentGrant.findById(id);
  if (!grant) {
    throw new AppError('Consent grant not found', 404, 'CONSENT_GRANT_NOT_FOUND');
  }

  if (
    String(grant.candidateId) !== String(req.user!._id) &&
    req.user!.role !== 'platform_admin'
  ) {
    throw new AppError('Only the candidate owner can revoke this consent grant', 403, 'FORBIDDEN');
  }

  if (grant.status === 'revoked') {
    throw new AppError('Consent grant is already revoked', 400, 'ALREADY_REVOKED');
  }

  const prevStatus = grant.status;
  grant.status = 'revoked';
  grant.revokedAt = new Date();
  await grant.save();

  await Notification.create({
    userId: grant.grantedToUserId,
    type: 'CONSENT_REVOKED',
    title: 'Consent Access Revoked',
    message: 'Candidate has revoked your access grant to their offer details.',
    relatedOfferId: grant.offerId,
    relatedEntityId: grant._id,
  });

  await logAudit({
    action: 'CONSENT_REVOKED',
    actorId: req.user!._id,
    actorRole: req.user!.role,
    actorEmail: req.user!.email,
    ipAddress: ip,
    targetType: 'ConsentGrant',
    targetId: String(grant._id),
    previousValue: { status: prevStatus },
    newValue: { status: 'revoked', revokedAt: grant.revokedAt },
  });

  res.json({
    success: true,
    grant,
  });
});
