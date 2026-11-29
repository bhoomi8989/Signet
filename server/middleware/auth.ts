import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.ts';
import { Company } from '../models/Company.ts';
import { IUser, User, UserRole } from '../models/User.ts';
import { AppError } from '../utils/AppError.ts';
import { asyncHandler } from '../utils/asyncHandler.ts';

export interface AuthTokenPayload {
  userId: string;
  role: UserRole;
  email: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: IUser;
      clientIp?: string;
    }
  }
}

export function extractClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  return req.ip || req.socket?.remoteAddress || 'unknown';
}

export const protect = asyncHandler(async (req: Request, _res: Response, next: NextFunction) => {
  req.clientIp = extractClientIp(req);

  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new AppError('Authentication token is required', 401, 'UNAUTHORIZED');
  }

  const token = authHeader.slice(7).trim();
  let decoded: AuthTokenPayload;
  try {
    decoded = jwt.verify(token, env.jwtSecret) as AuthTokenPayload;
  } catch {
    throw new AppError('Invalid or expired authentication token', 401, 'INVALID_TOKEN');
  }

  const user = await User.findById(decoded.userId);
  if (!user || !user.isActive) {
    throw new AppError('User account not found or inactive', 401, 'ACCOUNT_INACTIVE');
  }

  if (user.isBlacklisted) {
    throw new AppError(
      `Account is blacklisted: ${user.blacklistReason || 'Policy violation'}. Submit an appeal to contest this decision.`,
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
        `Associated company "${company.name}" is blacklisted: ${company.blacklistReason || 'Policy violation'}. Submit an appeal to contest this decision.`,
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

  req.user = user;
  next();
});

export function authorize(...allowedRoles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) {
      return next(new AppError('Authentication required', 401, 'UNAUTHORIZED'));
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(
        new AppError(
          `Access denied: requires role [${allowedRoles.join(', ')}]`,
          403,
          'FORBIDDEN'
        )
      );
    }
    next();
  };
}

export const requireVerifiedHR = (req: Request, _res: Response, next: NextFunction) => {
  if (!req.user) {
    return next(new AppError('Authentication required', 401, 'UNAUTHORIZED'));
  }
  if (req.user.role === 'hr' && req.user.hrVerificationStatus !== 'approved') {
    return next(
      new AppError(
        `HR account is currently "${req.user.hrVerificationStatus}" (Pending HR Verification). A Company Admin or Platform Admin must approve your HR membership before performing this action.`,
        403,
        'HR_VERIFICATION_PENDING',
        { hrVerificationStatus: req.user.hrVerificationStatus }
      )
    );
  }
  next();
};

export const optionalProtect = asyncHandler(
  async (req: Request, _res: Response, next: NextFunction) => {
    req.clientIp = extractClientIp(req);
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return next();
    }
    const token = authHeader.slice(7).trim();
    try {
      const decoded = jwt.verify(token, env.jwtSecret) as AuthTokenPayload;
      const user = await User.findById(decoded.userId);
      if (user && user.isActive && !user.isBlacklisted) {
        req.user = user;
      }
    } catch {
      // Ignore invalid token in optional auth mode
    }
    next();
  }
);

