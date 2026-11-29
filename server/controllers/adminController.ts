import { Request, Response } from 'express';
import { z } from 'zod';
import { PAGINATION_LIMITS } from '../config/constants.ts';
import { extractClientIp } from '../middleware/auth.ts';
import { Appeal } from '../models/Appeal.ts';
import { AuditLog } from '../models/AuditLog.ts';
import { BlacklistEntry } from '../models/BlacklistEntry.ts';
import { Company } from '../models/Company.ts';
import { FraudReport, IEvidenceFile } from '../models/FraudReport.ts';
import { LedgerBlock } from '../models/LedgerBlock.ts';
import { Notification } from '../models/Notification.ts';
import { Offer } from '../models/Offer.ts';
import { User } from '../models/User.ts';
import { clearAnalyticsCache } from '../services/analyticsCache.ts';
import { logAudit, verifyAuditChain } from '../services/auditService.ts';
import { expireOutdatedOffers } from '../services/cronService.ts';
import {
  computeSha256,
  readEncryptedDocument,
  saveEncryptedDocument,
} from '../services/encryptionService.ts';
import { verifyLedgerChain } from '../services/ledgerService.ts';
import { AppError } from '../utils/AppError.ts';
import { asyncHandler } from '../utils/asyncHandler.ts';
import { parsePagination } from '../utils/pagination.ts';

export const createFraudReportSchema = z.object({
  offerId: z.string().optional(),
  targetType: z.enum(['offer', 'hr', 'company', 'candidate']).default('offer'),
  targetUserId: z.string().optional(),
  targetCompanyId: z.string().optional(),
  category: z
    .enum([
      'forged_document',
      'inflated_ctc',
      'fake_company',
      'duplicate_offer',
      'impersonation',
      'other',
    ])
    .default('other'),
  reason: z.string().min(5).max(1500),
  evidence: z.string().max(3000).optional(),
});

export const resolveFraudReportSchema = z.object({
  status: z.enum([
    'Submitted',
    'Under Review',
    'Evidence Requested',
    'Verified Fraud',
    'Dismissed',
  ]),
  resolutionNotes: z.string().max(1000).optional(),
  internalNote: z.string().max(1000).optional(),
  requestedInfoMessage: z.string().max(1000).optional(),
});

export const provideEvidenceSchema = z.object({
  additionalEvidence: z.string().min(3).max(3000),
});

export const createBlacklistSchema = z.object({
  targetType: z.enum(['user', 'company']),
  userId: z.string().optional(),
  companyId: z.string().optional(),
  fraudReportId: z.string().min(1, 'Verified Fraud report ID is required to blacklist'),
  reason: z.string().min(5).max(1000),
  evidence: z.string().max(2000).optional(),
  evidenceLinks: z.array(z.string()).default([]),
  durationType: z.enum(['temporary', 'permanent']).default('permanent'),
  durationDays: z.coerce.number().int().min(1).max(3650).optional(),
});

export const liftBlacklistSchema = z.object({
  liftReason: z.string().max(500).optional(),
});

export const createAppealSchema = z.object({
  blacklistEntryId: z.string().optional(),
  email: z.string().email().toLowerCase(),
  reason: z.string().min(5).max(1500),
  supportingDetails: z.string().max(3000).optional(),
});

export const reviewAppealSchema = z.object({
  decision: z.enum(['approved', 'rejected']),
  reviewNotes: z.string().max(1000).optional(),
});

async function saveUploadedEvidence(files: Express.Multer.File[] | undefined, prefix: string): Promise<IEvidenceFile[]> {
  if (!files || files.length === 0) return [];
  const savedList: IEvidenceFile[] = [];
  for (const f of files) {
    const saved = await saveEncryptedDocument(f.buffer, prefix, f.originalname);
    savedList.push({
      originalName: f.originalname,
      mimeType: f.mimetype,
      size: saved.size,
      encryptedPath: saved.encryptedPath,
      iv: saved.iv,
      authTag: saved.authTag,
      sha256Hash: saved.sha256Hash,
      uploadedAt: new Date(),
    });
  }
  return savedList;
}

