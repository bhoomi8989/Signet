import { Router } from 'express';
import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import { RATE_LIMITS } from '../config/constants.ts';
import { handleChat } from '../controllers/chatController.ts';
import { protect } from '../middleware/auth.ts';

const router = Router();

const chatLimiter = rateLimit({
  windowMs: RATE_LIMITS.CHAT_WINDOW_MS,
  max: RATE_LIMITS.CHAT_MAX,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => req.user?._id?.toString() || (req.ip ? ipKeyGenerator(req.ip) : 'anonymous'),
  message: {
    success: false,
    code: 'RATE_LIMIT_EXCEEDED',
    message: 'Signet Assistant rate limit reached (20 requests/minute). Please pause a moment before asking again.',
  },
});

router.post('/', protect, chatLimiter, handleChat);

export default router;
