import { Request, Response } from 'express';
import { z } from 'zod';
import { PAGINATION_LIMITS } from '../config/constants.ts';
import { extractClientIp } from '../middleware/auth.ts';
import { Company } from '../models/Company.ts';
import { logAudit } from '../services/auditService.ts';
import { AppError } from '../utils/AppError.ts';
import { asyncHandler } from '../utils/asyncHandler.ts';
import { parsePagination } from '../utils/pagination.ts';

export const createCompanySchema = z.object({
  name: z.string().min(2).max(160),
  domain: z.string().min(3).max(120).toLowerCase(),
  officialEmailDomains: z.array(z.string().toLowerCase()).optional(),
  industry: z.string().optional(),
  website: z.string().optional(),
  registrationNumber: z.string().optional(),
  gstNumber: z.string().max(30).optional(),
  cinNumber: z.string().max(30).optional(),
  headquarters: z.string().optional(),
});

export const updateCompanySchema = z.object({
  name: z.string().min(2).max(160).optional(),
  officialEmailDomains: z.array(z.string().toLowerCase()).optional(),
  industry: z.string().optional(),
  website: z.string().optional(),
  registrationNumber: z.string().optional(),
  gstNumber: z.string().max(30).optional(),
  cinNumber: z.string().max(30).optional(),
  headquarters: z.string().optional(),
});

export const verifyCompanySchema = z.object({
  verificationStatus: z.enum(['verified', 'rejected', 'pending']),
  verificationNotes: z.string().max(500).optional(),
});

export const listCompanies = asyncHandler(async (req: Request, res: Response) => {
  const filter: Record<string, unknown> = {};
  if (req.query.verified === 'true') filter.isVerified = true;
  if (req.query.status) filter.verificationStatus = String(req.query.status);

  const { limit, skip } = parsePagination(req.query, {
    defaultLimit: PAGINATION_LIMITS.DEFAULT_LIMIT,
    maxLimit: PAGINATION_LIMITS.MAX_LIMIT,
  });

  const companies = await Company.find(filter)
    .sort({ name: 1 })
    .skip(skip)
    .limit(limit)
    .lean();
  res.json({
    success: true,
    count: companies.length,
    companies,
  });
});

export const getCompanyById = asyncHandler(async (req: Request, res: Response) => {
  const company = await Company.findById(req.params.id).lean();
  if (!company) {
    throw new AppError('Company not found', 404, 'COMPANY_NOT_FOUND');
  }
  res.json({ success: true, company });
});

export const createCompany = asyncHandler(async (req: Request, res: Response) => {
  const data = req.body as z.infer<typeof createCompanySchema>;
  const ip = extractClientIp(req);

  const slugBase = data.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  const existing = await Company.findOne({ domain: data.domain.toLowerCase() }).lean();
  if (existing) {
    throw new AppError('A company with this domain already exists', 409, 'COMPANY_EXISTS');
  }

  const actorDomain = req.user!.email.split('@')[1]?.toLowerCase() || '';
  const domains = data.officialEmailDomains?.length
    ? data.officialEmailDomains
    : [data.domain.toLowerCase()];
  const domainVerified = domains.includes(actorDomain) || req.user!.role === 'platform_admin';

  const isPlatformAdmin = req.user!.role === 'platform_admin';
  const company = await Company.create({
    name: data.name,
    slug: `${slugBase}-${Date.now().toString(36)}`,
    domain: data.domain.toLowerCase(),
    officialEmailDomains: domains,
    industry: data.industry,
    website: data.website,
    registrationNumber: data.registrationNumber,
    gstNumber: data.gstNumber,
    cinNumber: data.cinNumber,
    domainVerified,
    headquarters: data.headquarters,
    isVerified: isPlatformAdmin,
    verificationStatus: isPlatformAdmin ? 'verified' : 'pending',
    verifiedBy: isPlatformAdmin ? req.user!._id : undefined,
    verifiedAt: isPlatformAdmin ? new Date() : undefined,
    createdBy: req.user!._id,
  });

  await logAudit({
    action: 'COMPANY_CREATED',
    actorId: req.user!._id,
    actorRole: req.user!.role,
    actorEmail: req.user!.email,
    ipAddress: ip,
    targetType: 'Company',
    targetId: String(company._id),
    newValue: {
      name: company.name,
      domain: company.domain,
      gstNumber: company.gstNumber,
      cinNumber: company.cinNumber,
      domainVerified: company.domainVerified,
      isVerified: company.isVerified,
    },
  });

  res.status(201).json({
    success: true,
    company,
  });
});

