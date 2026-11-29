import { Router } from 'express';
import {
  downloadCandidateResume,
  getCandidateProfile,
  getMyOffers,
  updateCandidateProfile,
} from '../controllers/candidateController.ts';
import { authorize, protect } from '../middleware/auth.ts';
import { uploadOfferFile, verifyFileMagicBytes } from '../middleware/upload.ts';

const router = Router();

router.get('/profile', protect, getCandidateProfile);
router.put(
  '/profile',
  protect,
  authorize('candidate', 'platform_admin'),
  uploadOfferFile.single('resume'),
  verifyFileMagicBytes,
  updateCandidateProfile
);
router.get('/resume', protect, downloadCandidateResume);
router.get('/:userId/resume', protect, downloadCandidateResume);
router.get('/offers', protect, authorize('candidate', 'platform_admin'), getMyOffers);

export default router;
