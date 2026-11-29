import { Request, Response } from 'express';
import { BlacklistEntry } from '../models/BlacklistEntry.ts';
import { FraudReport } from '../models/FraudReport.ts';
import { IOffer, Offer } from '../models/Offer.ts';
import {
  clearAnalyticsCache,
  getCachedAnalytics,
  setCachedAnalytics,
} from '../services/analyticsCache.ts';
import { generateAnalyticsSummaryPdf } from '../services/pdfGeneratorService.ts';
import { AppError } from '../utils/AppError.ts';
import { asyncHandler } from '../utils/asyncHandler.ts';
import { toCsv } from '../utils/csvSafe.ts';

export { clearAnalyticsCache };

function buildAnalyticsCacheKey(prefix: string, req: Request): string {
  const scope =
    req.user && (req.user.role === 'hr' || req.user.role === 'company_admin')
      ? String(req.user.companyId || '')
      : 'all';
  return JSON.stringify([
    prefix,
    scope,
    req.query.companyId ? String(req.query.companyId) : '',
    req.query.role ? String(req.query.role).trim().toLowerCase() : '',
    req.query.startDate ? String(req.query.startDate) : '',
    req.query.endDate ? String(req.query.endDate) : '',
  ]);
}

function buildOfferFilter(req: Request): Record<string, unknown> {
  const filter: Record<string, unknown> = {};
  if (req.query.companyId) filter.companyId = String(req.query.companyId);
  if (req.query.role) {
    const escaped = String(req.query.role).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    filter.role = new RegExp(escaped, 'i');
  }
  if (req.query.startDate || req.query.endDate) {
    const createdAt: Record<string, Date> = {};
    if (req.query.startDate) createdAt.$gte = new Date(String(req.query.startDate));
    if (req.query.endDate) createdAt.$lte = new Date(String(req.query.endDate));
    filter.createdAt = createdAt;
  }

  // Scope HR / Company Admin to their own company
  if (req.user!.role === 'hr' || req.user!.role === 'company_admin') {
    if (req.user!.companyId) filter.companyId = req.user!.companyId;
  }
  return filter;
}

function estimateAnnualInHand(ctc: number, fixedPay: number): number {
  const base = fixedPay || ctc * 0.8;
  // Standard simplified PF + income tax deduction estimate
  const pf = Math.min(base * 0.12, 21600 * 12);
  let tax = 0;
  if (base > 1500000) tax = (base - 1500000) * 0.3 + 150000;
  else if (base > 1000000) tax = (base - 1000000) * 0.2 + 50000;
  else if (base > 700000) tax = (base - 700000) * 0.1;
  return Math.max(0, Math.round(base - pf - tax));
}

export const getAnalyticsOverview = asyncHandler(async (req: Request, res: Response) => {
  const cacheKey = buildAnalyticsCacheKey('overview', req);
  const cached = getCachedAnalytics<Record<string, unknown>>(cacheKey);
  if (cached) {
    return res.json(cached);
  }

  const filter = buildOfferFilter(req);
  const allOffers = await Offer.find(filter).lean();
  const verifiedOffers = allOffers.filter((o) => o.status === 'Verified');

  const byCompanyMap = new Map<string, { companyName: string; count: number; totalCtc: number }>();
  const byRoleMap = new Map<string, { role: string; count: number; totalCtc: number }>();
  const byStatusMap = new Map<string, number>();
  const monthlyMap = new Map<string, { month: string; total: number; verified: number }>();

  const buckets = [
    { label: '<10L', min: 0, max: 1000000, count: 0 },
    { label: '10L-20L', min: 1000000, max: 2000000, count: 0 },
    { label: '20L-35L', min: 2000000, max: 3500000, count: 0 },
    { label: '35L+', min: 3500000, max: Infinity, count: 0 },
  ];

  let totalFixed = 0;
  let totalVariable = 0;

  for (const off of allOffers) {
    byStatusMap.set(off.status, (byStatusMap.get(off.status) || 0) + 1);
    const monthKey = new Date(off.createdAt).toISOString().slice(0, 7);
    const mEntry = monthlyMap.get(monthKey) || { month: monthKey, total: 0, verified: 0 };
    mEntry.total++;
    if (off.status === 'Verified') mEntry.verified++;
    monthlyMap.set(monthKey, mEntry);
  }

  for (const off of verifiedOffers) {
    const cEntry = byCompanyMap.get(off.companyName) || {
      companyName: off.companyName,
      count: 0,
      totalCtc: 0,
    };
    cEntry.count++;
    cEntry.totalCtc += off.ctc;
    byCompanyMap.set(off.companyName, cEntry);

    const rEntry = byRoleMap.get(off.role) || { role: off.role, count: 0, totalCtc: 0 };
    rEntry.count++;
    rEntry.totalCtc += off.ctc;
    byRoleMap.set(off.role, rEntry);

    totalFixed += off.fixedPay || 0;
    totalVariable += off.variablePay || 0;

    for (const b of buckets) {
      if (off.ctc >= b.min && off.ctc < b.max) {
        b.count++;
        break;
      }
    }
  }

  const acceptedCount = allOffers.filter(
    (o) => o.candidateStatus === 'Accepted' || o.candidateStatus === 'Joined'
  ).length;
  const decidedCount = allOffers.filter((o) =>
    ['Accepted', 'Joined', 'Declined'].includes(o.candidateStatus || 'Offered')
  ).length;
  const acceptanceRate = decidedCount > 0 ? Math.round((acceptedCount / decidedCount) * 100) : 0;

  const responsePayload = {
    success: true,
    overview: {
      totalOffers: allOffers.length,
      verifiedCount: verifiedOffers.length,
      acceptanceRate,
      verifiedByCompany: Array.from(byCompanyMap.values()).map((c) => ({
        companyName: c.companyName,
        count: c.count,
        avgCtc: Math.round(c.totalCtc / c.count),
      })),
      verifiedByRole: Array.from(byRoleMap.values()).map((r) => ({
        role: r.role,
        count: r.count,
        avgCtc: Math.round(r.totalCtc / r.count),
      })),
      ctcDistribution: buckets.map(({ label, count }) => ({ label, count })),
      fixedVsVariableSplit: {
        totalFixed,
        totalVariable,
        fixedPercent:
          totalFixed + totalVariable > 0
            ? Math.round((totalFixed / (totalFixed + totalVariable)) * 100)
            : 0,
        variablePercent:
          totalFixed + totalVariable > 0
            ? Math.round((totalVariable / (totalFixed + totalVariable)) * 100)
            : 0,
      },
      offersByStatus: Array.from(byStatusMap.entries()).map(([status, count]) => ({
        status,
        count,
      })),
      monthlyTrend: Array.from(monthlyMap.values()).sort((a, b) =>
        a.month.localeCompare(b.month)
      ),
    },
  };
  setCachedAnalytics(cacheKey, responsePayload);
  res.json(responsePayload);
});

