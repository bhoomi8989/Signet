import { parse } from 'csv-parse/sync';
import { Request, Response } from 'express';
import { z } from 'zod';
import { extractClientIp } from '../middleware/auth.ts';
import { Company } from '../models/Company.ts';
import { ConsentGrant } from '../models/ConsentGrant.ts';
import { Notification } from '../models/Notification.ts';
import { IOffer, Offer } from '../models/Offer.ts';
import { User } from '../models/User.ts';
import { logAudit } from '../services/auditService.ts';
import { saveEncryptedDocument } from '../services/encryptionService.ts';
import { appendLedgerBlock } from '../services/ledgerService.ts';
import { generateOfficialOfferPdf } from '../services/pdfGeneratorService.ts';
import { signOfferHash } from '../services/signatureService.ts';
import {
  checkDuplicates,
  evaluateOfferRisk,
  generateUniqueOfferId,
} from '../services/verificationService.ts';
import { AppError } from '../utils/AppError.ts';
import { asyncHandler } from '../utils/asyncHandler.ts';
import { toCsv } from '../utils/csvSafe.ts';

const bulkRowSchema = z.object({
  candidateName: z.string().min(2).max(120),
  candidateEmail: z.string().email().toLowerCase(),
  role: z.string().min(2).max(160),
  department: z.string().optional(),
  location: z.string().optional(),
  employmentType: z.enum(['Full-Time', 'Internship', 'PPO', 'Contract']).default('Full-Time'),
  ctc: z.coerce.number().min(0),
  fixedPay: z.coerce.number().min(0),
  variablePay: z.coerce.number().min(0).default(0),
  joiningBonus: z.coerce.number().min(0).default(0),
  currency: z.string().default('INR'),
  joiningDate: z.string().min(4),
  validUntil: z.string().min(4),
});

export const confirmBulkSchema = z.object({
  rows: z.array(bulkRowSchema).min(1).max(200),
});

function computeCompanyMatchScore(offer: IOffer, companyDomain?: string): number {
  let score = 40;
  if (offer.companyId) score += 20;
  if (offer.authenticityChecks?.ocrConsistency) score += 15;
  if (offer.authenticityChecks?.metadataCheck) score += 10;
  if (
    companyDomain &&
    offer.senderEmail &&
    offer.senderEmail.toLowerCase().endsWith(`@${companyDomain.toLowerCase()}`)
  ) {
    score += 15;
  }
  return Math.max(0, Math.min(100, score - Math.round((offer.fraudRiskScore || 0) * 0.4)));
}

export const getVerificationQueue = asyncHandler(async (req: Request, res: Response) => {
  const actor = req.user!;
  const filter: Record<string, unknown> = {
    source: 'candidate_uploaded',
  };

  if (req.query.status) {
    filter.status = String(req.query.status);
  } else {
    filter.status = 'Pending Verification';
  }

  let companyDomain: string | undefined;
  if (actor.role !== 'platform_admin') {
    if (!actor.companyId) {
      throw new AppError('No company associated with this HR/Admin account', 400, 'NO_COMPANY');
    }
    const company = await Company.findById(actor.companyId).lean();
    companyDomain = company?.domain;
    const escapedName = company ? company.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') : '';
    filter.$or = [
      { companyId: actor.companyId },
      ...(escapedName ? [{ companyName: new RegExp(`^${escapedName}$`, 'i') }] : []),
    ];
  }

  const offers = await Offer.find(filter).sort({ createdAt: -1 });
  const queue = offers.map((offer) => ({
    ...offer.toObject(),
    companyMatchScore: computeCompanyMatchScore(offer, companyDomain),
  }));

  res.json({
    success: true,
    count: queue.length,
    queue,
  });
});

