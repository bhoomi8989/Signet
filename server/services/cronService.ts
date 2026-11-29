import cron from 'node-cron';
import { Notification } from '../models/Notification.ts';
import { Offer } from '../models/Offer.ts';
import { logger } from '../utils/logger.ts';
import { clearAnalyticsCache } from './analyticsCache.ts';
import { logAudit } from './auditService.ts';

let scheduledTask: ReturnType<typeof cron.schedule> | null = null;

export async function expireOutdatedOffers(): Promise<number> {
  const now = new Date();
  const expiredOffers = await Offer.find({
    status: { $in: ['Verified', 'Pending Verification'] },
    validUntil: { $lt: now },
  });

  if (expiredOffers.length === 0) return 0;

  for (const offer of expiredOffers) {
    const prevStatus = offer.status;
    offer.status = 'Expired';
    offer.expiredAt = now;
    await offer.save();

    await logAudit({
      action: 'OFFER_AUTO_EXPIRED',
      actorRole: 'system',
      ipAddress: '127.0.0.1',
      targetType: 'Offer',
      targetId: offer.offerId,
      previousValue: { status: prevStatus },
      newValue: { status: 'Expired', expiredAt: now.toISOString() },
      details: `Offer ${offer.offerId} passed validUntil (${offer.validUntil.toISOString()})`,
    });

    if (offer.candidateId) {
      await Notification.create({
        userId: offer.candidateId,
        type: 'OFFER_EXPIRED',
        title: `Offer ${offer.offerId} Expired`,
        message: `Your ${offer.role} offer from ${offer.companyName} has passed its validity date.`,
        relatedOfferId: offer._id,
      });
    }
  }

  clearAnalyticsCache();
  logger.info(`Auto-expired ${expiredOffers.length} outdated offer(s)`);
  return expiredOffers.length;
}

export function startOfferExpirationCron(): void {
  if (scheduledTask) return;
  // Runs every 15 minutes
  scheduledTask = cron.schedule('*/15 * * * *', () => {
    expireOutdatedOffers().catch((err) => {
      logger.error('Offer expiration cron job error', {
        error: err instanceof Error ? err.message : String(err),
      });
    });
  });
  logger.info('Offer auto-expiration cron scheduled (*/15 * * * *)');
}

export function stopOfferExpirationCron(): void {
  if (scheduledTask) {
    scheduledTask.stop();
    scheduledTask = null;
  }
}