export const createFraudReport = asyncHandler(async (req: Request, res: Response) => {
  const data = createFraudReportSchema.parse(req.body);
  const ip = extractClientIp(req);

  let resolvedOfferId = undefined;
  let targetCompanyId = data.targetCompanyId;
  let targetUserId = data.targetUserId;

  if (data.offerId) {
    const isObjectId = /^[0-9a-fA-F]{24}$/.test(data.offerId);
    const offer = isObjectId
      ? await Offer.findById(data.offerId).lean()
      : await Offer.findOne({ offerId: data.offerId.toUpperCase() }).lean();
    if (!offer) throw new AppError('Referenced offer not found', 404, 'OFFER_NOT_FOUND');
    resolvedOfferId = offer._id;
    if (!targetCompanyId && offer.companyId) targetCompanyId = String(offer.companyId);
    if (!targetUserId && offer.issuedBy) targetUserId = String(offer.issuedBy);
  }

  const evidenceFiles = await saveUploadedEvidence(
    req.files as Express.Multer.File[] | undefined,
    `EVID-${Date.now().toString(36).toUpperCase()}`
  );

  const report = await FraudReport.create({
    offerId: resolvedOfferId,
    reportedBy: req.user!._id,
    reporterRole: req.user!.role,
    targetType: data.targetType,
    targetUserId,
    targetCompanyId,
    category: data.category,
    reason: data.reason,
    evidence: data.evidence,
    evidenceFiles,
    status: 'Submitted',
  });

  await logAudit({
    action: 'FRAUD_REPORT_CREATED',
    actorId: req.user!._id,
    actorRole: req.user!.role,
    actorEmail: req.user!.email,
    ipAddress: ip,
    targetType: 'FraudReport',
    targetId: String(report._id),
    newValue: {
      targetType: report.targetType,
      category: report.category,
      status: report.status,
      evidenceFileCount: evidenceFiles.length,
    },
  });

  res.status(201).json({ success: true, report });
});

export const listFraudReports = asyncHandler(async (req: Request, res: Response) => {
  const filter: Record<string, unknown> = {};
  if (req.user!.role !== 'platform_admin') {
    filter.reportedBy = req.user!._id;
  } else if (req.query.status) {
    filter.status = String(req.query.status);
  }

  const { limit, skip } = parsePagination(req.query, {
    defaultLimit: PAGINATION_LIMITS.DEFAULT_LIMIT,
    maxLimit: PAGINATION_LIMITS.MAX_LIMIT,
  });

  const reports = await FraudReport.find(filter)
    .populate(
      'offerId',
      'offerId companyName role status fraudRiskScore candidateId candidateName candidateEmail issuedBy uploadedBy'
    )
    .populate('reportedBy', 'name email role')
    .populate('targetUserId', 'name email role')
    .populate('targetCompanyId', 'name domain')
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit)
    .lean();

  res.json({ success: true, count: reports.length, reports });
});

export const downloadFraudEvidence = asyncHandler(async (req: Request, res: Response) => {
  const report = await FraudReport.findById(req.params.id).lean();
  if (!report) throw new AppError('Fraud report not found', 404, 'REPORT_NOT_FOUND');

  const isReporter = String(report.reportedBy) === String(req.user!._id);
  if (!isReporter && req.user!.role !== 'platform_admin') {
    throw new AppError('Not authorized to download fraud evidence', 403, 'FORBIDDEN');
  }

  const idx = Number(req.params.fileIndex);
  const file = report.evidenceFiles[idx];
  if (!file) throw new AppError('Evidence file not found', 404, 'EVIDENCE_NOT_FOUND');

  const plaintext = await readEncryptedDocument(file.encryptedPath, file.iv, file.authTag);
  if (computeSha256(plaintext) !== file.sha256Hash) {
    throw new AppError('Evidence integrity check failed', 500, 'INTEGRITY_FAILED');
  }

  const safeName = file.originalName.replace(/[^a-zA-Z0-9._-]/g, '_');
  res.setHeader('Content-Type', file.mimeType);
  res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.send(plaintext);
});

