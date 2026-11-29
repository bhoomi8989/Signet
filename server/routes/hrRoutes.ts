import { Router } from 'express';
import {
  checkCandidateOtherOffers,
  confirmBulkOffersCsv,
  confirmBulkSchema,
  exportCompanyRecordsCsv,
  getVerificationQueue,
  listCompanyRecords,
  previewBulkOffersCsv,
} from '../controllers/hrController.ts';
import { authorize, protect, requireVerifiedHR } from '../middleware/auth.ts';
import { uploadCsvFile } from '../middleware/upload.ts';
import { validateBody } from '../middleware/validate.ts';

const router = Router();

router.use(protect, authorize('hr', 'company_admin', 'platform_admin'), requireVerifiedHR);

router.get('/verification-queue', getVerificationQueue);
router.get('/candidate-offers', checkCandidateOtherOffers);
router.post('/offers/bulk/preview', uploadCsvFile.single('csv'), previewBulkOffersCsv);
router.post('/offers/bulk/confirm', validateBody(confirmBulkSchema), confirmBulkOffersCsv);
router.get('/records', listCompanyRecords);
router.get('/records/export', exportCompanyRecordsCsv);

export default router;