export const checkCandidateOtherOffers = asyncHandler(async (req: Request, res: Response) => {
  const actor = req.user!;
  const ip = extractClientIp(req);
  const query = String(req.query.query || '').trim();

  if (!query) {
    throw new AppError('Query parameter (candidate email or Offer ID) is required', 400, 'QUERY_REQUIRED');
  }

  let candidateEmail = query.includes('@') ? query.toLowerCase() : '';
  if (!candidateEmail) {
    const matchedOffer = await Offer.findOne({ offerId: query.toUpperCase() }).lean();
    if (matchedOffer) {
      candidateEmail = matchedOffer.candidateEmail;
    } else {
      const user = await User.findOne({ studentId: query }).lean();
      if (user) candidateEmail = user.email;
    }
  }

  if (!candidateEmail) {
    return res.json({
      success: true,
      candidateEmail: null,
      count: 0,
      offers: [],
    });
  }

  const offers = await Offer.find({ candidateEmail }).sort({ createdAt: -1 });
  const activeGrants = await ConsentGrant.find({
    grantedToUserId: actor._id,
    status: 'active',
    $or: [{ expiresAt: { $exists: false } }, { expiresAt: null }, { expiresAt: { $gt: new Date() } }],
  }).lean();
  const grantMap = new Map(activeGrants.map((g) => [String(g.offerId), g]));

  const results = [];
  for (const off of offers) {
    const isSameCompany =
      actor.companyId && off.companyId && String(actor.companyId) === String(off.companyId);

    if (isSameCompany) {
      results.push({
        offerId: off.offerId,
        hasConsent: true,
        sameCompany: true,
        status: off.status,
        candidateStatus: off.candidateStatus,
        companyName: off.companyName,
        role: off.role,
        ctc: off.ctc,
        fixedPay: off.fixedPay,
        variablePay: off.variablePay,
      });
      continue;
    }

    const grant = grantMap.get(String(off._id));
    const settings = off.consentSettings;
    const modePermits =
      settings?.mode === 'all_verified_hr' ||
      (settings?.mode === 'specific_company' &&
        actor.companyId &&
        settings.allowedCompanyIds.some((cid) => String(cid) === String(actor.companyId)));

    if (!grant && !modePermits) {
      results.push({
        offerId: off.offerId,
        hasConsent: false,
        sameCompany: false,
        message: 'Candidate has not shared this',
        canRequestConsent: true,
      });
      continue;
    }

    const showCompany = grant
      ? true
      : Boolean(settings?.visibility?.company ?? true);
    const showRole = grant
      ? true
      : Boolean(settings?.visibility?.role ?? true);
    const showCtc = grant
      ? grant.scope.includes('compensation_details') || grant.scope.includes('full_profile')
      : Boolean(settings?.visibility?.ctcBreakdown);

    if (showCtc) {
      await logAudit({
        action: 'COMPENSATION_VIEWED',
        actorId: actor._id,
        actorRole: actor.role,
        actorEmail: actor.email,
        ipAddress: ip,
        targetType: 'Offer',
        targetId: off.offerId,
        details: 'Verified compensation viewed via Check Candidate Other Offers',
      });
    }

    results.push({
      offerId: off.offerId,
      hasConsent: true,
      sameCompany: false,
      status: off.status,
      candidateStatus: off.candidateStatus,
      companyName: showCompany ? off.companyName : 'Withheld by candidate',
      role: showRole ? off.role : 'Withheld by candidate',
      ctc: showCtc ? off.ctc : null,
      fixedPay: showCtc ? off.fixedPay : null,
      variablePay: showCtc ? off.variablePay : null,
      compensationRedacted: !showCtc,
      canRequestConsent: !showCtc,
    });
  }

  await logAudit({
    action: 'CANDIDATE_OFFERS_CHECKED',
    actorId: actor._id,
    actorRole: actor.role,
    actorEmail: actor.email,
    ipAddress: ip,
    targetType: 'User',
    targetId: candidateEmail,
    newValue: { offerCount: results.length },
  });

  res.json({
    success: true,
    candidateEmail,
    count: results.length,
    offers: results,
  });
});

export const previewBulkOffersCsv = asyncHandler(async (req: Request, res: Response) => {
  const actor = req.user!;
  let csvText = '';
  if (req.file) {
    csvText = req.file.buffer.toString('utf8');
  } else if (typeof req.body?.csvText === 'string') {
    csvText = req.body.csvText;
  }

  if (!csvText.trim()) {
    throw new AppError('CSV file or csvText is required', 400, 'CSV_REQUIRED');
  }

  const company = actor.companyId ? await Company.findById(actor.companyId).lean() : null;
  const companyName = company?.name || String(req.body?.companyName || 'Company');

  const records = parse(csvText, {
    columns: true,
    skip_empty_lines: true,
    trim: true,
  }) as Array<Record<string, string>>;

  const validRows: Array<z.infer<typeof bulkRowSchema>> = [];
  const errors: Array<{ rowNumber: number; errors: string[] }> = [];

  for (let i = 0; i < records.length; i++) {
    const raw = records[i];
    const parsed = bulkRowSchema.safeParse({
      candidateName: raw.candidateName || raw.name,
      candidateEmail: raw.candidateEmail || raw.email,
      role: raw.role,
      department: raw.department,
      location: raw.location,
      employmentType: raw.employmentType || 'Full-Time',
      ctc: raw.ctc,
      fixedPay: raw.fixedPay || raw.fixed,
      variablePay: raw.variablePay || raw.variable || 0,
      joiningBonus: raw.joiningBonus || 0,
      currency: raw.currency || 'INR',
      joiningDate: raw.joiningDate,
      validUntil: raw.validUntil,
    });

    if (!parsed.success) {
      errors.push({
        rowNumber: i + 2,
        errors: parsed.error.issues.map((iss) => `${iss.path.join('.')}: ${iss.message}`),
      });
      continue;
    }

    const row = parsed.data;
    const jDate = new Date(row.joiningDate);
    const vDate = new Date(row.validUntil);
    if (Number.isNaN(jDate.getTime()) || Number.isNaN(vDate.getTime())) {
      errors.push({ rowNumber: i + 2, errors: ['Invalid joiningDate or validUntil'] });
      continue;
    }

    const dup = await checkDuplicates({
      candidateEmail: row.candidateEmail,
      companyName,
      role: row.role,
      ctc: row.ctc,
      joiningDate: jDate,
    });
    if (dup.blocked) {
      errors.push({ rowNumber: i + 2, errors: [dup.blockReason || 'Duplicate offer'] });
      continue;
    }

    validRows.push(row);
  }

  res.json({
    success: true,
    totalRows: records.length,
    validCount: validRows.length,
    errorCount: errors.length,
    validRows,
    errors,
  });
});