export const resolveFraudReport = asyncHandler(async (req: Request, res: Response) => {
  const data = resolveFraudReportSchema.parse(req.body);
  const ip = extractClientIp(req);

  const report = await FraudReport.findById(req.params.id);
  if (!report) throw new AppError('Fraud report not found', 404, 'REPORT_NOT_FOUND');

  const prevStatus = report.status;
  report.status = data.status;
  if (data.resolutionNotes) report.resolutionNotes = data.resolutionNotes;
  if (data.requestedInfoMessage) report.requestedInfoMessage = data.requestedInfoMessage;

  if (data.internalNote) {
    report.internalNotes.push({
      note: data.internalNote,
      addedBy: req.user!._id,
      addedByEmail: req.user!.email,
      createdAt: new Date(),
    });
  }

  if (data.status === 'Verified Fraud' || data.status === 'Dismissed') {
    report.resolvedBy = req.user!._id;
    report.resolvedAt = new Date();
  }
  await report.save();

  await Notification.create({
    userId: report.reportedBy,
    type: 'FRAUD_ALERT',
    title: `Fraud Report Updated: ${report.status}`,
    message:
      data.status === 'Evidence Requested'
        ? `Admin requested additional evidence: ${data.requestedInfoMessage || 'Please upload supporting details.'}`
        : `Your fraud report status changed from "${prevStatus}" to "${report.status}".`,
    relatedEntityId: report._id,
  });

  await logAudit({
    action: 'FRAUD_REPORT_UPDATED',
    actorId: req.user!._id,
    actorRole: req.user!.role,
    actorEmail: req.user!.email,
    ipAddress: ip,
    targetType: 'FraudReport',
    targetId: String(report._id),
    previousValue: { status: prevStatus },
    newValue: {
      status: report.status,
      resolutionNotes: report.resolutionNotes,
      requestedInfoMessage: report.requestedInfoMessage,
    },
  });

  clearAnalyticsCache();

  res.json({ success: true, report });
});

export const provideFraudEvidence = asyncHandler(async (req: Request, res: Response) => {
  const data = provideEvidenceSchema.parse(req.body);
  const ip = extractClientIp(req);

  const report = await FraudReport.findById(req.params.id);
  if (!report) throw new AppError('Fraud report not found', 404, 'REPORT_NOT_FOUND');

  if (String(report.reportedBy) !== String(req.user!._id) && req.user!.role !== 'platform_admin') {
    throw new AppError('Only the reporter can submit additional evidence', 403, 'FORBIDDEN');
  }

  const extraFiles = await saveUploadedEvidence(
    req.files as Express.Multer.File[] | undefined,
    `EVID-${Date.now().toString(36).toUpperCase()}`
  );

  report.evidence = report.evidence
    ? `${report.evidence}\n[Supplement]: ${data.additionalEvidence}`
    : data.additionalEvidence;
  report.evidenceFiles.push(...extraFiles);
  if (report.status === 'Evidence Requested') {
    report.status = 'Under Review';
  }
  await report.save();

  await logAudit({
    action: 'FRAUD_EVIDENCE_SUBMITTED',
    actorId: req.user!._id,
    actorRole: req.user!.role,
    actorEmail: req.user!.email,
    ipAddress: ip,
    targetType: 'FraudReport',
    targetId: String(report._id),
    newValue: { status: report.status, addedFiles: extraFiles.length },
  });

  res.json({ success: true, report });
});

