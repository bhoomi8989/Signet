import { useCallback, useEffect, useState } from 'react';
import { ArrowRight, FilePlus2, Scale, ShieldCheck, UserCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import { Link } from 'react-router-dom';
import { DashboardLayout } from '../../components/DashboardLayout.tsx';
import { EmptyState } from '../../components/EmptyState.tsx';
import { CornerFlourishes } from '../../components/SignetLogo.tsx';
import { DashboardSkeleton } from '../../components/Skeleton.tsx';
import { OfferLifecycleLabel, VerificationStamp } from '../../components/StatusStamp.tsx';
import { useAuth } from '../../context/AuthContext.tsx';
import { api } from '../../services/api.ts';
import { ConsentGrantItem, ConsentRequestItem, OfferRecord } from '../../types/index.ts';
import { formatCurrency, formatDate, getErrorMessage } from '../../utils/format.ts';

export function CandidateDashboard() {
  const { user } = useAuth();
  const [offers, setOffers] = useState<OfferRecord[]>([]);
  const [grants, setGrants] = useState<ConsentGrantItem[]>([]);
  const [requests, setRequests] = useState<ConsentRequestItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [respondingId, setRespondingId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [offersRes, grantsRes, reqRes] = await Promise.all([
        api.getMyOffers(),
        api.listConsentGrants(),
        api.listConsentRequests(),
      ]);
      setOffers(offersRes.offers || []);
      setGrants((grantsRes.grants || []).filter((g: ConsentGrantItem) => g.status === 'active'));
      setRequests((reqRes.requests || []).filter((r: ConsentRequestItem) => r.status === 'pending'));
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Failed to load dashboard overview'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleConsentResponse = async (id: string, decision: 'approved' | 'rejected') => {
    setRespondingId(id);
    try {
      await api.respondConsentRequest(id, decision);
      toast.success(decision === 'approved' ? 'Consent granted' : 'Consent denied');
      await loadData();
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Could not update consent request'));
    } finally {
      setRespondingId(null);
    }
  };

  const verifiedCount = offers.filter((o) => o.status === 'Verified').length;
  const acceptedCount = offers.filter(
    (o) => o.candidateStatus === 'Accepted' || o.candidateStatus === 'Joined'
  ).length;
  const pendingCount = offers.filter((o) => o.status === 'Pending Verification').length;

  return (
    <DashboardLayout
      pageTitle={`Welcome back, ${user?.name || 'Candidate'}`}
      pageSubtitle="Your cryptographically verified recruitment offer vault"
    >
      {loading ? (
        <DashboardSkeleton />
      ) : (
        <div className="space-y-6">
          {/* Summary KPI Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="notary-card p-5 space-y-1.5">
              <p className="font-stamp text-[11px] uppercase tracking-wider text-[#8E6C27] dark:text-[#D4AF63]">
                Total Offers
              </p>
              <p className="font-display text-3xl font-bold tabular-nums">{offers.length}</p>
              <p className="text-xs text-[#4B5568] dark:text-[#C7B99E]">
                {pendingCount} awaiting verification
              </p>
            </div>

            <div className="notary-card p-5 space-y-1.5">
              <p className="font-stamp text-[11px] uppercase tracking-wider text-[#4F6F52] dark:text-[#8DC092]">
                Verified Seals
              </p>
              <p className="font-display text-3xl font-bold tabular-nums">{verifiedCount}</p>
              <p className="text-xs text-[#4B5568] dark:text-[#C7B99E]">
                Anchored & RSA signed
              </p>
            </div>

            <div className="notary-card p-5 space-y-1.5">
              <p className="font-stamp text-[11px] uppercase tracking-wider text-[#7A1F2B] dark:text-[#E26D7B]">
                Accepted / Joined
              </p>
              <p className="font-display text-3xl font-bold tabular-nums">{acceptedCount}</p>
              <p className="text-xs text-[#4B5568] dark:text-[#C7B99E]">
                Active commitment count
              </p>
            </div>

            <div className="notary-card p-5 space-y-1.5">
              <p className="font-stamp text-[11px] uppercase tracking-wider text-[#8E6C27] dark:text-[#D4AF63]">
                Active Consent Grants
              </p>
              <p className="font-display text-3xl font-bold tabular-nums">{grants.length}</p>
              <p className="text-xs text-[#4B5568] dark:text-[#C7B99E]">
                {requests.length} pending HR request{requests.length === 1 ? '' : 's'}
              </p>
            </div>
          </div>

          {/* Pending HR Consent Requests Banner */}
          {requests.length > 0 && (
            <div className="notary-card p-5 space-y-3 border-[#7A1F2B]/45">
              <div className="flex items-center gap-2 text-[#7A1F2B] dark:text-[#D4AF63]">
                <ShieldCheck className="w-4 h-4" />
                <h2 className="font-display text-base font-bold">
                  Pending Consent Requests from Verified HR ({requests.length})
                </h2>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {requests.map((req) => (
                  <div
                    key={req._id}
                    className="p-4 rounded border border-[#B8913F]/40 bg-[#F5EFE0] dark:bg-[#15100C] flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-1 text-xs">
                      <p className="font-semibold text-sm text-[#1B2A41] dark:text-[#F5EFE0]">
                        {req.requesterId?.name} · {req.requesterCompanyId?.name || 'HR'}
                      </p>
                      <p className="text-[#4B5568] dark:text-[#C7B99E]">
                        Requests [{req.requestedScope.join(', ')}] on{' '}
                        <span className="font-stamp">{req.offerId?.offerId}</span> (
                        {req.offerId?.companyName})
                      </p>
                      <p className="italic text-[#4B5568] dark:text-[#C7B99E]">“{req.reason}”</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={respondingId === req._id}
                        onClick={() => handleConsentResponse(req._id, 'approved')}
                        className="px-3.5 py-1.5 rounded bg-[#4F6F52] hover:bg-[#3F5A42] text-[#F5EFE0] text-xs font-medium cursor-pointer disabled:opacity-50"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        disabled={respondingId === req._id}
                        onClick={() => handleConsentResponse(req._id, 'rejected')}
                        className="px-3.5 py-1.5 rounded border border-[#7A1F2B]/50 text-[#7A1F2B] dark:text-[#E26D7B] hover:bg-[#7A1F2B]/10 text-xs font-medium cursor-pointer disabled:opacity-50"
                      >
                        Deny
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Quick Actions */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Link
              to="/candidate/upload"
              className="notary-card p-5 flex items-center justify-between hover:border-[#7A1F2B] dark:hover:border-[#D4AF63] transition-colors group"
            >
              <div className="space-y-1">
                <span className="inline-flex items-center gap-1.5 text-xs font-stamp uppercase text-[#7A1F2B] dark:text-[#D4AF63]">
                  <FilePlus2 className="w-4 h-4" />
                  OCR Auto-Fill
                </span>
                <p className="font-display text-lg font-bold">Upload an Offer Letter</p>
                <p className="text-xs text-[#4B5568] dark:text-[#C7B99E]">
                  Scan PDF/image & check authenticity
                </p>
              </div>
              <ArrowRight className="w-5 h-5 text-[#8E6C27] group-hover:translate-x-1 transition-transform" />
            </Link>

            <Link
              to="/candidate/compare"
              className="notary-card p-5 flex items-center justify-between hover:border-[#7A1F2B] dark:hover:border-[#D4AF63] transition-colors group"
            >
              <div className="space-y-1">
                <span className="inline-flex items-center gap-1.5 text-xs font-stamp uppercase text-[#4F6F52] dark:text-[#8DC092]">
                  <Scale className="w-4 h-4" />
                  Take-Home Engine
                </span>
                <p className="font-display text-lg font-bold">Compare Verified Offers</p>
                <p className="text-xs text-[#4B5568] dark:text-[#C7B99E]">
                  Side-by-side in-hand & fixed pay
                </p>
              </div>
              <ArrowRight className="w-5 h-5 text-[#8E6C27] group-hover:translate-x-1 transition-transform" />
            </Link>

            <Link
              to="/candidate/profile"
              className="notary-card p-5 flex items-center justify-between hover:border-[#7A1F2B] dark:hover:border-[#D4AF63] transition-colors group"
            >
              <div className="space-y-1">
                <span className="inline-flex items-center gap-1.5 text-xs font-stamp uppercase text-[#8E6C27] dark:text-[#D4AF63]">
                  <UserCircle className="w-4 h-4" />
                  Academic Dossier
                </span>
                <p className="font-display text-lg font-bold">Profile & Resume Vault</p>
                <p className="text-xs text-[#4B5568] dark:text-[#C7B99E]">
                  Manage skills & encrypted resume
                </p>
              </div>
              <ArrowRight className="w-5 h-5 text-[#8E6C27] group-hover:translate-x-1 transition-transform" />
            </Link>
          </div>

          {/* Recent Offers */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-bold">Recent Offer Letters</h2>
              <Link
                to="/candidate/offers"
                className="inline-flex items-center gap-1 text-sm font-medium text-[#7A1F2B] dark:text-[#D4AF63] hover:underline"
              >
                View all offers
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>

            {offers.length === 0 ? (
              <EmptyState
                title="No offers in your vault yet"
                description="Upload an offer letter PDF or scan to extract compensation via OCR, or wait for a verified employer to issue one directly to your email."
                actionLabel="Upload Offer Letter"
                actionTo="/candidate/upload"
              />
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                {offers.slice(0, 4).map((offer) => (
                  <Link
                    key={offer._id}
                    to={`/candidate/offers/${encodeURIComponent(offer.offerId)}`}
                    className="relative notary-card p-5 hover:border-[#7A1F2B] dark:hover:border-[#D4AF63] transition-colors block space-y-4"
                  >
                    <CornerFlourishes />
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <p className="font-stamp text-xs text-[#8E6C27] dark:text-[#D4AF63]">
                          {offer.offerId} · {offer.source === 'hr_issued' ? 'Official Issue' : 'Uploaded'}
                        </p>
                        <h3 className="font-display text-lg font-bold truncate">
                          {offer.companyName}
                        </h3>
                        <p className="text-sm text-[#4B5568] dark:text-[#C7B99E] truncate">
                          {offer.role} · {offer.location || offer.employmentType}
                        </p>
                      </div>
                      <VerificationStamp status={offer.status} />
                    </div>

                    <div className="grid grid-cols-3 gap-3 pt-3 border-t border-[#B8913F]/25 text-xs">
                      <div>
                        <span className="text-[#4B5568] dark:text-[#C7B99E] block">Total CTC</span>
                        <span className="font-semibold text-sm tabular-nums">
                          {formatCurrency(offer.ctc, offer.currency)}
                        </span>
                      </div>
                      <div>
                        <span className="text-[#4B5568] dark:text-[#C7B99E] block">Joining</span>
                        <span className="font-semibold">{formatDate(offer.joiningDate)}</span>
                      </div>
                      <div>
                        <span className="text-[#4B5568] dark:text-[#C7B99E] block">Decision</span>
                        <OfferLifecycleLabel status={offer.candidateStatus} />
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
