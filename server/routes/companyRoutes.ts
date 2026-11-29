import { Router } from 'express';
import {
  createCompany,
  createCompanySchema,
  getCompanyById,
  listCompanies,
  updateCompanyProfile,
  updateCompanySchema,
  verifyCompany,
  verifyCompanySchema,
} from '../controllers/companyController.ts';
import { authorize, protect } from '../middleware/auth.ts';
import { validateBody } from '../middleware/validate.ts';

const router = Router();

router.get('/', listCompanies);
router.get('/:id', protect, getCompanyById);
router.post(
  '/',
  protect,
  authorize('company_admin', 'platform_admin'),
  validateBody(createCompanySchema),
  createCompany
);
router.put(
  '/:id',
  protect,
  authorize('company_admin', 'platform_admin'),
  validateBody(updateCompanySchema),
  updateCompanyProfile
);
router.patch(
  '/:id/verify',
  protect,
  authorize('platform_admin'),
  validateBody(verifyCompanySchema),
  verifyCompany
);

export default router;