export const blacklistTarget = asyncHandler(async (req: Request, res: Response) => {
  const data = createBlacklistSchema.parse(req.body);
  const ip = extractClientIp(req);

  // Enforce: Blacklist ONLY after Verified Fraud with evidence
  const report = await FraudReport.findById(data.fraudReportId).lean();
  if (!report) {
    throw new AppError('Referenced fraud report not found', 404, 'REPORT_NOT_FOUND');
  }
  if (report.status !== 'Verified Fraud') {
    throw new AppError(
      `Cannot blacklist entity: Fraud report status is "${report.status}". Blacklisting is only allowed after "Verified Fraud" status.`,
      400,
      'VERIFIED_FRAUD_REQUIRED'
    );
  }
  const hasEvidence =
    Boolean(report.evidence && report.evidence.trim().length > 0) ||
    report.evidenceFiles.length > 0 ||
    Boolean(data.evidence && data.evidence.trim().length > 0) ||
    data.evidenceLinks.length > 0;

  if (!hasEvidence) {
    throw new AppError(
      'Cannot blacklist without documented evidence attached to the verified fraud report',
      400,
      'EVIDENCE_REQUIRED'
    );
  }

  const expiresAt =
    data.durationType === 'temporary'
      ? new Date(Date.now() + (data.durationDays || 90) * 24 * 60 * 60 * 1000)
      : undefined;

  if (data.targetType === 'user') {
    if (!data.userId) {
      throw new AppError('userId is required when blacklisting a user', 400, 'USER_ID_REQUIRED');
    }
    const targetUser = await User.findById(data.userId);
    if (!targetUser) throw new AppError('User not found', 404, 'USER_NOT_FOUND');
    if (String(targetUser._id) === String(req.user!._id)) {
      throw new AppError('Cannot blacklist your own admin account', 400, 'SELF_BLACKLIST_BLOCKED');
    }

    const entry = await BlacklistEntry.create({
      targetType: 'user',
      userId: targetUser._id,
      targetEmail: targetUser.email,
      targetName: targetUser.name,
      fraudReportId: report._id,
      reasonCategory: report.category,
      reason: data.reason,
      evidence: data.evidence || report.evidence,
      evidenceLinks: data.evidenceLinks,
      blacklistedBy: req.user!._id,
      durationType: data.durationType,
      expiresAt,
      decidedAt: new Date(),
      status: 'active',
      appealUrl: '/api/appeals',
    });

    targetUser.isBlacklisted = true;
    targetUser.blacklistReason = data.reason;
    targetUser.blacklistEntryId = entry._id;
    await targetUser.save();

    await Notification.create({
      userId: targetUser._id,
      type: 'BLACKLIST_UPDATE',
      title: 'Account Blacklisted',
      message: `Your account was blacklisted (${data.durationType}) due to Verified Fraud: ${data.reason}`,
      relatedEntityId: entry._id,
    });

    await logAudit({
      action: 'BLACKLIST_DECISION',
      actorId: req.user!._id,
      actorRole: req.user!.role,
      actorEmail: req.user!.email,
      ipAddress: ip,
      targetType: 'User',
      targetId: String(targetUser._id),
      previousValue: { isBlacklisted: false },
      newValue: {
        isBlacklisted: true,
        fraudReportId: report._id,
        durationType: data.durationType,
        reason: data.reason,
        blacklistEntryId: entry._id,
      },
    });

    clearAnalyticsCache();

    return res.status(201).json({ success: true, entry });
  }

  if (!data.companyId) {
    throw new AppError('companyId is required when blacklisting a company', 400, 'COMPANY_ID_REQUIRED');
  }
  const targetCompany = await Company.findById(data.companyId);
  if (!targetCompany) throw new AppError('Company not found', 404, 'COMPANY_NOT_FOUND');

  const entry = await BlacklistEntry.create({
    targetType: 'company',
    companyId: targetCompany._id,
    targetName: targetCompany.name,
    fraudReportId: report._id,
    reasonCategory: report.category,
    reason: data.reason,
    evidence: data.evidence || report.evidence,
    evidenceLinks: data.evidenceLinks,
    blacklistedBy: req.user!._id,
    durationType: data.durationType,
    expiresAt,
    decidedAt: new Date(),
    status: 'active',
    appealUrl: '/api/appeals',
  });

  targetCompany.isBlacklisted = true;
  targetCompany.blacklistReason = data.reason;
  targetCompany.blacklistEntryId = entry._id;
  await targetCompany.save();

  await logAudit({
    action: 'BLACKLIST_DECISION',
    actorId: req.user!._id,
    actorRole: req.user!.role,
    actorEmail: req.user!.email,
    ipAddress: ip,
    targetType: 'Company',
    targetId: String(targetCompany._id),
    previousValue: { isBlacklisted: false },
    newValue: {
      isBlacklisted: true,
      fraudReportId: report._id,
      durationType: data.durationType,
      reason: data.reason,
      blacklistEntryId: entry._id,
    },
  });

  clearAnalyticsCache();

  return res.status(201).json({ success: true, entry });
});

