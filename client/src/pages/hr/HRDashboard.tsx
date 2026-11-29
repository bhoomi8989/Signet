import { useCallback, useEffect, useState } from 'react';
import {
  ArrowRight,
  ClipboardCheck,
  Clock,
  FilePlus2,
  ScrollText,
  SearchCheck,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { Link } from 'react-router-dom';
import { DashboardLayout } from '../../components/DashboardLayout.tsx';
import { CornerFlourishes } from '../../components/SignetLogo.tsx';
import { DashboardSkeleton } from '../../components/Skeleton.tsx';
import { OfferLifecycleLabel, VerificationStamp } from '../../components/StatusStamp.tsx';
import { useAuth } from '../../context/AuthContext.tsx';
import { api } from '../../services/api.ts';
import { OfferRecord } from '../../types/index.ts';
import { formatCurrency, getErrorMessage } from '../../utils/format.ts';

export function HRDashboard() {
  const { user } = useAuth();
  const isPendingHr = user?.role === 'hr' && user.hrVerificationStatus !== 'approved';

  const [loading, setLoading] = useState(!isPendingHr);
  const [overview, setOverview] = useState<{
    totalOffers: number;
    verifiedCount: number;
    acceptanceRate: number;
  } | null>(null);
  const [queueCount, setQueueCount] = useState(0);
  const [recentRecords, setRecentRecords] = useState<OfferRecord[]>([]);

  const loadData = useCallback(async () => {
    if (isPendingHr) return;
    setLoading(true);
    try {
      const [ovRes, qRes, recRes] = await Promise.all([
        api.getAnalyticsOverview(),
        api.getVerificationQueue('Pending Verification'),
        api.listCompanyRecords({ page: 1, limit: 4 }),
      ]);
      setOverview(ovRes.overview || null);
      setQueueCount(qRes.count || 0);
      setRecentRecords(recRes.records || []);
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Could not load HR overview'));
    } finally {
      setLoading(false);
    }
  }, [isPendingHr]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  return (
    <DashboardLayout
      pageTitle="HR Recruiter Workspace"
      pageSubtitle={`Signed in as ${user?.name || 'HR'} · Issue, verify, and track company offers`}
    >
      {isPendingHr ? (
        <div className="relative notary-card p-8 max-w-2xl space-y-4">
          <CornerFlourishes />
          <div className="inline-flex items-center gap-2 px-3 py-1 border border-dashed border-[#B8913F] font-stamp text-xs uppercase tracking-wider text-[#8E6C27] dark:text-[#D4AF63]">
            <Clock className="w-4 h-4" />
            Status: {user?.hrVerificationStatus || 'pending'} HR Verification
          </div>
          <h2 className="font-display text-2xl font-bold">
            Awaiting Company Admin Approval
          </h2>
          <p className="text-sm text-[#4B5568] dark:text-[#C7B99E] leading-relaxed">
            Your HR account is currently in <span className="font-stamp">Pending HR Verification</span>. Once approved by a Company Admin or Platform Admin, you can issue RSA-signed offers, verify candidate submissions, and check consented offers.
          </p>
          <div className="pt-2">
            <Link
              to="/verify"
              className="inline-flex items-center gap-2 px-4 py-2 rounded bg-[#7A1F2B] text-[#F5EFE0] text-xs font-medium"
            >
              Open Public Verifier
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      ) : loading ? (
        <DashboardSkeleton />
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="notary-card p-5 space-y-1.5">
              <p className="font-stamp text-[11px] uppercase tracking-wider text-[#8E6C27] dark:text-[#D4AF63]">
                Company Offers
              </p>
              <p className="font-display text-3xl font-bold tabular-nums">
                {overview?.totalOffers ?? 0}
              </p>
              <p className="text-xs text-[#4B5568] dark:text-[#C7B99E]">Total company records</p>
            </div>

            <div className="notary-card p-5 space-y-1.5">
              <p className="font-stamp text-[11px] uppercase tracking-wider text-[#4F6F52] dark:text-[#8DC092]">
                Verified & Sealed
              </p>
              <p className="font-display text-3xl font-bold tabular-nums">
                {overview?.verifiedCount ?? 0}
              </p>
              <p className="text-xs text-[#4B5568] dark:text-[#C7B99E]">Anchored on ledger</p>
            </div>

            <div className="notary-card p-5 space-y-1.5">
              <p className="font-stamp text-[11px] uppercase tracking-wider text-[#7A1F2B] dark:text-[#E26D7B]">
                Pending Queue
              </p>
              <p className="font-display text-3xl font-bold tabular-nums">{queueCount}</p>
              <p className="text-xs text-[#4B5568] dark:text-[#C7B99E]">
                Candidate submissions awaiting review
              </p>
            </div>

            <div className="notary-card p-5 space-y-1.5">
              <p className="font-stamp text-[11px] uppercase tracking-wider text-[#8E6C27] dark:text-[#D4AF63]">
                Acceptance Rate
              </p>
              <p className="font-display text-3xl font-bold tabular-nums">
                {overview?.acceptanceRate ?? 0}%
              </p>
              <p className="text-xs text-[#4B5568] dark:text-[#C7B99E]">Accepted / Joined ratio</p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              {
                to: '/hr/queue',
                icon: ClipboardCheck,
                tag: `${queueCount} Pending`,
                title: 'Verification Queue',
                desc: 'Side-by-side document & fraud review',
              },
              {
                to: '/hr/issue',
                icon: FilePlus2,
                tag: 'QR + RSA-2048',
                title: 'Issue Official Offer',
                desc: 'Live certificate preview & PDF seal',
              },
              {
                to: '/hr/check-candidate',
                icon: SearchCheck,
                tag: 'Consent-Gated',
                title: 'Check Other Offers',
                desc: 'Inspect or request candidate consent',
              },
              {
                to: '/hr/records',
                icon: ScrollText,
                tag: 'CSV Export',
                title: 'Company Records',
                desc: 'Track status updates & export',
              },
            ].map((card) => {
              const Icon = card.icon;
              return (
                <Link
                  key={card.to}
                  to={card.to}
                  className="notary-card p-5 hover:border-[#7A1F2B] dark:hover:border-[#D4AF63] transition-colors flex flex-col justify-between gap-3 group"
                >
                  <div className="space-y-1">
                    <span className="inline-flex items-center gap-1.5 font-stamp text-[11px] uppercase text-[#7A1F2B] dark:text-[#D4AF63]">
                      <Icon className="w-4 h-4" />
                      {card.tag}
                    </span>
                    <h2 className="font-display text-lg font-bold">{card.title}</h2>
                    <p className="text-xs text-[#4B5568] dark:text-[#C7B99E]">{card.desc}</p>
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#8E6C27] dark:text-[#D4AF63]">
                    Open
                    <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
                  </span>
                </Link>
              );
            })}
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-bold">Recent Company Offer Records</h2>
              <Link
                to="/hr/records"
                className="text-sm font-medium text-[#7A1F2B] dark:text-[#D4AF63] hover:underline inline-flex items-center gap-1"
              >
                View all records
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {recentRecords.map((rec) => (
                <div key={rec._id} className="notary-card p-5 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-stamp text-xs text-[#8E6C27] dark:text-[#D4AF63]">
                        {rec.offerId}
                      </p>
                      <h3 className="font-display text-lg font-bold">{rec.candidateName}</h3>
                      <p className="text-xs text-[#4B5568] dark:text-[#C7B99E]">
                        {rec.role} · {rec.candidateEmail}
                      </p>
                    </div>
                    <VerificationStamp status={rec.status} />
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-[#B8913F]/25 text-xs">
                    <span className="font-semibold tabular-nums">
                      {formatCurrency(rec.ctc, rec.currency)}
                    </span>
                    <OfferLifecycleLabel status={rec.candidateStatus} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
