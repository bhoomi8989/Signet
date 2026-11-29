import { Request, Response } from 'express';
import { z } from 'zod';
import { extractClientIp } from '../middleware/auth.ts';
import { Company, ICompany } from '../models/Company.ts';
import { ConsentGrant } from '../models/ConsentGrant.ts';
import { LedgerBlock } from '../models/LedgerBlock.ts';
import { Notification } from '../models/Notification.ts';
import { IOffer, Offer } from '../models/Offer.ts';
import { User } from '../models/User.ts';
import { logAudit } from '../services/auditService.ts';
import {
  computeSha256,
  readEncryptedDocument,
  saveEncryptedDocument,
} from '../services/encryptionService.ts';
import { appendLedgerBlock } from '../services/ledgerService.ts';
import { extractDocumentData, OcrExtractionResult } from '../services/ocrService.ts';
import { generateOfficialOfferPdf } from '../services/pdfGeneratorService.ts';
import {
  getPublicKeyInfo,
  signOfferHash,
  verifyOfferSignature,
} from '../services/signatureService.ts';
import {
  checkDuplicates,
  evaluateOfferRisk,
  generateUniqueOfferId,
} from '../services/verificationService.ts';
import { AppError } from '../utils/AppError.ts';
import { asyncHandler } from '../utils/asyncHandler.ts';

export const createOfferSchema = z.object({
  candidateEmail: z.string().email().toLowerCase(),
  candidateName: z.string().min(2).max(120),
  companyId: z.string().optional(),
  companyName: z.string().min(2).max(160).optional(),
  role: z.string().min(2).max(160),
  department: z.string().max(120).optional(),
  location: z.string().max(120).optional(),
  employmentType: z.enum(['Full-Time', 'Internship', 'PPO', 'Contract']).default('Full-Time'),
  ctc: z.coerce.number().min(0),
  fixedPay: z.coerce.number().min(0),
  variablePay: z.coerce.number().min(0).default(0),
  joiningBonus: z.coerce.number().min(0).default(0),
  currency: z.string().min(3).max(5).default('INR'),
  joiningDate: z.string().min(4),
  validUntil: z.string().min(4),
  senderEmail: z.string().email().optional(),
  expectedSha256: z.string().optional(),
  requestedOfferId: z.string().optional(),
});

export const updateOfferStatusSchema = z.object({
  status: z.enum(['Verified', 'Rejected']),
  rejectionReason: z.string().max(500).optional(),
});

async function findOfferByIdentifier(idOrCode: string) {
  const isObjectId = /^[0-9a-fA-F]{24}$/.test(idOrCode);
  return isObjectId
    ? Offer.findById(idOrCode)
    : Offer.findOne({ offerId: idOrCode.toUpperCase() });
}

function maskOfferCompensation<T extends object>(offerObj: T) {
  return {
    ...offerObj,
    ctc: null,
    fixedPay: null,
    variablePay: null,
    joiningBonus: null,
    compensationRedacted: true,
  };
}

async function getActiveGrant(offerId: IOffer['_id'], userId: string) {
  return ConsentGrant.findOne({
    offerId,
    grantedToUserId: userId,
    status: 'active',
    $or: [{ expiresAt: { $exists: false } }, { expiresAt: null }, { expiresAt: { $gt: new Date() } }],
  }).lean();
}

