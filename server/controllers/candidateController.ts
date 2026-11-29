import { Request, Response } from 'express';
import { z } from 'zod';
import { PAGINATION_LIMITS } from '../config/constants.ts';
import { extractClientIp } from '../middleware/auth.ts';
import { ConsentGrant } from '../models/ConsentGrant.ts';
import { Notification } from '../models/Notification.ts';
import { CandidateOfferStatus, Offer } from '../models/Offer.ts';
import { User } from '../models/User.ts';
import { clearAnalyticsCache } from '../services/analyticsCache.ts';
import { logAudit } from '../services/auditService.ts';
import {
  computeSha256,
  readEncryptedDocument,
  saveEncryptedDocument,
} from '../services/encryptionService.ts';
import { AppError } from '../utils/AppError.ts';
import { asyncHandler } from '../utils/asyncHandler.ts';
import { parsePagination } from '../utils/pagination.ts';

export const updateProfileSchema = z.object({
  name: z.string().min(2).max(120).optional(),
  college: z.string().max(180).optional(),
  university: z.string().max(180).optional(),
  branch: z.string().max(120).optional(),
  department: z.string().max(120).optional(),
  graduationYear: z.coerce.number().int().min(1990).max(2040).optional(),
  phone: z.string().max(30).optional(),
  studentId: z.string().max(60).optional(),
  skills: z
    .union([z.array(z.string().min(1).max(60)), z.string()])
    .optional(),
});

export const updateCandidateStatusSchema = z.object({
  candidateStatus: z.enum(['Offered', 'Accepted', 'Declined', 'Withdrawn', 'Joined']),
  note: z.string().max(500).optional(),
});

export const getCandidateProfile = asyncHandler(async (req: Request, res: Response) => {
  const user = await User.findById(req.user!._id).select('-passwordHash').lean();
  res.json({ success: true, profile: user });
});

export const updateCandidateProfile = asyncHandler(async (req: Request, res: Response) => {
  const data = updateProfileSchema.parse(req.body);
  const ip = extractClientIp(req);
  const user = await User.findById(req.user!._id);
  if (!user) throw new AppError('User not found', 404, 'USER_NOT_FOUND');

  const prev = {
    name: user.name,
    college: user.college || user.university,
    branch: user.branch || user.department,
    skills: user.skills,
    phone: user.phone,
  };

  if (data.name) user.name = data.name;
  if (data.college !== undefined) {
    user.college = data.college;
    user.university = data.college;
  } else if (data.university !== undefined) {
    user.university = data.university;
    user.college = data.university;
  }
  if (data.branch !== undefined) {
    user.branch = data.branch;
    user.department = data.branch;
  } else if (data.department !== undefined) {
    user.department = data.department;
    user.branch = data.department;
  }
  if (data.graduationYear !== undefined) user.graduationYear = data.graduationYear;
  if (data.phone !== undefined) user.phone = data.phone;
  if (data.studentId !== undefined) user.studentId = data.studentId;
  if (data.skills !== undefined) {
    user.skills = Array.isArray(data.skills)
      ? data.skills.map((s) => s.trim()).filter(Boolean)
      : data.skills
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
  }

  if (req.file) {
    const saved = await saveEncryptedDocument(
      req.file.buffer,
      `RESUME-${String(user._id).slice(-6).toUpperCase()}`,
      req.file.originalname
    );
    user.resume = {
      originalName: req.file.originalname,
      mimeType: req.file.mimetype,
      size: saved.size,
      encryptedPath: saved.encryptedPath,
      iv: saved.iv,
      authTag: saved.authTag,
      sha256Hash: saved.sha256Hash,
      uploadedAt: new Date(),
    };
  }

  await user.save();

  await logAudit({
    action: 'CANDIDATE_PROFILE_UPDATED',
    actorId: user._id,
    actorRole: user.role,
    actorEmail: user.email,
    ipAddress: ip,
    targetType: 'User',
    targetId: String(user._id),
    previousValue: prev,
    newValue: {
      name: user.name,
      college: user.college,
      branch: user.branch,
      skills: user.skills,
      hasResume: Boolean(user.resume?.encryptedPath),
    },
  });

  res.json({ success: true, profile: user });
});

