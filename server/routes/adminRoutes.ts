import { Router } from 'express';
import {
  blacklistTarget,
  checkAuditIntegrity,
  checkLedgerIntegrity,
  createAppealSchema,
  createBlacklistSchema,
  createFraudReport,
  downloadAppealEvidence,
  downloadFraudEvidence,
  getDecisionsLog,
  getLedgerBlockDetail,
  getPublicSafeBlacklistRegistry,
  getUnreadNotificationCount,
  liftBlacklist,
  liftBlacklistSchema,
  listAppeals,
  listAuditLogs,
  listBlacklist,
  listFraudReports,
  listLedgerBlocks,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  provideFraudEvidence,
  resolveFraudReport,
  resolveFraudReportSchema,
  reviewAppeal,
  reviewAppealSchema,
  submitAppeal,
  triggerOfferExpiration,
} from '../controllers/adminController.ts';
import { authorize, optionalProtect, protect, requireVerifiedHR } from '../middleware/auth.ts';
import { uploadEvidenceFiles, verifyFileMagicBytes } from '../middleware/upload.ts';
import { validateBody } from '../middleware/validate.ts';

const router = Router();

// Fraud Reports (with evidence file upload support)
router.post(
  '/fraud-reports',
  protect,
  uploadEvidenceFiles.array('evidenceFiles', 3),
  verifyFileMagicBytes,
  createFraudReport
);
router.get('/fraud-reports', protect, listFraudReports);
router.get('/fraud-reports/:id/evidence/:fileIndex', protect, downloadFraudEvidence);
router.post(
  '/fraud-reports/:id/provide-evidence',
  protect,
  uploadEvidenceFiles.array('evidenceFiles', 3),
  verifyFileMagicBytes,
  provideFraudEvidence
);
router.patch(
  '/fraud-reports/:id',
  protect,
  authorize('platform_admin'),
  validateBody(resolveFraudReportSchema),
  resolveFraudReport
);

// Blacklist & Registry
router.get(
  '/blacklist/registry',
  protect,
  authorize('hr', 'company_admin', 'platform_admin'),
  requireVerifiedHR,
  getPublicSafeBlacklistRegistry
);
router.post(
  '/blacklist',
  protect,
  authorize('platform_admin'),
  validateBody(createBlacklistSchema),
  blacklistTarget
);
router.get('/blacklist', protect, authorize('platform_admin'), listBlacklist);
router.patch(
  '/blacklist/:id/lift',
  protect,
  authorize('platform_admin'),
  validateBody(liftBlacklistSchema),
  liftBlacklist
);

// Appeals (POST accessible without auth so blacklisted entities can submit evidence)
router.post(
  '/appeals',
  uploadEvidenceFiles.array('evidenceFiles', 3),
  verifyFileMagicBytes,
  submitAppeal
);
router.get('/appeals', protect, authorize('platform_admin'), listAppeals);
router.get(
  '/appeals/:id/evidence/:fileIndex',
  protect,
  authorize('platform_admin'),
  downloadAppealEvidence
);
router.patch(
  '/appeals/:id',
  protect,
  authorize('platform_admin'),
  validateBody(reviewAppealSchema),
  reviewAppeal
);

// Audit Trail, Integrity Verification & Decisions Log
router.get('/audit', protect, authorize('platform_admin'), listAuditLogs);
router.get('/audit/verify', protect, authorize('platform_admin'), checkAuditIntegrity);
router.get('/admin/decisions-log', protect, authorize('platform_admin'), getDecisionsLog);

// Ledger Explorer & Chain Verification (public-safe explorer + optional admin enrichment)
router.get('/ledger', optionalProtect, listLedgerBlocks);
router.get('/ledger/verify', checkLedgerIntegrity);
router.get('/ledger/:indexOrHash', getLedgerBlockDetail);

// Notifications
router.get('/notifications', protect, listNotifications);
router.get('/notifications/unread-count', protect, getUnreadNotificationCount);
router.patch('/notifications/read-all', protect, markAllNotificationsRead);
router.patch('/notifications/:id/read', protect, markNotificationRead);

// Cron / Expiration trigger
router.post(
  '/admin/expire-offers',
  protect,
  authorize('platform_admin'),
  triggerOfferExpiration
);

export default router;