function checkConsentSettingsPermission(
  offer: IOffer,
  actor: NonNullable<Request['user']>
): {
  permitted: boolean;
  canSeeCompany: boolean;
  canSeeRole: boolean;
  canSeeComp: boolean;
  canDownloadDoc: boolean;
} {
  const isVerifiedHrOrAdmin =
    actor.role === 'company_admin' ||
    (actor.role === 'hr' && actor.hrVerificationStatus === 'approved');
  if (!isVerifiedHrOrAdmin) {
    return {
      permitted: false,
      canSeeCompany: false,
      canSeeRole: false,
      canSeeComp: false,
      canDownloadDoc: false,
    };
  }
  const settings = offer.consentSettings;
  if (!settings || settings.mode === 'private') {
    return {
      permitted: false,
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

  if (!modeAllowed) {
    return {
      permitted: false,
      canSeeCompany: false,
      canSeeRole: false,
      canSeeComp: false,
      canDownloadDoc: false,
    };
  }

  return {
    permitted: settings.visibility?.existence ?? true,
    canSeeCompany: settings.visibility?.company ?? true,
    canSeeRole: settings.visibility?.role ?? true,
    canSeeComp: Boolean(settings.visibility?.ctcBreakdown),
    canDownloadDoc: Boolean(settings.visibility?.documentDownload),
  };
}

export const ocrPrefillOffer = asyncHandler(async (req: Request, res: Response) => {
  if (!req.file) {
    throw new AppError('Offer letter file (PDF, PNG, or JPG) is required for OCR pre-fill', 400, 'FILE_REQUIRED');
  }

  const sha256Hash = computeSha256(req.file.buffer);
  const ocr = await extractDocumentData(req.file.buffer, req.file.mimetype);

  res.json({
    success: true,
    prefill: {
      company: ocr.company || '',
      role: ocr.role || '',
      ctc: ocr.ctc ?? null,
      fixedPay: ocr.fixedPay ?? null,
      variablePay: ocr.variablePay ?? null,
      joiningDate: ocr.joiningDate || '',
      offerIdFound: ocr.offerIdFound || '',
      confidence: ocr.confidence,
      engine: ocr.engine,
      sha256Hash,
      rawTextSnippet: ocr.rawText.slice(0, 600),
    },
  });
});

export const createOffer = asyncHandler(async (req: Request, res: Response) => {
  const data = createOfferSchema.parse(req.body);
  const ip = extractClientIp(req);
  const actor = req.user!;

  const joiningDate = new Date(data.joiningDate);
  const validUntil = new Date(data.validUntil);
  if (Number.isNaN(joiningDate.getTime()) || Number.isNaN(validUntil.getTime())) {
    throw new AppError('Invalid joiningDate or validUntil date format', 400, 'INVALID_DATE');
  }

  // Resolve company
  let company: ICompany | null = null;
  if (actor.role === 'hr' || actor.role === 'company_admin') {
    if (actor.companyId) {
      company = await Company.findById(actor.companyId);
    }
  }
  if (!company && data.companyId) {
    company = await Company.findById(data.companyId);
  }
  if (!company && data.companyName) {
    const escaped = data.companyName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    company = await Company.findOne({ name: new RegExp(`^${escaped}$`, 'i') });
  }

  if (company?.isBlacklisted) {
    throw new AppError(
      `Company "${company.name}" is blacklisted and cannot be associated with new offers.`,
      403,
      'COMPANY_BLACKLISTED',
      { appealUrl: '/api/appeals', blacklistEntryId: company.blacklistEntryId }
    );
  }

  const companyName = company ? company.name : data.companyName || '';
  if (!companyName) {
    throw new AppError('companyId or companyName is required', 400, 'COMPANY_REQUIRED');
  }

  const candidateUser = await User.findOne({ email: data.candidateEmail.toLowerCase() });
  if (candidateUser?.isBlacklisted) {
    throw new AppError(
      `Candidate account "${candidateUser.email}" is blacklisted and cannot receive or submit offers.`,
      403,
      'BLACKLISTED',
      { appealUrl: '/api/appeals', blacklistEntryId: candidateUser.blacklistEntryId }
    );
  }

  const source: 'hr_issued' | 'candidate_uploaded' =
    actor.role === 'hr' || actor.role === 'company_admin'
      ? 'hr_issued'
      : 'candidate_uploaded';

  let sha256Hash: string | undefined;
  let ocrResult: OcrExtractionResult | undefined;

  if (req.file) {
    sha256Hash = computeSha256(req.file.buffer);
    ocrResult = await extractDocumentData(req.file.buffer, req.file.mimetype);
  }

  const requestedOfferId = data.requestedOfferId || ocrResult?.offerIdFound;

  const dupResult = await checkDuplicates({
    sha256Hash,
    candidateEmail: data.candidateEmail,
    companyName,
    role: data.role,
    ctc: data.ctc,
    joiningDate,
    requestedOfferId,
  });

  if (dupResult.blocked) {
    await logAudit({
      action: 'OFFER_DUPLICATE_BLOCKED',
      actorId: actor._id,
      actorRole: actor.role,
      actorEmail: actor.email,
      ipAddress: ip,
      targetType: 'Offer',
      targetId: requestedOfferId || data.candidateEmail,
      newValue: {
        blockReason: dupResult.blockReason,
        duplicateFlags: dupResult.flags,
      },
    });

    throw new AppError(
      dupResult.blockReason || 'Duplicate offer detected and blocked',
      409,
      'DUPLICATE_OFFER',
      { matchingRecords: dupResult.flags }
    );
  }

  const offerId = await generateUniqueOfferId();

  // Save uploaded document OR generate official QR-sealed PDF if HR issued without attachment
  let documentMeta: IOffer['document'] | undefined;
  if (req.file) {
    const encrypted = await saveEncryptedDocument(
      req.file.buffer,
      offerId,
      req.file.originalname
    );
    documentMeta = {
      originalName: req.file.originalname,
      mimeType: req.file.mimetype,
      size: encrypted.size,
      encryptedPath: encrypted.encryptedPath,
      iv: encrypted.iv,
      authTag: encrypted.authTag,
      sha256Hash: encrypted.sha256Hash,
      metadata: ocrResult?.metadata || {},
    };
  } else if (source === 'hr_issued') {
    const officialPdfBuffer = await generateOfficialOfferPdf({
      offerId,
      companyName,
      companyDomain: company?.domain,
      candidateName: data.candidateName,
      candidateEmail: data.candidateEmail,
      role: data.role,
      department: data.department,
      location: data.location,
      employmentType: data.employmentType,
      ctc: data.ctc,
      fixedPay: data.fixedPay,
      variablePay: data.variablePay,
      joiningBonus: data.joiningBonus,
      currency: data.currency,
      joiningDate,
      validUntil,
    });
    const encrypted = await saveEncryptedDocument(
      officialPdfBuffer,
      offerId,
      `${offerId}-official.pdf`
    );
    sha256Hash = encrypted.sha256Hash;
    documentMeta = {
      originalName: `${offerId}-official.pdf`,
      mimeType: 'application/pdf',
      size: encrypted.size,
      encryptedPath: encrypted.encryptedPath,
      iv: encrypted.iv,
      authTag: encrypted.authTag,
      sha256Hash: encrypted.sha256Hash,
      metadata: { generatedBy: 'Signet PDFKit Official Generator' },
    };
  }

  const risk = await evaluateOfferRisk({
    company,
    companyName,
    role: data.role,
    ctc: data.ctc,
    fixedPay: data.fixedPay,
    variablePay: data.variablePay,
    joiningBonus: data.joiningBonus,
    senderEmail: data.senderEmail || (source === 'hr_issued' ? actor.email : undefined),
    source,
    ocr: ocrResult,
    duplicateFlags: dupResult.flags,
    expectedSha256: data.expectedSha256,
    actualSha256: sha256Hash,
  });

  const canAutoVerify =
    source === 'hr_issued' &&
    Boolean(company?.isVerified) &&
    risk.fraudRiskScore < 40 &&
    risk.authenticityChecks.hashMatch;

  const initialStatus: IOffer['status'] = canAutoVerify
    ? 'Verified'
    : 'Pending Verification';

  const docHashForSig =
    documentMeta?.sha256Hash ||
    computeSha256(
      Buffer.from(
        `${offerId}:${data.candidateEmail}:${companyName}:${data.role}:${data.ctc}`
      )
    );

  let digitalSignature: IOffer['digitalSignature'] | undefined;
  if (canAutoVerify) {
    digitalSignature = await signOfferHash({
      offerId,
      documentHash: docHashForSig,
      candidateEmail: data.candidateEmail,
      companyName,
      role: data.role,
      ctc: data.ctc,
    });
  }

  const offer = await Offer.create({
    offerId,
    candidateId: candidateUser?._id || (actor.role === 'candidate' ? actor._id : undefined),
    candidateEmail: data.candidateEmail.toLowerCase(),
    candidateName: data.candidateName,
    companyId: company?._id,
    companyName,
    issuedBy: source === 'hr_issued' ? actor._id : undefined,
    uploadedBy: actor._id,
    source,
    role: data.role,
    department: data.department,
    location: data.location,
    employmentType: data.employmentType,
    ctc: data.ctc,
    fixedPay: data.fixedPay,
    variablePay: data.variablePay,
    joiningBonus: data.joiningBonus,
    currency: data.currency,
    joiningDate,
    validUntil,
    status: initialStatus,
    candidateStatus: 'Offered',
    statusHistory: [
      {
        status: 'Offered',
        changedBy: actor._id,
        changedByRole: actor.role,
        note: source === 'hr_issued' ? 'Official offer issued' : 'Candidate uploaded offer',
        timestamp: new Date(),
      },
    ],
    senderEmail: data.senderEmail,
    document: documentMeta,
    ocrExtracted: ocrResult
      ? {
          rawText: ocrResult.rawText,
          company: ocrResult.company,
          role: ocrResult.role,
          ctc: ocrResult.ctc,
          fixedPay: ocrResult.fixedPay,
          variablePay: ocrResult.variablePay,
          joiningDate: ocrResult.joiningDate,
          offerIdFound: ocrResult.offerIdFound,
          confidence: ocrResult.confidence,
          engine: ocrResult.engine,
        }
      : undefined,
    authenticityChecks: risk.authenticityChecks,
    duplicateFlags: dupResult.flags,
    fraudRiskScore: risk.fraudRiskScore,
    fraudReasons: risk.fraudReasons,
    aiAnalysis: risk.aiAnalysis,
    digitalSignature,
    verifiedBy: canAutoVerify ? actor._id : undefined,
    verifiedAt: canAutoVerify ? new Date() : undefined,
  });

  if (canAutoVerify && digitalSignature) {
    const block = await appendLedgerBlock({
      offerObjectId: offer._id,
      offerId: offer.offerId,
      documentHash: docHashForSig,
      digitalSignature: digitalSignature.signature,
      keyId: digitalSignature.keyId,
      issuerId: actor._id,
      candidateEmail: offer.candidateEmail,
      companyName: offer.companyName,
      role: offer.role,
      status: offer.status,
    });
    offer.ledgerBlockIndex = block.index;
    offer.ledgerBlockHash = block.hash;
    await offer.save();
  }

  await logAudit({
    action: 'OFFER_UPLOADED',
    actorId: actor._id,
    actorRole: actor.role,
    actorEmail: actor.email,
    ipAddress: ip,
    targetType: 'Offer',
    targetId: offer.offerId,
    newValue: {
      status: offer.status,
      source: offer.source,
      fraudRiskScore: offer.fraudRiskScore,
      companyName: offer.companyName,
      role: offer.role,
    },
  });

  if (canAutoVerify) {
    await logAudit({
      action: 'OFFER_VERIFIED',
      actorId: actor._id,
      actorRole: actor.role,
      actorEmail: actor.email,
      ipAddress: ip,
      targetType: 'Offer',
      targetId: offer.offerId,
      previousValue: { status: 'Pending Verification' },
      newValue: {
        status: 'Verified',
        ledgerBlockIndex: offer.ledgerBlockIndex,
        ledgerBlockHash: offer.ledgerBlockHash,
      },
    });
  }

  if (offer.candidateId) {
    await Notification.create({
      userId: offer.candidateId,
      type: canAutoVerify ? 'OFFER_VERIFIED' : 'OFFER_ISSUED',
      title: `Offer ${offer.offerId} (${offer.status})`,
      message: `${offer.companyName} offer for ${offer.role} has been recorded with status "${offer.status}".`,
      relatedOfferId: offer._id,
    });
  }

  res.status(201).json({
    success: true,
    offer,
  });
});

export const listOffers = asyncHandler(async (req: Request, res: Response) => {
  const actor = req.user!;
  const ip = extractClientIp(req);

  let offers: IOffer[] = [];

  if (actor.role === 'platform_admin') {
    const filter: Record<string, unknown> = {};
    if (req.query.status) filter.status = String(req.query.status);
    offers = await Offer.find(filter).sort({ createdAt: -1 });
    return res.json({ success: true, count: offers.length, offers });
  }

  if (actor.role === 'candidate') {
    offers = await Offer.find({
      $or: [{ candidateId: actor._id }, { candidateEmail: actor.email }],
    }).sort({ createdAt: -1 });
    return res.json({ success: true, count: offers.length, offers });
  }

  const activeGrants = await ConsentGrant.find({
    grantedToUserId: actor._id,
    status: 'active',
    $or: [{ expiresAt: { $exists: false } }, { expiresAt: null }, { expiresAt: { $gt: new Date() } }],
  }).lean();

  const grantMap = new Map<string, (typeof activeGrants)[number]>();
  for (const g of activeGrants) {
    grantMap.set(String(g.offerId), g);
  }
  const consentedOfferIds = Array.from(grantMap.keys());

  const queryOr: Record<string, unknown>[] = [];
  if (actor.companyId) {
    queryOr.push({ companyId: actor.companyId });
  }
  if (consentedOfferIds.length > 0) {
    queryOr.push({ _id: { $in: consentedOfferIds } });
  }

  if (queryOr.length === 0) {
    return res.json({ success: true, count: 0, offers: [] });
  }

  const rawOffers = await Offer.find({ $or: queryOr }).sort({ createdAt: -1 });
  const results = [];

  for (const off of rawOffers) {
    const isSameCompany =
      actor.companyId && off.companyId && String(actor.companyId) === String(actor.companyId);
    if (isSameCompany && off.companyId && String(off.companyId) === String(actor.companyId)) {
      results.push(off.toObject());
      continue;
    }
    const grant = grantMap.get(String(off._id));
    const canSeeComp =
      grant &&
      (grant.scope.includes('compensation_details') || grant.scope.includes('full_profile'));

    if (canSeeComp) {
      await logAudit({
        action: 'COMPENSATION_VIEWED',
        actorId: actor._id,
        actorRole: actor.role,
        actorEmail: actor.email,
        ipAddress: ip,
        targetType: 'Offer',
        targetId: off.offerId,
        details: 'Consented compensation fields viewed in offer listing',
      });
      results.push(off.toObject());
    } else {
      results.push(maskOfferCompensation(off.toObject()));
    }
  }

  return res.json({
    success: true,
    count: results.length,
    offers: results,
  });
});

export const getOfferById = asyncHandler(async (req: Request, res: Response) => {
  const actor = req.user!;
  const ip = extractClientIp(req);

  const offer = await findOfferByIdentifier(req.params.id);
  if (!offer) {
    throw new AppError('Offer not found', 404, 'OFFER_NOT_FOUND');
  }

  const isOwner =
    (offer.candidateId && String(offer.candidateId) === String(actor._id)) ||
    offer.candidateEmail === actor.email;
  const isSameCompany =
    actor.companyId &&
    offer.companyId &&
    String(offer.companyId) === String(actor.companyId) &&
    (actor.role === 'company_admin' ||
      (actor.role === 'hr' && actor.hrVerificationStatus === 'approved'));
  const isPlatformAdmin = actor.role === 'platform_admin';

  if (isOwner || isSameCompany || isPlatformAdmin) {
    if (!isOwner) {
      await logAudit({
        action: 'COMPENSATION_VIEWED',
        actorId: actor._id,
        actorRole: actor.role,
        actorEmail: actor.email,
        ipAddress: ip,
        targetType: 'Offer',
        targetId: offer.offerId,
      });
    }
    return res.json({ success: true, offer });
  }

  const grant = await getActiveGrant(offer._id, String(actor._id));
  const settingsPerm = checkConsentSettingsPermission(offer, actor);

  if (!grant && !settingsPerm.permitted) {
    throw new AppError(
      'Access denied. Candidate consent is required to view this offer.',
      403,
      'CONSENT_REQUIRED'
    );
  }

  const canSeeComp = grant
    ? grant.scope.includes('compensation_details') || grant.scope.includes('full_profile')
    : settingsPerm.canSeeComp;

  if (canSeeComp) {
    await logAudit({
      action: 'COMPENSATION_VIEWED',
      actorId: actor._id,
      actorRole: actor.role,
      actorEmail: actor.email,
      ipAddress: ip,
      targetType: 'Offer',
      targetId: offer.offerId,
      details: grant
        ? `Viewed via ConsentGrant ${String(grant._id)}`
        : `Viewed via per-offer consent mode (${offer.consentSettings?.mode})`,
    });
    return res.json({ success: true, offer });
  }

  const obj = offer.toObject();
  if (!grant && !settingsPerm.canSeeCompany) obj.companyName = 'Withheld by candidate';
  if (!grant && !settingsPerm.canSeeRole) obj.role = 'Withheld by candidate';

  return res.json({
    success: true,
    offer: maskOfferCompensation(obj),
  });
});

export const downloadOfferDocument = asyncHandler(async (req: Request, res: Response) => {
  const actor = req.user!;
  const ip = extractClientIp(req);

  const offer = await findOfferByIdentifier(req.params.id);
  if (!offer) {
    throw new AppError('Offer not found', 404, 'OFFER_NOT_FOUND');
  }

  if (!offer.document?.encryptedPath) {
    throw new AppError('No document attached to this offer', 404, 'DOCUMENT_NOT_FOUND');
  }

  const isOwner =
    (offer.candidateId && String(offer.candidateId) === String(actor._id)) ||
    offer.candidateEmail === actor.email;
  const isSameCompany =
    actor.companyId &&
    offer.companyId &&
    String(offer.companyId) === String(actor.companyId) &&
    (actor.role === 'company_admin' ||
      (actor.role === 'hr' && actor.hrVerificationStatus === 'approved'));
  const isPlatformAdmin = actor.role === 'platform_admin';

  let hasDownloadConsent = false;
  if (!isOwner && !isSameCompany && !isPlatformAdmin) {
    const grant = await getActiveGrant(offer._id, String(actor._id));
    if (
      grant &&
      (grant.scope.includes('document_download') || grant.scope.includes('full_profile'))
    ) {
      hasDownloadConsent = true;
    } else {
      const settingsPerm = checkConsentSettingsPermission(offer, actor);
      if (settingsPerm.permitted && settingsPerm.canDownloadDoc) {
        hasDownloadConsent = true;
      }
    }
  }

  if (!isOwner && !isSameCompany && !isPlatformAdmin && !hasDownloadConsent) {
    throw new AppError(
      'You are not authorized to download this encrypted offer document',
      403,
      'DOCUMENT_ACCESS_DENIED'
    );
  }

  const plaintext = await readEncryptedDocument(
    offer.document.encryptedPath,
    offer.document.iv,
    offer.document.authTag
  );

  const actualHash = computeSha256(plaintext);
  if (actualHash !== offer.document.sha256Hash) {
    throw new AppError(
      'Encrypted document integrity check failed (SHA-256 mismatch)',
      500,
      'DOCUMENT_INTEGRITY_FAILED'
    );
  }

  await logAudit({
    action: 'DOCUMENT_DOWNLOADED',
    actorId: actor._id,
    actorRole: actor.role,
    actorEmail: actor.email,
    ipAddress: ip,
    targetType: 'Offer',
    targetId: offer.offerId,
    details: `Downloaded ${offer.document.originalName}`,
  });

  const safeFilename = offer.document.originalName.replace(/[^a-zA-Z0-9._-]/g, '_');
  res.setHeader('Content-Type', offer.document.mimeType);
  res.setHeader('Content-Disposition', `attachment; filename="${safeFilename}"`);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Document-Sha256', actualHash);
  res.send(plaintext);
});

export const updateOfferStatus = asyncHandler(async (req: Request, res: Response) => {
  const actor = req.user!;
  const ip = extractClientIp(req);
  const { status, rejectionReason } = req.body as z.infer<typeof updateOfferStatusSchema>;

  const offer = await findOfferByIdentifier(req.params.id);
  if (!offer) {
    throw new AppError('Offer not found', 404, 'OFFER_NOT_FOUND');
  }

  if (actor.role === 'company_admin' || actor.role === 'hr') {
    if (actor.role === 'hr' && actor.hrVerificationStatus !== 'approved') {
      throw new AppError('Pending HR cannot verify/reject offers', 403, 'HR_VERIFICATION_PENDING');
    }
    const companyMatches =
      (offer.companyId && String(offer.companyId) === String(actor.companyId)) ||
      (await Company.exists({ _id: actor.companyId, name: new RegExp(`^${offer.companyName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') }));
    if (!companyMatches) {
      throw new AppError(
        'Company Admin/HR can only verify or reject offers for their own company',
        403,
        'FORBIDDEN'
      );
    }
  } else if (actor.role !== 'platform_admin') {
    throw new AppError('Only Platform Admin, Company Admin, or Verified HR can update offer status', 403, 'FORBIDDEN');
  }

  const prevStatus = offer.status;
  offer.status = status;

  if (status === 'Verified') {
    offer.verifiedBy = actor._id;
    offer.verifiedAt = new Date();
    offer.rejectionReason = undefined;

    const docHash =
      offer.document?.sha256Hash ||
      computeSha256(
        Buffer.from(
          `${offer.offerId}:${offer.candidateEmail}:${offer.companyName}:${offer.role}:${offer.ctc}`
        )
      );

    const sig = await signOfferHash({
      offerId: offer.offerId,
      documentHash: docHash,
      candidateEmail: offer.candidateEmail,
      companyName: offer.companyName,
      role: offer.role,
      ctc: offer.ctc,
    });
    offer.digitalSignature = sig;

    const block = await appendLedgerBlock({
      offerObjectId: offer._id,
      offerId: offer.offerId,
      documentHash: docHash,
      digitalSignature: sig.signature,
      keyId: sig.keyId,
      issuerId: offer.issuedBy || actor._id,
      candidateEmail: offer.candidateEmail,
      companyName: offer.companyName,
      role: offer.role,
      status: 'Verified',
    });
    offer.ledgerBlockIndex = block.index;
    offer.ledgerBlockHash = block.hash;
  } else {
    offer.rejectionReason = rejectionReason || 'Rejected during verification review';
  }

  await offer.save();

  await logAudit({
    action: 'OFFER_STATUS_CHANGED',
    actorId: actor._id,
    actorRole: actor.role,
    actorEmail: actor.email,
    ipAddress: ip,
    targetType: 'Offer',
    targetId: offer.offerId,
    previousValue: { status: prevStatus },
    newValue: {
      status: offer.status,
      rejectionReason: offer.rejectionReason,
      ledgerBlockIndex: offer.ledgerBlockIndex,
    },
  });

  if (offer.candidateId) {
    await Notification.create({
      userId: offer.candidateId,
      type: status === 'Verified' ? 'OFFER_VERIFIED' : 'OFFER_REJECTED',
      title: `Offer ${offer.offerId} ${status}`,
      message:
        status === 'Verified'
          ? `Your ${offer.role} offer at ${offer.companyName} is now cryptographically verified.`
          : `Your ${offer.role} offer at ${offer.companyName} was rejected: ${offer.rejectionReason}`,
      relatedOfferId: offer._id,
    });
  }

  res.json({
    success: true,
    offer,
  });
});

export const verifyOfferDigitalSignature = asyncHandler(async (req: Request, res: Response) => {
  const offer = await findOfferByIdentifier(req.params.id);
  if (!offer) {
    throw new AppError('Offer not found', 404, 'OFFER_NOT_FOUND');
  }

  if (!offer.digitalSignature?.signature) {
    return res.json({
      success: true,
      signed: false,
      valid: false,
      message: 'Offer has not been digitally signed yet (status must be Verified)',
    });
  }

  const docHash =
    offer.document?.sha256Hash ||
    computeSha256(
      Buffer.from(
        `${offer.offerId}:${offer.candidateEmail}:${offer.companyName}:${offer.role}:${offer.ctc}`
      )
    );

  const sigCheck = await verifyOfferSignature(
    {
      offerId: offer.offerId,
      documentHash: docHash,
      candidateEmail: offer.candidateEmail,
      companyName: offer.companyName,
      role: offer.role,
      ctc: offer.ctc,
    },
    offer.digitalSignature.signature
  );

  let documentIntegrityValid = true;
  if (offer.document?.encryptedPath) {
    const decrypted = await readEncryptedDocument(
      offer.document.encryptedPath,
      offer.document.iv,
      offer.document.authTag
    );
    documentIntegrityValid = computeSha256(decrypted) === offer.document.sha256Hash;
  }

  const ledgerBlock = await LedgerBlock.findOne({ offerId: offer.offerId }).lean();
  const publicKeyInfo = await getPublicKeyInfo();

  res.json({
    success: true,
    signed: true,
    valid: sigCheck.valid && documentIntegrityValid,
    signatureValid: sigCheck.valid,
    documentIntegrityValid,
    offerId: offer.offerId,
    status: offer.status,
    keyId: sigCheck.keyId,
    algorithm: sigCheck.algorithm,
    payloadHash: sigCheck.payloadHash,
    ledgerBlock: ledgerBlock
      ? {
          index: ledgerBlock.index,
          hash: ledgerBlock.hash,
          prevHash: ledgerBlock.prevHash,
          timestamp: ledgerBlock.timestamp,
        }
      : null,
    publicKey: publicKeyInfo.publicKey,
  });
});

export const publicVerifyOffer = asyncHandler(async (req: Request, res: Response) => {
  const offer = await Offer.findOne({ offerId: req.params.offerId.toUpperCase() }).lean();
  if (!offer) {
    return res.status(404).json({
      success: false,
      valid: false,
      code: 'OFFER_NOT_FOUND',
      message: 'Offer ID not found in Signet registry',
    });
  }

  const ledgerBlock = await LedgerBlock.findOne({ offerId: offer.offerId }).lean();
  let signatureValid = false;
  if (offer.digitalSignature?.signature) {
    const docHash =
      offer.document?.sha256Hash ||
      computeSha256(
        Buffer.from(
          `${offer.offerId}:${offer.candidateEmail}:${offer.companyName}:${offer.role}:${offer.ctc}`
        )
      );
    const check = await verifyOfferSignature(
      {
        offerId: offer.offerId,
        documentHash: docHash,
        candidateEmail: offer.candidateEmail,
        companyName: offer.companyName,
        role: offer.role,
        ctc: offer.ctc,
      },
      offer.digitalSignature.signature
    );
    signatureValid = check.valid;
  }

  // Public verification returns ONLY valid/invalid, company, role, issueDate, status. Never salary or personal data.
  res.json({
    success: true,
    valid: offer.status === 'Verified',
    verification: {
      valid: offer.status === 'Verified',
      offerId: offer.offerId,
      company: offer.companyName,
      role: offer.role,
      issueDate: offer.createdAt,
      validUntil: offer.validUntil,
      status: offer.status,
      signatureValid,
      ledgerAnchored: Boolean(ledgerBlock),
      ledgerBlockIndex: ledgerBlock?.index ?? null,
      ledgerBlockHash: ledgerBlock?.hash ?? null,
    },
  });
});
