import { Router } from 'express';
import multer from 'multer';
import { FILE_LIMITS } from '../config/constants.ts';
import {
  uploadResume,
  getMyResume,
  updateResumeConsent,
  listHrReadyResumes,
  downloadCandidateResume,
} from '../controllers/resumeController.ts';
import { authorize, protect, requireVerifiedHR } from '../middleware/auth.ts';
import { AppError } from '../utils/AppError.ts';

const router = Router();

// Multer upload config (max 5MB, PDF/DOCX)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: FILE_LIMITS.MAX_DOCUMENT_BYTES },
  fileFilter: (_req, file, cb) => {
    const ext = file.originalname.toLowerCase();
    if (
      ext.endsWith('.pdf') ||
      ext.endsWith('.docx') ||
      file.mimetype === 'application/pdf' ||
      file.mimetype.includes('wordprocessingml')
    ) {
      cb(null, true);
    } else {
      cb(new AppError('Only PDF and DOCX resume documents are allowed.', 400, 'INVALID_FILE_TYPE'));
    }
  },
});

// Candidate endpoints
router.post('/upload', protect, authorize('candidate'), upload.single('resume'), uploadResume);
router.get('/my', protect, authorize('candidate'), getMyResume);
router.patch('/consent', protect, authorize('candidate'), updateResumeConsent);

// HR / Company Admin endpoints
router.get('/hr/list', protect, authorize('hr', 'company_admin', 'platform_admin'), requireVerifiedHR, listHrReadyResumes);
router.get('/hr/download/:id', protect, authorize('hr', 'company_admin', 'platform_admin'), requireVerifiedHR, downloadCandidateResume);

export default router;
