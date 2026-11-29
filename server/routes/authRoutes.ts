import { Router } from 'express';
import {
  getMe,
  listPendingHR,
  login,
  loginSchema,
  register,
  registerSchema,
  verifyHR,
  verifyHrSchema,
} from '../controllers/authController.ts';
import { authorize, protect } from '../middleware/auth.ts';
import { authLimiter } from '../middleware/rateLimiter.ts';
import { validateBody } from '../middleware/validate.ts';

const router = Router();

router.post('/register', authLimiter, validateBody(registerSchema), register);
router.post('/login', authLimiter, validateBody(loginSchema), login);
router.get('/me', protect, getMe);
router.get('/hr', protect, authorize('company_admin', 'platform_admin'), listPendingHR);
router.patch(
  '/hr/:userId/verify',
  protect,
  authorize('company_admin', 'platform_admin'),
  validateBody(verifyHrSchema),
  verifyHR
);

export default router;
