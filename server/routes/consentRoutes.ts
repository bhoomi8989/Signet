import { Router } from 'express';
import {
  createConsentRequestSchema,
  createDirectConsentGrantSchema,
  grantConsent,
  listConsentGrants,
  listConsentRequests,
  requestConsent,
  respondConsentRequest,
  respondConsentRequestSchema,
  revokeConsent,
  updateOfferConsentSettings,
  updateOfferConsentSettingsSchema,
} from '../controllers/consentController.ts';
import { authorize, protect, requireVerifiedHR } from '../middleware/auth.ts';
import { validateBody } from '../middleware/validate.ts';

const router = Router();

router.put(
  '/offers/:offerId/settings',
  protect,
  authorize('candidate', 'platform_admin'),
  validateBody(updateOfferConsentSettingsSchema),
  updateOfferConsentSettings
);

router.post(
  '/requests',
  protect,
  authorize('hr', 'company_admin', 'platform_admin'),
  requireVerifiedHR,
  validateBody(createConsentRequestSchema),
  requestConsent
);
router.get('/requests', protect, listConsentRequests);
router.patch(
  '/requests/:id/respond',
  protect,
  authorize('candidate', 'platform_admin'),
  validateBody(respondConsentRequestSchema),
  respondConsentRequest
);

router.post(
  '/grants',
  protect,
  authorize('candidate'),
  validateBody(createDirectConsentGrantSchema),
  grantConsent
);
router.get('/grants', protect, listConsentGrants);
router.patch(
  '/grants/:id/revoke',
  protect,
  authorize('candidate', 'platform_admin'),
  revokeConsent
);

export default router;
