import { Router } from 'express';
import multer from 'multer';
import {
  uploadResume,
  getMyResume,
  updateResumeConsent,
  listHrReadyResumes,
  downloadCandidateResume,
} from '../controllers/resumeController.ts';
import { authorize, protect, requireVerifiedHR } from '../middleware/auth.ts';

const router = Router();

// Multer upload config (max 5MB, PDF/DOCX)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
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
      cb(new Error('Only PDF and DOCX resume documents are allowed.'));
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
