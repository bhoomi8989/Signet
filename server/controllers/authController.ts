import bcrypt from 'bcryptjs';
import { Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { PAGINATION_LIMITS } from '../config/constants.ts';
import { env } from '../config/env.ts';
import { extractClientIp } from '../middleware/auth.ts';
import { Company } from '../models/Company.ts';
import { Notification } from '../models/Notification.ts';
import { User, UserRole } from '../models/User.ts';
import { logAudit } from '../services/auditService.ts';
import { AppError } from '../utils/AppError.ts';
import { asyncHandler } from '../utils/asyncHandler.ts';
import { parsePagination } from '../utils/pagination.ts';

export const registerSchema = z.object({
  name: z.string().min(2).max(120),
  email: z.string().email().toLowerCase(),
  password: z.string().min(6).max(128),
  role: z.enum(['candidate', 'hr', 'company_admin', 'platform_admin']).default('candidate'),
  companyId: z.string().optional(),
  companyName: z.string().min(2).max(160).optional(),
  companyDomain: z.string().min(3).max(120).optional(),
  studentId: z.string().optional(),
  university: z.string().optional(),
  graduationYear: z.number().int().min(1990).max(2040).optional(),
  department: z.string().optional(),
  designation: z.string().optional(),
});

export const loginSchema = z.object({
  email: z.string().email().toLowerCase(),
  password: z.string().min(1),
});

export const verifyHrSchema = z.object({
  status: z.enum(['approved', 'rejected']),
});

function signJwt(userId: string, role: UserRole, email: string): string {
  return jwt.sign({ userId, role, email }, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn as jwt.SignOptions['expiresIn'],
  });
}

function sanitizeUserResponse(user: InstanceType<typeof User>) {
  return {
    id: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
    companyId: user.companyId,
    hrVerificationStatus: user.hrVerificationStatus,
    isBlacklisted: user.isBlacklisted,
    studentId: user.studentId,
    university: user.university,
    graduationYear: user.graduationYear,
    department: user.department,
    designation: user.designation,
    createdAt: user.createdAt,
  };
}

export const register = asyncHandler(async (req: Request, res: Response) => {
  const data = req.body as z.infer<typeof registerSchema>;
  const ip = extractClientIp(req);

  const existing = await User.findOne({ email: data.email }).lean();
  if (existing) {
    throw new AppError('An account with this email already exists', 409, 'EMAIL_EXISTS');
  }

  let resolvedCompanyId = data.companyId;
  let hrVerificationStatus: 'none' | 'pending' | 'approved' | 'rejected' = 'none';

  if (data.role === 'hr') {
    if (!data.companyId) {
      throw new AppError(
        'HR registration requires selecting an existing company (companyId)',
        400,
        'COMPANY_REQUIRED'
      );
    }
    const company = await Company.findById(data.companyId).lean();
    if (!company) {
      throw new AppError('Selected company not found', 404, 'COMPANY_NOT_FOUND');
    }
    if (company.isBlacklisted) {
      throw new AppError(
        `Selected company "${company.name}" is blacklisted and cannot accept new HR members.`,
        403,
        'COMPANY_BLACKLISTED',
        { appealUrl: '/api/appeals', blacklistEntryId: company.blacklistEntryId }
      );
    }
    resolvedCompanyId = String(company._id);
    hrVerificationStatus = 'pending';
  } else if (data.role === 'company_admin') {
    if (data.companyId) {
      const company = await Company.findById(data.companyId).lean();
      if (!company) {
        throw new AppError('Selected company not found', 404, 'COMPANY_NOT_FOUND');
      }
      if (company.isBlacklisted) {
        throw new AppError(
          `Company "${company.name}" is blacklisted.`,
          403,
          'COMPANY_BLACKLISTED',
          { appealUrl: '/api/appeals', blacklistEntryId: company.blacklistEntryId }
        );
      }
      resolvedCompanyId = String(company._id);
    } else if (data.companyName && data.companyDomain) {
      const slug = data.companyName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
      const existingCompany = await Company.findOne({
        $or: [{ slug }, { domain: data.companyDomain.toLowerCase() }],
      }).lean();
      if (existingCompany) {
        resolvedCompanyId = String(existingCompany._id);
      } else {
        const created = await Company.create({
          name: data.companyName,
          slug: `${slug}-${Date.now().toString(36)}`,
          domain: data.companyDomain.toLowerCase(),
          officialEmailDomains: [data.companyDomain.toLowerCase()],
          verificationStatus: 'pending',
          isVerified: false,
        });
        resolvedCompanyId = String(created._id);
      }
    } else {
      throw new AppError(
        'Company Admin registration requires companyId or companyName + companyDomain',
        400,
        'COMPANY_REQUIRED'
      );
    }
    hrVerificationStatus = 'approved';
  }

  const passwordHash = await bcrypt.hash(data.password, 10);

  const user = await User.create({
    name: data.name,
    email: data.email,
    passwordHash,
    role: data.role,
    companyId: resolvedCompanyId,
    hrVerificationStatus,
    studentId: data.studentId,
    university: data.university,
    graduationYear: data.graduationYear,
    department: data.department,
    designation: data.designation,
  });

  if (data.role === 'hr' && resolvedCompanyId) {
    const companyAdmins = await User.find({
      companyId: resolvedCompanyId,
      role: 'company_admin',
      isActive: true,
    }).lean();
    for (const admin of companyAdmins) {
      await Notification.create({
        userId: admin._id,
        type: 'HR_APPROVED',
        title: 'New HR Verification Pending',
        message: `${user.name} (${user.email}) registered as HR and is awaiting verification.`,
        relatedEntityId: user._id,
      });
    }
  }

  await logAudit({
    action: 'USER_REGISTERED',
    actorId: user._id,
    actorRole: user.role,
    actorEmail: user.email,
    ipAddress: ip,
    targetType: 'User',
    targetId: String(user._id),
    newValue: {
      role: user.role,
      companyId: user.companyId,
      hrVerificationStatus: user.hrVerificationStatus,
    },
  });

  const token = signJwt(String(user._id), user.role, user.email);

  res.status(201).json({
    success: true,
    message:
      user.hrVerificationStatus === 'pending'
        ? 'Registration successful. Your HR account status is "Pending HR Verification" until approved by a Company Admin or Platform Admin.'
        : 'Registration successful.',
    token,
    user: sanitizeUserResponse(user),
  });
});