export const updateCompanyProfile = asyncHandler(async (req: Request, res: Response) => {
  const data = req.body as z.infer<typeof updateCompanySchema>;
  const ip = extractClientIp(req);

  const company = await Company.findById(req.params.id);
  if (!company) {
    throw new AppError('Company not found', 404, 'COMPANY_NOT_FOUND');
  }

  if (
    req.user!.role === 'company_admin' &&
    String(req.user!.companyId) !== String(company._id)
  ) {
    throw new AppError('Company Admin can only update their own company profile', 403, 'FORBIDDEN');
  }

  const prev = {
    name: company.name,
    gstNumber: company.gstNumber,
    cinNumber: company.cinNumber,
    registrationNumber: company.registrationNumber,
  };

  if (data.name !== undefined) company.name = data.name;
  if (data.officialEmailDomains !== undefined) {
    company.officialEmailDomains = data.officialEmailDomains;
  }
  if (data.industry !== undefined) company.industry = data.industry;
  if (data.website !== undefined) company.website = data.website;
  if (data.registrationNumber !== undefined) company.registrationNumber = data.registrationNumber;
  if (data.gstNumber !== undefined) company.gstNumber = data.gstNumber;
  if (data.cinNumber !== undefined) company.cinNumber = data.cinNumber;
  if (data.headquarters !== undefined) company.headquarters = data.headquarters;

  const actorDomain = req.user!.email.split('@')[1]?.toLowerCase() || '';
  if (company.officialEmailDomains.includes(actorDomain) || company.domain === actorDomain) {
    company.domainVerified = true;
  }

  await company.save();

  await logAudit({
    action: 'COMPANY_PROFILE_UPDATED',
    actorId: req.user!._id,
    actorRole: req.user!.role,
    actorEmail: req.user!.email,
    ipAddress: ip,
    targetType: 'Company',
    targetId: String(company._id),
    previousValue: prev,
    newValue: {
      name: company.name,
      gstNumber: company.gstNumber,
      cinNumber: company.cinNumber,
      registrationNumber: company.registrationNumber,
      domainVerified: company.domainVerified,
    },
  });

  res.json({ success: true, company });
});

export const verifyCompany = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  const { verificationStatus, verificationNotes } = req.body as z.infer<typeof verifyCompanySchema>;
  const ip = extractClientIp(req);

  const company = await Company.findById(id);
  if (!company) {
    throw new AppError('Company not found', 404, 'COMPANY_NOT_FOUND');
  }

  const prev = {
    verificationStatus: company.verificationStatus,
    isVerified: company.isVerified,
  };

  company.verificationStatus = verificationStatus;
  company.isVerified = verificationStatus === 'verified';
  company.verificationNotes = verificationNotes;
  company.verifiedBy = req.user!._id;
  company.verifiedAt = new Date();
  await company.save();

  await logAudit({
    action: 'COMPANY_VERIFICATION_UPDATED',
    actorId: req.user!._id,
    actorRole: req.user!.role,
    actorEmail: req.user!.email,
    ipAddress: ip,
    targetType: 'Company',
    targetId: String(company._id),
    previousValue: prev,
    newValue: {
      verificationStatus: company.verificationStatus,
      isVerified: company.isVerified,
      verificationNotes,
    },
  });

  res.json({
    success: true,
    company,
  });
});