export const listBlacklist = asyncHandler(async (req: Request, res: Response) => {
  const { limit, skip } = parsePagination(req.query, {
    defaultLimit: PAGINATION_LIMITS.DEFAULT_LIMIT,
    maxLimit: PAGINATION_LIMITS.MAX_LIMIT,
  });

  const entries = await BlacklistEntry.find()
    .populate('userId', 'name email role')
    .populate('companyId', 'name domain')
    .populate('fraudReportId', 'category status')
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit)
    .lean();
  res.json({ success: true, count: entries.length, entries });
});

export const getPublicSafeBlacklistRegistry = asyncHandler(async (req: Request, res: Response) => {
  const { limit, skip } = parsePagination(req.query, {
    defaultLimit: PAGINATION_LIMITS.DEFAULT_LIMIT,
    maxLimit: PAGINATION_LIMITS.MAX_LIMIT,
  });

  const entries = await BlacklistEntry.find({ status: 'active' })
    .select('targetName targetType reasonCategory decidedAt durationType status')
    .sort({ decidedAt: -1 })
    .skip(skip)
    .limit(limit)
    .lean();

  const registry = entries.map((e) => ({
    entityName: e.targetName || 'Redacted Entity',
    targetType: e.targetType,
    reasonCategory: e.reasonCategory,
    date: e.decidedAt,
    durationType: e.durationType,
    status: e.status,
  }));

  res.json({
    success: true,
    count: registry.length,
    registry,
  });
});

export const liftBlacklist = asyncHandler(async (req: Request, res: Response) => {
  const { liftReason } = req.body as z.infer<typeof liftBlacklistSchema>;
  const ip = extractClientIp(req);

  const entry = await BlacklistEntry.findById(req.params.id);
  if (!entry) throw new AppError('Blacklist entry not found', 404, 'BLACKLIST_NOT_FOUND');

  entry.status = 'lifted';
  entry.liftedBy = req.user!._id;
  entry.liftedAt = new Date();
  entry.liftReason = liftReason || 'Lifted by Platform Admin';
  await entry.save();

  if (entry.targetType === 'user' && entry.userId) {
    await User.findByIdAndUpdate(entry.userId, {
      isBlacklisted: false,
      blacklistReason: undefined,
      blacklistEntryId: undefined,
    });
  } else if (entry.targetType === 'company' && entry.companyId) {
    await Company.findByIdAndUpdate(entry.companyId, {
      isBlacklisted: false,
      blacklistReason: undefined,
      blacklistEntryId: undefined,
    });
  }

  await logAudit({
    action: 'BLACKLIST_LIFTED',
    actorId: req.user!._id,
    actorRole: req.user!.role,
    actorEmail: req.user!.email,
    ipAddress: ip,
    targetType: 'BlacklistEntry',
    targetId: String(entry._id),
    previousValue: { status: 'active' },
    newValue: { status: 'lifted', liftReason: entry.liftReason },
  });

  clearAnalyticsCache();

  res.json({ success: true, entry });
});

