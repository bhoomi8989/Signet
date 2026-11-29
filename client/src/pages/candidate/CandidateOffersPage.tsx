import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  LayoutGrid,
  List,
  Search,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { Link } from 'react-router-dom';
import { ConfirmModal } from '../../components/ConfirmModal.tsx';
import { DashboardLayout } from '../../components/DashboardLayout.tsx';
import { EmptyState } from '../../components/EmptyState.tsx';
import { OfferCardSkeleton } from '../../components/Skeleton.tsx';
import { OfferLifecycleLabel, VerificationStamp } from '../../components/StatusStamp.tsx';
import { api } from '../../services/api.ts';
import { CandidateOfferStatus, OfferRecord, OfferStatus } from '../../types/index.ts';
import { formatCurrency, formatDate } from '../../utils/format.ts';

const PAGE_SIZE = 6;

export function CandidateOffersPage() {
  const [offers, setOffers] = useState<OfferRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [sourceTab, setSourceTab] = useState<'all' | 'hr_issued' | 'candidate_uploaded'>('all');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | OfferStatus>('all');
  const [lifecycleFilter, setLifecycleFilter] = useState<'all' | CandidateOfferStatus>('all');
  const [sortBy, setSortBy] = useState<'newest' | 'ctc_desc' | 'risk_asc'>('newest');
  const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards');
  const [page, setPage] = useState(1);

  const [pendingAction, setPendingAction] = useState<{
    offer: OfferRecord;
    nextStatus: CandidateOfferStatus;
  } | null>(null);
  const [actionLoading, setActionLoading] = useState(false);

  const loadOffers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getMyOffers();
      setOffers(res.offers || []);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load offers');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOffers();
  }, [loadOffers]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = offers.filter((o) => {
      if (sourceTab !== 'all' && o.source !== sourceTab) return false;
      if (statusFilter !== 'all' && o.status !== statusFilter) return false;
      if (lifecycleFilter !== 'all' && o.candidateStatus !== lifecycleFilter) return false;
      if (q) {
        const hay = `${o.offerId} ${o.companyName} ${o.role} ${o.location || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    list.sort((a, b) => {
      if (sortBy === 'ctc_desc') return (b.ctc || 0) - (a.ctc || 0);
      if (sortBy === 'risk_asc') return (a.fraudRiskScore || 0) - (b.fraudRiskScore || 0);
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
    return list;
  }, [offers, sourceTab, statusFilter, lifecycleFilter, search, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginated = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  useEffect(() => {
    setPage(1);
  }, [sourceTab, search, statusFilter, lifecycleFilter, sortBy]);

  const executeStatusUpdate = async (offer: OfferRecord, nextStatus: CandidateOfferStatus) => {
    setActionLoading(true);
    try {
      const res = await api.updateCandidateOfferStatus(offer.offerId, nextStatus);
      setOffers((prev) => prev.map((o) => (o._id === offer._id ? res.offer : o)));
      toast.success(`Offer ${offer.offerId} marked as ${nextStatus}`);
      setPendingAction(null);
    } catch (err: any) {
      toast.error(err?.message || 'Could not update offer status');
    } finally {
      setActionLoading(false);
    }
  };

  const handleLifecycleClick = (offer: OfferRecord, nextStatus: CandidateOfferStatus) => {
    if (nextStatus === 'Declined' || nextStatus === 'Withdrawn') {
      setPendingAction({ offer, nextStatus });
    } else {
      executeStatusUpdate(offer, nextStatus);
    }
  };

  return (
    <DashboardLayout
      pageTitle="My Offer Letters"
      pageSubtitle="Search, filter, accept or decline company-issued and uploaded offers"
    >
      <div className="space-y-5">
        {/* Source Tabs & View Toggle */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded border border-[#B8913F]/45 bg-[#FBF7EC] dark:bg-[#1E1712] p-1 gap-1">
            {[
              { id: 'all', label: `All (${offers.length})` },
              {
                id: 'hr_issued',
                label: `Issued to Me (${offers.filter((o) => o.source === 'hr_issued').length})`,
              },
              {
                id: 'candidate_uploaded',
                label: `Uploaded (${offers.filter((o) => o.source === 'candidate_uploaded').length})`,
              },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSourceTab(tab.id as any)}
                className={`px-3 py-1.5 rounded text-xs font-medium transition-colors cursor-pointer ${
                  sourceTab === tab.id
                    ? 'bg-[#7A1F2B] text-[#F5EFE0]'
                    : 'text-[#4B5568] dark:text-[#C7B99E] hover:text-[#1B2A41] dark:hover:text-[#F5EFE0]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setViewMode('cards')}
              aria-label="Card view"
              className={`p-2 rounded border cursor-pointer ${
                viewMode === 'cards'
                  ? 'border-[#7A1F2B] bg-[#7A1F2B]/10 text-[#7A1F2B] dark:text-[#D4AF63]'
                  : 'border-[#B8913F]/40 text-[#4B5568] dark:text-[#C7B99E]'
              }`}
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              aria-label="Table view"
              className={`p-2 rounded border cursor-pointer ${
                viewMode === 'table'
                  ? 'border-[#7A1F2B] bg-[#7A1F2B]/10 text-[#7A1F2B] dark:text-[#D4AF63]'
                  : 'border-[#B8913F]/40 text-[#4B5568] dark:text-[#C7B99E]'
              }`}
            >
              <List className="w-4 h-4" />
            </button>
            <Link
              to="/candidate/upload"
              className="px-4 py-2 rounded bg-[#7A1F2B] hover:bg-[#621822] text-[#F5EFE0] text-xs font-medium"
            >
              + Upload Offer
            </Link>
          </div>
        </div>

        {/* Search / Filter / Sort Bar */}
        <div className="notary-card p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-[#8E6C27] dark:text-[#D4AF63] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Offer ID, company, role..."
              aria-label="Search offers"
              className="w-full pl-9 pr-3 py-2 rounded border border-[#B8913F]/45 bg-[#F5EFE0] dark:bg-[#15100C] text-sm"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as any)}
            aria-label="Filter by verification status"
            className="px-3 py-2 rounded border border-[#B8913F]/45 bg-[#F5EFE0] dark:bg-[#15100C] text-sm"
          >
            <option value="all">All Verification Statuses</option>
            <option value="Verified">Verified</option>
            <option value="Pending Verification">Pending Verification</option>
            <option value="Rejected">Rejected</option>
            <option value="Expired">Expired</option>
          </select>

          <select
            value={lifecycleFilter}
            onChange={(e) => setLifecycleFilter(e.target.value as any)}
            aria-label="Filter by offer lifecycle status"
            className="px-3 py-2 rounded border border-[#B8913F]/45 bg-[#F5EFE0] dark:bg-[#15100C] text-sm"
          >
            <option value="all">All Offer Decisions</option>
            <option value="Offered">Offered</option>
            <option value="Accepted">Accepted</option>
            <option value="Joined">Joined</option>
            <option value="Declined">Declined</option>
            <option value="Withdrawn">Withdrawn</option>
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as any)}
            aria-label="Sort offers"
            className="px-3 py-2 rounded border border-[#B8913F]/45 bg-[#F5EFE0] dark:bg-[#15100C] text-sm"
          >
            <option value="newest">Sort: Newest First</option>
            <option value="ctc_desc">Sort: Highest CTC</option>
            <option value="risk_asc">Sort: Lowest Fraud Risk</option>
          </select>
        </div>

        {/* Results */}
        {loading ? (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <OfferCardSkeleton />
            <OfferCardSkeleton />
          </div>
        ) : paginated.length === 0 ? (
          <EmptyState
            title="No matching offers found"
            description="Adjust your search or status filters, or upload a new offer letter to verify."
            actionLabel="Clear Filters"
            onAction={() => {
              setSearch('');
              setStatusFilter('all');
              setLifecycleFilter('all');
              setSourceTab('all');
            }}
          />
        ) : viewMode === 'cards' ? (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {paginated.map((offer) => {
              const canDecide = offer.status !== 'Rejected' && offer.status !== 'Expired';
              return (
                <div key={offer._id} className="notary-card p-5 flex flex-col justify-between gap-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <p className="font-stamp text-xs text-[#8E6C27] dark:text-[#D4AF63]">
                        {offer.offerId} · {offer.source === 'hr_issued' ? 'Issued by Company' : 'Self-Uploaded'}
                      </p>
                      <h3 className="font-display text-lg font-bold truncate">
                        {offer.companyName}
                      </h3>
                      <p className="text-sm text-[#4B5568] dark:text-[#C7B99E]">
                        {offer.role} · {offer.location || offer.employmentType}
                      </p>
                    </div>
                    <VerificationStamp status={offer.status} />
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 py-3 border-y border-[#B8913F]/25 text-xs">
                    <div>
                      <span className="text-[#4B5568] dark:text-[#C7B99E] block">Total CTC</span>
                      <span className="font-semibold tabular-nums">
                        {formatCurrency(offer.ctc, offer.currency)}
                      </span>
                    </div>
                    <div>
                      <span className="text-[#4B5568] dark:text-[#C7B99E] block">Fixed</span>
                      <span className="font-semibold tabular-nums">
                        {formatCurrency(offer.fixedPay, offer.currency)}
                      </span>
                    </div>
                    <div>
                      <span className="text-[#4B5568] dark:text-[#C7B99E] block">Variable</span>
                      <span className="font-semibold tabular-nums">
                        {formatCurrency(offer.variablePay, offer.currency)}
                      </span>
                    </div>
                    <div>
                      <span className="text-[#4B5568] dark:text-[#C7B99E] block">Decision</span>
                      <OfferLifecycleLabel status={offer.candidateStatus} />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      {canDecide && offer.candidateStatus === 'Offered' && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleLifecycleClick(offer, 'Accepted')}
                            className="px-3 py-1.5 rounded bg-[#4F6F52] hover:bg-[#3F5A42] text-[#F5EFE0] text-xs font-medium cursor-pointer"
                          >
                            Accept
                          </button>
                          <button
                            type="button"
                            onClick={() => handleLifecycleClick(offer, 'Declined')}
                            className="px-3 py-1.5 rounded border border-[#7A1F2B]/50 text-[#7A1F2B] dark:text-[#E26D7B] hover:bg-[#7A1F2B]/10 text-xs font-medium cursor-pointer"
                          >
                            Decline
                          </button>
                        </>
                      )}
                      {canDecide && offer.candidateStatus === 'Accepted' && (
                        <button
                          type="button"
                          onClick={() => handleLifecycleClick(offer, 'Joined')}
                          className="px-3 py-1.5 rounded bg-[#1B2A41] dark:bg-[#D4AF63] dark:text-[#15100C] text-[#F5EFE0] text-xs font-medium cursor-pointer"
                        >
                          Mark Joined
                        </button>
                      )}
                    </div>

                    <Link
                      to={`/candidate/offers/${encodeURIComponent(offer.offerId)}`}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#7A1F2B] dark:text-[#D4AF63] hover:underline"
                    >
                      Inspect & Consent
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="notary-card overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#B8913F]/30 text-xs font-stamp uppercase tracking-wider text-[#8E6C27] dark:text-[#D4AF63]">
                <tr>
                  <th className="py-3 px-4">Offer ID</th>
                  <th className="py-3 px-4">Company & Role</th>
                  <th className="py-3 px-4">CTC</th>
                  <th className="py-3 px-4">Fixed / Var</th>
                  <th className="py-3 px-4">Verification</th>
                  <th className="py-3 px-4">Decision</th>
                  <th className="py-3 px-4 text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#B8913F]/20">
                {paginated.map((offer) => (
                  <tr key={offer._id} className="hover:bg-[#ECE3CE]/35 dark:hover:bg-[#292019]/40">
                    <td className="py-3 px-4 font-stamp text-xs whitespace-nowrap">
                      {offer.offerId}
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-semibold">{offer.companyName}</p>
                      <p className="text-xs text-[#4B5568] dark:text-[#C7B99E]">
                        {offer.role} · Join {formatDate(offer.joiningDate)}
                      </p>
                    </td>
                    <td className="py-3 px-4 font-semibold tabular-nums whitespace-nowrap">
                      {formatCurrency(offer.ctc, offer.currency)}
                    </td>
                    <td className="py-3 px-4 text-xs tabular-nums whitespace-nowrap text-[#4B5568] dark:text-[#C7B99E]">
                      {formatCurrency(offer.fixedPay, offer.currency)} /{' '}
                      {formatCurrency(offer.variablePay, offer.currency)}
                    </td>
                    <td className="py-3 px-4">
                      <VerificationStamp status={offer.status} />
                    </td>
                    <td className="py-3 px-4">
                      <OfferLifecycleLabel status={offer.candidateStatus} />
                    </td>
                    <td className="py-3 px-4 text-right">
                      <Link
                        to={`/candidate/offers/${encodeURIComponent(offer.offerId)}`}
                        className="text-xs font-semibold text-[#7A1F2B] dark:text-[#D4AF63] hover:underline"
                      >
                        Open
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between pt-2 text-xs text-[#4B5568] dark:text-[#C7B99E]">
            <span className="tabular-nums">
              Showing {(safePage - 1) * PAGE_SIZE + 1}–{Math.min(safePage * PAGE_SIZE, filtered.length)} of{' '}
              {filtered.length} offers
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-[#B8913F]/45 disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                Prev
              </button>
              <span className="font-stamp tabular-nums">
                {safePage} / {totalPages}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-[#B8913F]/45 disabled:opacity-40 cursor-pointer"
              >
                Next
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      <ConfirmModal
        open={Boolean(pendingAction)}
        title={
          pendingAction
            ? `Mark ${pendingAction.offer.offerId} as ${pendingAction.nextStatus}?`
            : ''
        }
        description={
          pendingAction
            ? `This updates your official offer decision for ${pendingAction.offer.companyName} (${pendingAction.offer.role}) and logs the status change on the audit trail.`
            : ''
        }
        confirmLabel={`Confirm ${pendingAction?.nextStatus || ''}`}
        destructive
        loading={actionLoading}
        onCancel={() => setPendingAction(null)}
        onConfirm={() => {
          if (pendingAction) {
            return executeStatusUpdate(pendingAction.offer, pendingAction.nextStatus);
          }
          return undefined;
        }}
      />
    </DashboardLayout>
  );
}