export const compareCandidateOffers = asyncHandler(async (req: Request, res: Response) => {
  const actor = req.user!;
  const rawIds = String(req.query.offerIds || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  if (rawIds.length < 2 || rawIds.length > 4) {
    throw new AppError(
      'Provide between 2 and 4 offer IDs in offerIds query parameter',
      400,
      'INVALID_COMPARE_COUNT'
    );
  }

  const offers: Array<Pick<
    IOffer,
    | 'offerId'
    | 'candidateId'
    | 'candidateEmail'
    | 'status'
    | 'companyName'
    | 'role'
    | 'location'
    | 'ctc'
    | 'fixedPay'
    | 'variablePay'
    | 'joiningBonus'
    | 'currency'
    | 'joiningDate'
  >> = [];
  for (const id of rawIds) {
    const isObjectId = /^[0-9a-fA-F]{24}$/.test(id);
    const offer = isObjectId
      ? await Offer.findById(id).lean()
      : await Offer.findOne({ offerId: id.toUpperCase() }).lean();
    if (!offer) throw new AppError(`Offer ${id} not found`, 404, 'OFFER_NOT_FOUND');

    const isOwner =
      (offer.candidateId && String(offer.candidateId) === String(actor._id)) ||
      offer.candidateEmail === actor.email;
    if (!isOwner && actor.role !== 'platform_admin') {
      throw new AppError(`Access denied for offer ${offer.offerId}`, 403, 'FORBIDDEN');
    }
    if (offer.status !== 'Verified') {
      throw new AppError(
        `Offer ${offer.offerId} must be Verified to include in comparison`,
        400,
        'OFFER_NOT_VERIFIED'
      );
    }
    offers.push(offer);
  }

  const compared = offers.map((off) => {
    const estAnnualInHand = estimateAnnualInHand(off.ctc, off.fixedPay);
    const estMonthlyInHand = Math.round(estAnnualInHand / 12);
    // Weighted score valuing fixed base + in-hand stability + joining bonus
    const valueScore = Math.round(off.fixedPay * 0.65 + off.ctc * 0.25 + off.joiningBonus * 0.1);
    return {
      offerId: off.offerId,
      companyName: off.companyName,
      role: off.role,
      location: off.location || 'Unspecified',
      ctc: off.ctc,
      fixedPay: off.fixedPay,
      variablePay: off.variablePay,
      joiningBonus: off.joiningBonus,
      currency: off.currency,
      estimatedAnnualInHand: estAnnualInHand,
      estimatedMonthlyInHand: estMonthlyInHand,
      valueScore,
      joiningDate: off.joiningDate,
    };
  });

  const best = [...compared].sort((a, b) => b.valueScore - a.valueScore)[0];

  res.json({
    success: true,
    bestValueOfferId: best.offerId,
    offers: compared,
  });
});

export const getMarketBenchmarks = asyncHandler(async (_req: Request, res: Response) => {
  const cached = getCachedAnalytics<Record<string, unknown>>('benchmarks');
  if (cached) {
    return res.json(cached);
  }

  const verified = await Offer.find({ status: 'Verified' })
    .select('role ctc fixedPay variablePay')
    .lean();

  const grouped = new Map<string, Array<{ ctc: number; fixed: number }>>();
  for (const off of verified) {
    const key = off.role.trim();
    const list = grouped.get(key) || [];
    list.push({ ctc: off.ctc, fixed: off.fixedPay });
    grouped.set(key, list);
  }

  const benchmarks = [];
  const suppressedRoles = [];
  for (const [role, list] of grouped.entries()) {
    // K-anonymity threshold: at least 3 verified offers required
    if (list.length < 3) {
      suppressedRoles.push({
        role,
        sampleSize: list.length,
        message: 'Not enough data to protect privacy',
      });
      continue;
    }
    const sorted = list.map((x) => x.ctc).sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    const medianCtc =
      sorted.length % 2 === 0
        ? Math.round((sorted[mid - 1] + sorted[mid]) / 2)
        : sorted[mid];
    const avgFixedRatio = Math.round(
      (list.reduce((s, x) => s + (x.ctc > 0 ? x.fixed / x.ctc : 0), 0) / list.length) * 100
    );

    benchmarks.push({
      role,
      sampleSize: list.length,
      minCtc: sorted[0],
      medianCtc,
      maxCtc: sorted[sorted.length - 1],
      avgFixedRatioPercent: avgFixedRatio,
    });
  }

  const payload = {
    success: true,
    kAnonymityMinimum: 3,
    benchmarks,
    suppressedRoles,
  };
  setCachedAnalytics('benchmarks', payload);
  res.json(payload);
});

async function computeAdminSummaryData(filter: Record<string, unknown>) {
  const offers = await Offer.find(filter).lean();
  const totalOffers = offers.length;
  const verifiedOffers = offers.filter((o) => o.status === 'Verified');
  const pendingReviews = offers.filter((o) => o.status === 'Pending Verification').length;
  const verifiedRate =
    totalOffers > 0 ? Math.round((verifiedOffers.length / totalOffers) * 100) : 0;

  const [fraudReportsCount, blacklistedCount] = await Promise.all([
    FraudReport.countDocuments(),
    BlacklistEntry.countDocuments({ status: 'active' }),
  ]);

  const acceptedCount = offers.filter(
    (o) => o.candidateStatus === 'Accepted' || o.candidateStatus === 'Joined'
  ).length;
  const decidedCount = offers.filter((o) =>
    ['Accepted', 'Joined', 'Declined'].includes(o.candidateStatus || 'Offered')
  ).length;
  const acceptanceRate = decidedCount > 0 ? Math.round((acceptedCount / decidedCount) * 100) : 0;

  const recMap = new Map<string, { companyName: string; verifiedCount: number; totalCtc: number }>();
  for (const off of verifiedOffers) {
    const entry = recMap.get(off.companyName) || {
      companyName: off.companyName,
      verifiedCount: 0,
      totalCtc: 0,
    };
    entry.verifiedCount++;
    entry.totalCtc += off.ctc;
    recMap.set(off.companyName, entry);
  }

  const topRecruiters = Array.from(recMap.values())
    .map((r) => ({
      companyName: r.companyName,
      verifiedCount: r.verifiedCount,
      avgCtc: Math.round(r.totalCtc / r.verifiedCount),
    }))
    .sort((a, b) => b.verifiedCount - a.verifiedCount)
    .slice(0, 10);

  return {
    totalOffers,
    verifiedOffers: verifiedOffers.length,
    verifiedRate,
    fraudReportsCount,
    blacklistedCount,
    pendingReviews,
    acceptanceRate,
    topRecruiters,
  };
}

export const getAdminSummary = asyncHandler(async (req: Request, res: Response) => {
  const cacheKey = buildAnalyticsCacheKey('admin_summary', req);
  const cached = getCachedAnalytics<Record<string, unknown>>(cacheKey);
  if (cached) {
    return res.json(cached);
  }

  const filter = buildOfferFilter(req);
  const summary = await computeAdminSummaryData(filter);
  const payload = { success: true, summary };
  setCachedAnalytics(cacheKey, payload);
  res.json(payload);
});

export const exportAdminAnalytics = asyncHandler(async (req: Request, res: Response) => {
  const format = String(req.query.format || 'csv').toLowerCase();
  const filter = buildOfferFilter(req);
  const summary = await computeAdminSummaryData(filter);

  if (format === 'pdf') {
    const pdfBuf = await generateAnalyticsSummaryPdf({
      generatedAt: new Date().toISOString(),
      ...summary,
    });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="signet-analytics-summary.pdf"');
    return res.send(pdfBuf);
  }

  const headers = ['Company Name', 'Verified Offers', 'Average CTC'];
  const rows = summary.topRecruiters.map((r) => [r.companyName, r.verifiedCount, r.avgCtc]);
  const csv = toCsv(headers, rows);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="signet-analytics-summary.csv"');
  return res.send(csv);
});