export const submitAppeal = asyncHandler(async (req: Request, res: Response) => {
  const data = createAppealSchema.parse(req.body);
  const ip = extractClientIp(req);

  let entry = data.blacklistEntryId
    ? await BlacklistEntry.findById(data.blacklistEntryId).lean()
    : null;

  const user = await User.findOne({ email: data.email.toLowerCase() }).lean();
  if (!entry && user?.blacklistEntryId) {
    entry = await BlacklistEntry.findById(user.blacklistEntryId).lean();
  }
  if (!entry && user?.companyId) {
    const company = await Company.findById(user.companyId).lean();
    if (company?.blacklistEntryId) {
      entry = await BlacklistEntry.findById(company.blacklistEntryId).lean();
    }
  }

  if (!entry || entry.status !== 'active') {
    throw new AppError(
      'Active blacklist entry not found for the provided appeal details',
      404,
      'ACTIVE_BLACKLIST_NOT_FOUND'
    );
  }

  const evidenceFiles = await saveUploadedEvidence(
    req.files as Express.Multer.File[] | undefined,
    `APPEAL-${Date.now().toString(36).toUpperCase()}`
  );

  const appeal = await Appeal.create({
    blacklistEntryId: entry._id,
    appellantUserId: entry.userId || user?._id,
    appellantCompanyId: entry.companyId || user?.companyId,
    appellantEmail: data.email.toLowerCase(),
    reason: data.reason,
    supportingDetails: data.supportingDetails,
    evidenceFiles,
  });

  await logAudit({
    action: 'APPEAL_SUBMITTED',
    actorId: user?._id,
    actorRole: user?.role || 'appellant',
    actorEmail: data.email.toLowerCase(),
    ipAddress: ip,
    targetType: 'Appeal',
    targetId: String(appeal._id),
    newValue: {
      blacklistEntryId: entry._id,
      reason: data.reason,
      evidenceFileCount: evidenceFiles.length,
    },
  });

  res.status(201).json({ success: true, appeal });
});

export const listAppeals = asyncHandler(async (req: Request, res: Response) => {
  const { limit, skip } = parsePagination(req.query, {
    defaultLimit: PAGINATION_LIMITS.DEFAULT_LIMIT,
    maxLimit: PAGINATION_LIMITS.MAX_LIMIT,
  });

  const appeals = await Appeal.find()
    .populate('blacklistEntryId')
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit)
    .lean();
  res.json({ success: true, count: appeals.length, appeals });
});

export const downloadAppealEvidence = asyncHandler(async (req: Request, res: Response) => {
  const appeal = await Appeal.findById(req.params.id).lean();
  if (!appeal) throw new AppError('Appeal not found', 404, 'APPEAL_NOT_FOUND');

  const idx = Number(req.params.fileIndex);
  const file = appeal.evidenceFiles[idx];
  if (!file) throw new AppError('Appeal evidence file not found', 404, 'EVIDENCE_NOT_FOUND');

  const plaintext = await readEncryptedDocument(file.encryptedPath, file.iv, file.authTag);
  if (computeSha256(plaintext) !== file.sha256Hash) {
    throw new AppError('Appeal evidence integrity check failed', 500, 'INTEGRITY_FAILED');
  }

  const safeName = file.originalName.replace(/[^a-zA-Z0-9._-]/g, '_');
  res.setHeader('Content-Type', file.mimeType);
  res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.send(plaintext);
});

