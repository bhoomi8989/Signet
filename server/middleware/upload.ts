import { NextFunction, Request, Response } from 'express';
import multer from 'multer';
import { FILE_LIMITS } from '../config/constants.ts';
import { AppError } from '../utils/AppError.ts';

const ALLOWED_MIMES = new Set(['application/pdf', 'image/png', 'image/jpeg']);

function checkMagicBytes(buf: Buffer, mime: string): boolean {
  const isPdf = buf.length >= 4 && buf.subarray(0, 4).toString('ascii') === '%PDF';
  const isPng =
    buf.length >= 8 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47;
  const isJpg =
    buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;

  return (
    (mime === 'application/pdf' && isPdf) ||
    (mime === 'image/png' && isPng) ||
    (mime === 'image/jpeg' && isJpg)
  );
}

export const uploadOfferFile = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: FILE_LIMITS.MAX_DOCUMENT_BYTES,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIMES.has(file.mimetype)) {
      return cb(
        new AppError(
          'Unsupported file type. Only PDF, PNG, and JPG/JPEG files up to 5MB are allowed.',
          400,
          'INVALID_FILE_TYPE'
        )
      );
    }
    cb(null, true);
  },
});

export const uploadEvidenceFiles = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: FILE_LIMITS.MAX_DOCUMENT_BYTES,
    files: FILE_LIMITS.MAX_EVIDENCE_FILES,
  },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIMES.has(file.mimetype)) {
      return cb(
        new AppError(
          'Unsupported evidence file type. Only PDF, PNG, and JPG/JPEG files up to 5MB are allowed.',
          400,
          'INVALID_FILE_TYPE'
        )
      );
    }
    cb(null, true);
  },
});

export const uploadCsvFile = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: FILE_LIMITS.MAX_CSV_BYTES,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    const allowedCsvMimes = new Set([
      'text/csv',
      'application/csv',
      'application/vnd.ms-excel',
      'text/plain',
    ]);
    if (!allowedCsvMimes.has(file.mimetype) && !file.originalname.toLowerCase().endsWith('.csv')) {
      return cb(new AppError('Only CSV files up to 2MB are allowed.', 400, 'INVALID_CSV_FILE'));
    }
    cb(null, true);
  },
});

export function verifyFileMagicBytes(req: Request, _res: Response, next: NextFunction) {
  if (req.file && !checkMagicBytes(req.file.buffer, req.file.mimetype)) {
    return next(
      new AppError(
        'File signature does not match declared MIME type. Upload rejected for security.',
        400,
        'FILE_SIGNATURE_MISMATCH'
      )
    );
  }

  if (Array.isArray(req.files)) {
    for (const f of req.files) {
      if (!checkMagicBytes(f.buffer, f.mimetype)) {
        return next(
          new AppError(
            `Evidence file "${f.originalname}" failed signature validation.`,
            400,
            'FILE_SIGNATURE_MISMATCH'
          )
        );
      }
    }
  }

  next();
}