export const downloadCandidateResume = asyncHandler(async (req: Request, res: Response) => {
  const actor = req.user!;
  const targetUserId = req.params.userId || String(actor._id);
  const targetUser = await User.findById(targetUserId).lean();

  if (!targetUser || !targetUser.resume?.encryptedPath) {
    throw new AppError('Resume not found', 404, 'RESUME_NOT_FOUND');
  }

  const isOwner = String(targetUser._id) === String(actor._id);
  const isAdmin = actor.role === 'platform_admin';
  let hasFullConsent = false;

  if (!isOwner && !isAdmin) {
    const grant = await ConsentGrant.findOne({
      candidateId: targetUser._id,
      grantedToUserId: actor._id,
      status: 'active',
      scope: 'full_profile',
    }).lean();
    hasFullConsent = Boolean(grant);
  }

  if (!isOwner && !isAdmin && !hasFullConsent) {
    throw new AppError('Not authorized to download this resume', 403, 'FORBIDDEN');
  }

  const plaintext = await readEncryptedDocument(
    targetUser.resume.encryptedPath,
    targetUser.resume.iv,
    targetUser.resume.authTag
  );
  if (computeSha256(plaintext) !== targetUser.resume.sha256Hash) {
    throw new AppError('Resume integrity verification failed', 500, 'INTEGRITY_FAILED');
  }

  const safeName = targetUser.resume.originalName.replace(/[^a-zA-Z0-9._-]/g, '_');
  res.setHeader('Content-Type', targetUser.resume.mimeType);
  res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.send(plaintext);
});

export const getMyOffers = asyncHandler(async (req: Request, res: Response) => {
  const actor = req.user!;
  const { limit, skip } = parsePagination(req.query, {
    defaultLimit: PAGINATION_LIMITS.DEFAULT_LIMIT,
    maxLimit: PAGINATION_LIMITS.MAX_LIMIT,
  });

  const offers = await Offer.find({
    $or: [{ candidateId: actor._id }, { candidateEmail: actor.email }],
  })
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit)
    .lean();

  res.json({
    success: true,
    count: offers.length,
    offers,
  });
});

export const updateOfferCandidateStatus = asyncHandler(async (req: Request, res: Response) => {
  const actor = req.user!;
  const ip = extractClientIp(req);
  const { candidateStatus, note } = req.body as z.infer<typeof updateCandidateStatusSchema>;

  const isObjectId = /^[0-9a-fA-F]{24}$/.test(req.params.id);
  const offer = isObjectId
    ? await Offer.findById(req.params.id)
    : await Offer.findOne({ offerId: req.params.id.toUpperCase() });

  if (!offer) {
    throw new AppError('Offer not found', 404, 'OFFER_NOT_FOUND');
  }

  const isCandidateOwner =
    (offer.candidateId && String(offer.candidateId) === String(actor._id)) ||
    offer.candidateEmail === actor.email;
  const isIssuingHrOrAdmin =
    (actor.role === 'hr' || actor.role === 'company_admin') &&
    actor.companyId &&
    offer.companyId &&
    String(actor.companyId) === String(offer.companyId);

  if (!isCandidateOwner && !isIssuingHrOrAdmin && actor.role !== 'platform_admin') {
    throw new AppError('Not authorized to update offer lifecycle status', 403, 'FORBIDDEN');
  }

  if (actor.role === 'candidate') {
    const allowedCandidateStatuses: CandidateOfferStatus[] = [
      'Accepted',
      'Declined',
      'Withdrawn',
      'Joined',
    ];
    if (!allowedCandidateStatuses.includes(candidateStatus)) {
      throw new AppError(
        `Candidates can only set status to [${allowedCandidateStatuses.join(', ')}]`,
        400,
        'INVALID_STATUS_TRANSITION'
      );
    }
  }

  if (offer.status === 'Expired' || offer.status === 'Rejected') {
    throw new AppError(
      `Cannot update lifecycle status on an offer whose verification status is "${offer.status}"`,
      400,
      'OFFER_INACTIVE'
    );
  }

  const prevStatus = offer.candidateStatus;
  offer.candidateStatus = candidateStatus;
  offer.statusHistory.push({
    status: candidateStatus,
    changedBy: actor._id,
    changedByRole: actor.role,
    note,
    timestamp: new Date(),
  });
  await offer.save();

  await logAudit({
    action: 'OFFER_LIFECYCLE_STATUS_CHANGED',
    actorId: actor._id,
    actorRole: actor.role,
    actorEmail: actor.email,
    ipAddress: ip,
    targetType: 'Offer',
    targetId: offer.offerId,
    previousValue: { candidateStatus: prevStatus },
    newValue: { candidateStatus, note },
  });

  if (isCandidateOwner && offer.issuedBy) {
    await Notification.create({
      userId: offer.issuedBy,
      type: 'OFFER_VERIFIED',
      title: `Candidate updated ${offer.offerId} to ${candidateStatus}`,
      message: `${offer.candidateName} marked offer ${offer.offerId} (${offer.role}) as "${candidateStatus}".`,
      relatedOfferId: offer._id,
    });
  } else if (!isCandidateOwner && offer.candidateId) {
    await Notification.create({
      userId: offer.candidateId,
      type: 'OFFER_ISSUED',
      title: `Offer ${offer.offerId} Status: ${candidateStatus}`,
      message: `${offer.companyName} updated offer ${offer.offerId} status to "${candidateStatus}".`,
      relatedOfferId: offer._id,
    });
  }

  clearAnalyticsCache();

  res.json({
    success: true,
    offer,
  });
});