export const reviewAppeal = asyncHandler(async (req: Request, res: Response) => {
  const data = reviewAppealSchema.parse(req.body);
  const ip = extractClientIp(req);

  const appeal = await Appeal.findById(req.params.id);
  if (!appeal) throw new AppError('Appeal not found', 404, 'APPEAL_NOT_FOUND');

  const prevStatus = appeal.status;
  appeal.status = data.decision;
  appeal.reviewNotes = data.reviewNotes;
  appeal.reviewedBy = req.user!._id;
  appeal.reviewedAt = new Date();
  await appeal.save();

  if (data.decision === 'approved') {
    const entry = await BlacklistEntry.findById(appeal.blacklistEntryId);
    if (entry && entry.status === 'active') {
      entry.status = 'lifted';
      entry.liftedBy = req.user!._id;
      entry.liftedAt = new Date();
      entry.liftReason = `Appeal approved: ${data.reviewNotes || 'Reversed on review'}`;
      await entry.save();

      if (entry.targetType === 'user' && entry.userId) {
        await User.findByIdAndUpdate(entry.userId, {
          isBlacklisted: false,
          blacklistReason: undefined,
          blacklistEntryId: undefined,
        });
      } else if (entry.targetType === 'company' && entry.companyId) {
        await Company.findByIdAndUpdate(entry.companyId, {
          isBlacklisted: false,
          blacklistReason: undefined,
          blacklistEntryId: undefined,
        });
      }
    }
  }

  if (appeal.appellantUserId) {
    await Notification.create({
      userId: appeal.appellantUserId,
      type: 'APPEAL_UPDATE',
      title: `Blacklist Appeal ${data.decision === 'approved' ? 'Reversed' : 'Upheld'}`,
      message:
        data.decision === 'approved'
          ? 'Your blacklist appeal was approved and restrictions have been lifted.'
          : `Your blacklist appeal was upheld: ${data.reviewNotes || 'Insufficient counter-evidence.'}`,
      relatedEntityId: appeal._id,
    });
  }

  await logAudit({
    action: 'APPEAL_REVIEWED',
    actorId: req.user!._id,
    actorRole: req.user!.role,
    actorEmail: req.user!.email,
    ipAddress: ip,
    targetType: 'Appeal',
    targetId: String(appeal._id),
    previousValue: { status: prevStatus },
    newValue: { status: appeal.status, reviewNotes: appeal.reviewNotes },
  });

  clearAnalyticsCache();

  res.json({ success: true, appeal });
});

export const listAuditLogs = asyncHandler(async (req: Request, res: Response) => {
  const { limit, skip } = parsePagination(req.query, {
    defaultLimit: PAGINATION_LIMITS.DEFAULT_LIMIT,
    maxLimit: PAGINATION_LIMITS.MAX_AUDIT_LIMIT,
  });
  const filter: Record<string, unknown> = {};
  if (req.query.action) filter.action = String(req.query.action);
  if (req.query.targetId) filter.targetId = String(req.query.targetId);
  if (req.query.actorRole) filter.actorRole = String(req.query.actorRole);

  const logs = await AuditLog.find(filter)
    .sort({ sequence: -1 })
    .skip(skip)
    .limit(limit)
    .lean();
  res.json({ success: true, count: logs.length, logs });
});

export const checkAuditIntegrity = asyncHandler(async (_req: Request, res: Response) => {
  const integrity = await verifyAuditChain();
  res.json({
    success: true,
    statusText: integrity.valid ? 'Audit integrity: OK' : 'Audit integrity: COMPROMISED',
    integrity,
  });
});

export const getDecisionsLog = asyncHandler(async (req: Request, res: Response) => {
  const { limit, skip } = parsePagination(req.query, {
    defaultLimit: PAGINATION_LIMITS.MAX_LIMIT,
    maxLimit: PAGINATION_LIMITS.MAX_LIMIT,
  });

  const governanceActions = [
    'COMPANY_VERIFICATION_UPDATED',
    'HR_VERIFICATION_UPDATED',
    'OFFER_STATUS_CHANGED',
    'FRAUD_REPORT_UPDATED',
    'BLACKLIST_DECISION',
    'BLACKLIST_LIFTED',
    'APPEAL_REVIEWED',
  ];
  const decisions = await AuditLog.find({ action: { $in: governanceActions } })
    .sort({ sequence: -1 })
    .skip(skip)
    .limit(limit)
    .lean();

  res.json({
    success: true,
    count: decisions.length,
    decisions,
  });
});

