import { Router } from 'express';
import {
  compareCandidateOffers,
  exportAdminAnalytics,
  getAdminSummary,
  getAnalyticsOverview,
  getMarketBenchmarks,
} from '../controllers/analyticsController.ts';
import { authorize, protect } from '../middleware/auth.ts';

const router = Router();

router.get('/overview', protect, getAnalyticsOverview);
router.get('/compare', protect, authorize('candidate', 'platform_admin'), compareCandidateOffers);
router.get('/benchmarks', protect, getMarketBenchmarks);
router.get('/admin-summary', protect, authorize('platform_admin'), getAdminSummary);
router.get('/export', protect, authorize('platform_admin'), exportAdminAnalytics);

export default router;