export const login = asyncHandler(async (req: Request, res: Response) => {
  const { email, password } = req.body as z.infer<typeof loginSchema>;
  const ip = extractClientIp(req);

  const user = await User.findOne({ email: email.toLowerCase() }).select('+passwordHash');
  if (!user) {
    throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
  }

  const validPassword = await bcrypt.compare(password, user.passwordHash);
  if (!validPassword) {
    throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
  }

  if (!user.isActive) {
    throw new AppError('Account is deactivated', 403, 'ACCOUNT_INACTIVE');
  }

  if (user.isBlacklisted) {
    throw new AppError(
      `Your account is blacklisted: ${user.blacklistReason || 'Trust & safety violation'}. You may submit an appeal at /api/appeals.`,
      403,
      'BLACKLISTED',
      {
        targetType: 'user',
        blacklistEntryId: user.blacklistEntryId,
        appealUrl: '/api/appeals',
      }
    );
  }

  if (user.companyId) {
    const company = await Company.findById(user.companyId).lean();
    if (company?.isBlacklisted) {
      throw new AppError(
        `Your company "${company.name}" is blacklisted: ${company.blacklistReason || 'Trust & safety violation'}. Submit an appeal at /api/appeals.`,
        403,
        'COMPANY_BLACKLISTED',
        {
          targetType: 'company',
          companyId: company._id,
          blacklistEntryId: company.blacklistEntryId,
          appealUrl: '/api/appeals',
        }
      );
    }
  }

  user.lastLoginAt = new Date();
  await user.save();

  await logAudit({
    action: 'USER_LOGIN',
    actorId: user._id,
    actorRole: user.role,
    actorEmail: user.email,
    ipAddress: ip,
    targetType: 'User',
    targetId: String(user._id),
  });

  const token = signJwt(String(user._id), user.role, user.email);

  res.json({
    success: true,
    token,
    user: sanitizeUserResponse(user),
  });
});

export const getMe = asyncHandler(async (req: Request, res: Response) => {
  const user = await User.findById(req.user!._id)
    .populate('companyId', 'name domain isVerified verificationStatus isBlacklisted')
    .lean();
  res.json({
    success: true,
    user,
  });
});

export const listPendingHR = asyncHandler(async (req: Request, res: Response) => {
  const filter: Record<string, unknown> = { role: 'hr' };
  if (req.query.status) {
    filter.hrVerificationStatus = String(req.query.status);
  }
  if (req.user!.role === 'company_admin') {
    filter.companyId = req.user!.companyId;
  }

  const { limit, skip } = parsePagination(req.query, {
    defaultLimit: PAGINATION_LIMITS.DEFAULT_LIMIT,
    maxLimit: PAGINATION_LIMITS.MAX_LIMIT,
  });

  const hrUsers = await User.find(filter)
    .populate('companyId', 'name domain isVerified')
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit)
    .lean();

  res.json({
    success: true,
    count: hrUsers.length,
    users: hrUsers,
  });
});

export const verifyHR = asyncHandler(async (req: Request, res: Response) => {
  const { userId } = req.params;
  const { status } = req.body as z.infer<typeof verifyHrSchema>;
  const ip = extractClientIp(req);

  const targetUser = await User.findById(userId);
  if (!targetUser || targetUser.role !== 'hr') {
    throw new AppError('HR user not found', 404, 'USER_NOT_FOUND');
  }

  if (
    req.user!.role === 'company_admin' &&
    String(targetUser.companyId) !== String(req.user!.companyId)
  ) {
    throw new AppError(
      'Company Admin can only verify HR members belonging to their own company',
      403,
      'FORBIDDEN'
    );
  }

  const prevStatus = targetUser.hrVerificationStatus;
  targetUser.hrVerificationStatus = status;
  targetUser.hrVerifiedBy = req.user!._id;
  targetUser.hrVerifiedAt = new Date();
  await targetUser.save();

  await Notification.create({
    userId: targetUser._id,
    type: 'HR_APPROVED',
    title: status === 'approved' ? 'HR Verification Approved' : 'HR Verification Rejected',
    message:
      status === 'approved'
        ? 'Your HR account has been verified. You may now issue offers and request candidate consent.'
        : 'Your HR verification request was rejected by an administrator.',
    relatedEntityId: targetUser._id,
  });

  await logAudit({
    action: 'HR_VERIFICATION_UPDATED',
    actorId: req.user!._id,
    actorRole: req.user!.role,
    actorEmail: req.user!.email,
    ipAddress: ip,
    targetType: 'User',
    targetId: String(targetUser._id),
    previousValue: { hrVerificationStatus: prevStatus },
    newValue: { hrVerificationStatus: status },
  });

  res.json({
    success: true,
    message: `HR user ${status}`,
    user: sanitizeUserResponse(targetUser),
  });
});