export const confirmBulkOffersCsv = asyncHandler(async (req: Request, res: Response) => {
  const actor = req.user!;
  const ip = extractClientIp(req);
  const { rows } = confirmBulkSchema.parse(req.body);

  const company = actor.companyId ? await Company.findById(actor.companyId) : null;
  if (!company) {
    throw new AppError('Issuing HR/Admin must belong to a registered company', 400, 'NO_COMPANY');
  }
  if (company.isBlacklisted) {
    throw new AppError('Company is blacklisted and cannot issue bulk offers', 403, 'COMPANY_BLACKLISTED');
  }

  const createdOffers: IOffer[] = [];
  const skipped: Array<{ candidateEmail: string; reason: string }> = [];

  for (const row of rows) {
    const joiningDate = new Date(row.joiningDate);
    const validUntil = new Date(row.validUntil);
    const dup = await checkDuplicates({
      candidateEmail: row.candidateEmail,
      companyName: company.name,
      role: row.role,
      ctc: row.ctc,
      joiningDate,
    });
    if (dup.blocked) {
      skipped.push({ candidateEmail: row.candidateEmail, reason: dup.blockReason || 'Duplicate' });
      continue;
    }

    const offerId = await generateUniqueOfferId();
    const pdfBuffer = await generateOfficialOfferPdf({
      offerId,
      companyName: company.name,
      companyDomain: company.domain,
      candidateName: row.candidateName,
      candidateEmail: row.candidateEmail,
      role: row.role,
      department: row.department,
      location: row.location,
      employmentType: row.employmentType,
      ctc: row.ctc,
      fixedPay: row.fixedPay,
      variablePay: row.variablePay,
      joiningBonus: row.joiningBonus,
      currency: row.currency,
      joiningDate,
      validUntil,
    });

    const saved = await saveEncryptedDocument(pdfBuffer, offerId, `${offerId}-official.pdf`);
    const risk = await evaluateOfferRisk({
      company,
      companyName: company.name,
      role: row.role,
      ctc: row.ctc,
      fixedPay: row.fixedPay,
      variablePay: row.variablePay,
      joiningBonus: row.joiningBonus,
      senderEmail: actor.email,
      source: 'hr_issued',
      duplicateFlags: dup.flags,
      actualSha256: saved.sha256Hash,
    });

    const isVerified = Boolean(company.isVerified && risk.fraudRiskScore < 40);
    const candidateUser = await User.findOne({ email: row.candidateEmail.toLowerCase() });

    let digitalSignature;
    if (isVerified) {
      digitalSignature = await signOfferHash({
        offerId,
        documentHash: saved.sha256Hash,
        candidateEmail: row.candidateEmail,
        companyName: company.name,
        role: row.role,
        ctc: row.ctc,
      });
    }

    const offer = await Offer.create({
      offerId,
      candidateId: candidateUser?._id,
      candidateEmail: row.candidateEmail.toLowerCase(),
      candidateName: row.candidateName,
      companyId: company._id,
      companyName: company.name,
      issuedBy: actor._id,
      uploadedBy: actor._id,
      source: 'hr_issued',
      role: row.role,
      department: row.department,
      location: row.location,
      employmentType: row.employmentType,
      ctc: row.ctc,
      fixedPay: row.fixedPay,
      variablePay: row.variablePay,
      joiningBonus: row.joiningBonus,
      currency: row.currency,
      joiningDate,
      validUntil,
      status: isVerified ? 'Verified' : 'Pending Verification',
      candidateStatus: 'Offered',
      statusHistory: [
        {
          status: 'Offered',
          changedBy: actor._id,
          changedByRole: actor.role,
          note: 'Bulk issued via CSV',
          timestamp: new Date(),
        },
      ],
      senderEmail: actor.email,
      document: {
        originalName: `${offerId}-official.pdf`,
        mimeType: 'application/pdf',
        size: saved.size,
        encryptedPath: saved.encryptedPath,
        iv: saved.iv,
        authTag: saved.authTag,
        sha256Hash: saved.sha256Hash,
      },
      authenticityChecks: risk.authenticityChecks,
      duplicateFlags: dup.flags,
      fraudRiskScore: risk.fraudRiskScore,
      fraudReasons: risk.fraudReasons,
      aiAnalysis: risk.aiAnalysis,
      digitalSignature,
      verifiedBy: isVerified ? actor._id : undefined,
      verifiedAt: isVerified ? new Date() : undefined,
    });

    if (isVerified && digitalSignature) {
      const block = await appendLedgerBlock({
        offerObjectId: offer._id,
        offerId: offer.offerId,
        documentHash: saved.sha256Hash,
        digitalSignature: digitalSignature.signature,
        keyId: digitalSignature.keyId,
        issuerId: actor._id,
        candidateEmail: offer.candidateEmail,
        companyName: offer.companyName,
        role: offer.role,
        status: 'Verified',
      });
      offer.ledgerBlockIndex = block.index;
      offer.ledgerBlockHash = block.hash;
      await offer.save();
    }

    if (candidateUser) {
      await Notification.create({
        userId: candidateUser._id,
        type: 'OFFER_ISSUED',
        title: `New Official Offer ${offer.offerId}`,
        message: `${company.name} issued an offer for ${offer.role}.`,
        relatedOfferId: offer._id,
      });
    }

    createdOffers.push(offer);
  }

  await logAudit({
    action: 'BULK_OFFERS_ISSUED',
    actorId: actor._id,
    actorRole: actor.role,
    actorEmail: actor.email,
    ipAddress: ip,
    targetType: 'Company',
    targetId: String(company._id),
    newValue: {
      createdCount: createdOffers.length,
      skippedCount: skipped.length,
      offerIds: createdOffers.map((o) => o.offerId),
    },
  });

  res.status(201).json({
    success: true,
    createdCount: createdOffers.length,
    skippedCount: skipped.length,
    offers: createdOffers,
    skipped,
  });
});

