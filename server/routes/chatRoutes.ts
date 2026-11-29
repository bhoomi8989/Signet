import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { handleChat } from '../controllers/chatController.ts';
import { protect } from '../middleware/auth.ts';

const router = Router();

const chatLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => req.user?._id?.toString() || req.ip || 'anonymous',
  message: {
    success: false,
    code: 'RATE_LIMIT_EXCEEDED',
    message: 'Signet Assistant rate limit reached (20 requests/minute). Please pause a moment before asking again.',
  },
});

router.post('/', protect, chatLimiter, handleChat);

export default router;
