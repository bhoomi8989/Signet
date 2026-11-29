import { Router } from 'express';
import {
  updateCandidateStatusSchema,
  updateOfferCandidateStatus,
} from '../controllers/candidateController.ts';
import {
  createOffer,
  downloadOfferDocument,
  getOfferById,
  listOffers,
  ocrPrefillOffer,
  publicVerifyOffer,
  updateOfferStatus,
  updateOfferStatusSchema,
  verifyOfferDigitalSignature,
} from '../controllers/offerController.ts';
import { authorize, optionalProtect, protect, requireVerifiedHR } from '../middleware/auth.ts';
import { uploadOfferFile, verifyFileMagicBytes } from '../middleware/upload.ts';
import { validateBody } from '../middleware/validate.ts';

const router = Router();

router.get('/public/verify/:offerId', publicVerifyOffer);

router.post(
  '/ocr-prefill',
  protect,
  authorize('candidate', 'hr', 'company_admin', 'platform_admin'),
  uploadOfferFile.single('document'),
  verifyFileMagicBytes,
  ocrPrefillOffer
);

router.post(
  '/',
  protect,
  authorize('candidate', 'hr', 'company_admin', 'platform_admin'),
  requireVerifiedHR,
  uploadOfferFile.single('document'),
  verifyFileMagicBytes,
  createOffer
);

router.get('/', protect, listOffers);
router.get('/:id', protect, getOfferById);
router.get('/:id/document', protect, downloadOfferDocument);
router.patch(
  '/:id/status',
  protect,
  authorize('hr', 'company_admin', 'platform_admin'),
  requireVerifiedHR,
  validateBody(updateOfferStatusSchema),
  updateOfferStatus
);
router.patch(
  '/:id/candidate-status',
  protect,
  authorize('candidate', 'hr', 'company_admin', 'platform_admin'),
  requireVerifiedHR,
  validateBody(updateCandidateStatusSchema),
  updateOfferCandidateStatus
);
router.post('/:id/verify-signature', optionalProtect, verifyOfferDigitalSignature);

export default router;