export const listLedgerBlocks = asyncHandler(async (req: Request, res: Response) => {
  const { limit, skip } = parsePagination(req.query, {
    defaultLimit: PAGINATION_LIMITS.MAX_LIMIT,
    maxLimit: PAGINATION_LIMITS.MAX_AUDIT_LIMIT,
  });

  const blocks = await LedgerBlock.find()
    .sort({ index: -1 })
    .skip(skip)
    .limit(limit)
    .lean();
  const isAdmin = req.user?.role === 'platform_admin';

  // Mask candidate email for non-admin public ledger explorer
  const sanitized = blocks.map((b) => ({
    index: b.index,
    timestamp: b.timestamp,
    offerId: b.offerId,
    companyName: b.companyName,
    role: b.role,
    status: b.status,
    documentHash: b.documentHash,
    keyId: b.keyId,
    prevHash: b.prevHash,
    hash: b.hash,
    ...(isAdmin ? { candidateEmail: b.candidateEmail } : {}),
  }));

  res.json({ success: true, count: sanitized.length, blocks: sanitized });
});

export const getLedgerBlockDetail = asyncHandler(async (req: Request, res: Response) => {
  const { indexOrHash } = req.params;
  const isNumeric = /^\d+$/.test(indexOrHash);
  const block = isNumeric
    ? await LedgerBlock.findOne({ index: Number(indexOrHash) }).lean()
    : await LedgerBlock.findOne({
        $or: [{ hash: indexOrHash }, { offerId: indexOrHash.toUpperCase() }],
      }).lean();

  if (!block) {
    throw new AppError('Ledger block not found', 404, 'LEDGER_BLOCK_NOT_FOUND');
  }

  res.json({
    success: true,
    block: {
      index: block.index,
      timestamp: block.timestamp,
      offerId: block.offerId,
      companyName: block.companyName,
      role: block.role,
      status: block.status,
      documentHash: block.documentHash,
      digitalSignature: block.digitalSignature,
      keyId: block.keyId,
      prevHash: block.prevHash,
      hash: block.hash,
    },
  });
});

export const checkLedgerIntegrity = asyncHandler(async (_req: Request, res: Response) => {
  const integrity = await verifyLedgerChain();
  res.json({ success: true, integrity });
});

export const listNotifications = asyncHandler(async (req: Request, res: Response) => {
  const { limit, skip } = parsePagination(req.query, {
    defaultLimit: 50,
    maxLimit: PAGINATION_LIMITS.DEFAULT_LIMIT,
  });

  const [notifications, unreadCount] = await Promise.all([
    Notification.find({ userId: req.user!._id })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Notification.countDocuments({ userId: req.user!._id, isRead: false }),
  ]);
  res.json({ success: true, count: notifications.length, unreadCount, notifications });
});

export const getUnreadNotificationCount = asyncHandler(async (req: Request, res: Response) => {
  const unreadCount = await Notification.countDocuments({
    userId: req.user!._id,
    isRead: false,
  });
  res.json({ success: true, unreadCount });
});

export const markNotificationRead = asyncHandler(async (req: Request, res: Response) => {
  const notification = await Notification.findOneAndUpdate(
    { _id: req.params.id, userId: req.user!._id },
    { isRead: true, readAt: new Date() },
    { new: true }
  );
  if (!notification) {
    throw new AppError('Notification not found', 404, 'NOTIFICATION_NOT_FOUND');
  }
  res.json({ success: true, notification });
});

export const markAllNotificationsRead = asyncHandler(async (req: Request, res: Response) => {
  const result = await Notification.updateMany(
    { userId: req.user!._id, isRead: false },
    { isRead: true, readAt: new Date() }
  );
  res.json({ success: true, modifiedCount: result.modifiedCount });
});

export const triggerOfferExpiration = asyncHandler(async (_req: Request, res: Response) => {
  const expiredCount = await expireOutdatedOffers();
  res.json({ success: true, expiredCount });
});