export const listCompanyRecords = asyncHandler(async (req: Request, res: Response) => {
  const actor = req.user!;
  const filter: Record<string, unknown> = {};

  if (actor.role !== 'platform_admin') {
    if (!actor.companyId) {
      throw new AppError('No company associated with account', 400, 'NO_COMPANY');
    }
    filter.companyId = actor.companyId;
  } else if (req.query.companyId) {
    filter.companyId = String(req.query.companyId);
  }

  if (req.query.status) filter.status = String(req.query.status);
  if (req.query.candidateStatus) filter.candidateStatus = String(req.query.candidateStatus);
  if (req.query.employmentType) filter.employmentType = String(req.query.employmentType);

  if (req.query.search) {
    const escaped = String(req.query.search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escaped, 'i');
    filter.$or = [
      { offerId: regex },
      { candidateName: regex },
      { candidateEmail: regex },
      { role: regex },
    ];
  }

  const page = Math.max(1, Number(req.query.page || 1));
  const limit = Math.min(100, Math.max(1, Number(req.query.limit || 20)));
  const skip = (page - 1) * limit;

  const [records, total] = await Promise.all([
    Offer.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    Offer.countDocuments(filter),
  ]);

  res.json({
    success: true,
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit),
    records,
  });
});

export const exportCompanyRecordsCsv = asyncHandler(async (req: Request, res: Response) => {
  const actor = req.user!;
  const filter: Record<string, unknown> = {};

  if (actor.role !== 'platform_admin') {
    if (!actor.companyId) throw new AppError('No company associated with account', 400, 'NO_COMPANY');
    filter.companyId = actor.companyId;
  }

  const records = await Offer.find(filter).sort({ createdAt: -1 }).lean();
  const headers = [
    'Offer ID',
    'Candidate Name',
    'Candidate Email',
    'Company',
    'Role',
    'Employment Type',
    'CTC',
    'Fixed Pay',
    'Variable Pay',
    'Verification Status',
    'Candidate Status',
    'Joining Date',
    'Valid Until',
  ];
  const rows = records.map((r) => [
    r.offerId,
    r.candidateName,
    r.candidateEmail,
    r.companyName,
    r.role,
    r.employmentType,
    r.ctc,
    r.fixedPay,
    r.variablePay,
    r.status,
    r.candidateStatus || 'Offered',
    new Date(r.joiningDate).toISOString().slice(0, 10),
    new Date(r.validUntil).toISOString().slice(0, 10),
  ]);

  const csv = toCsv(headers, rows);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="signet-company-records.csv"');
  res.send(csv);
});
