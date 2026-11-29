import React, { useCallback, useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  History,
  Search,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { DashboardLayout } from '../../components/DashboardLayout.tsx';
import { EmptyState } from '../../components/EmptyState.tsx';
import { DashboardSkeleton } from '../../components/Skeleton.tsx';
import { OfferLifecycleLabel, VerificationStamp } from '../../components/StatusStamp.tsx';
import { api } from '../../services/api.ts';
import { CandidateOfferStatus, OfferRecord } from '../../types/index.ts';
import { formatDate, formatDateTime, formatExactCurrency } from '../../utils/format.ts';

export function HRCompanyRecordsPage() {
  const [records, setRecords] = useState<OfferRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [lifecycleFilter, setLifecycleFilter] = useState('');
  const [sortBy, setSortBy] = useState<'newest' | 'ctc_desc' | 'name_asc'>('newest');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const [updatingOfferId, setUpdatingOfferId] = useState<string | null>(null);
  const [historyOffer, setHistoryOffer] = useState<OfferRecord | null>(null);

  const loadRecords = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.listCompanyRecords({
        page,
        limit: 10,
        search: search.trim() || undefined,
        status: statusFilter || undefined,
        candidateStatus: lifecycleFilter || undefined,
      });
      const list: OfferRecord[] = res.records || [];
      if (sortBy === 'ctc_desc') list.sort((a, b) => (b.ctc || 0) - (a.ctc || 0));
      else if (sortBy === 'name_asc') list.sort((a, b) => a.candidateName.localeCompare(b.candidateName));
      setRecords(list);
      setTotal(res.total || 0);
      setTotalPages(Math.max(1, res.totalPages || 1));
    } catch (err: any) {
      toast.error(err?.message || 'Could not load company records');
    } finally {
      setLoading(false);
    }
  }, [page, search, statusFilter, lifecycleFilter, sortBy]);

  useEffect(() => {
    loadRecords();
  }, [loadRecords]);

  useEffect(() => {
    setPage(1);
  }, [search, statusFilter, lifecycleFilter]);

  const handleLifecycleChange = async (offer: OfferRecord, nextStatus: CandidateOfferStatus) => {
    setUpdatingOfferId(offer.offerId);
    try {
      const res = await api.updateCandidateOfferStatus(
        offer.offerId,
        nextStatus,
        `Updated by HR to ${nextStatus}`
      );
      setRecords((prev) => prev.map((r) => (r.offerId === offer.offerId ? res.offer : r)));
      toast.success(`${offer.offerId} status updated to ${nextStatus}`);
    } catch (err: any) {
      toast.error(err?.message || 'Status update failed');
    } finally {
      setUpdatingOfferId(null);
    }
  };

  const handleExportCsv = async () => {
    try {
      await api.exportCompanyRecordsCsv();
      toast.success('Exported company records CSV');
    } catch (err: any) {
      toast.error(err?.message || 'CSV export failed');
    }
  };

  return (
    <DashboardLayout
      pageTitle="Company Offer Records"
      pageSubtitle="Search, filter, update lifecycle statuses, and export audit-safe CSV records"
    >
      <div className="space-y-5">
        {/* Filter + Export Bar */}
        <div className="notary-card p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="relative lg:col-span-2">
            <Search className="w-4 h-4 text-[#8E6C27] dark:text-[#D4AF63] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Offer ID, candidate, role..."
              aria-label="Search company records"
              className="w-full pl-9 pr-3 py-2 rounded border border-[#B8913F]/45 bg-[#F5EFE0] dark:bg-[#15100C] text-sm"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by verification status"
            className="px-3 py-2 rounded border border-[#B8913F]/45 bg-[#F5EFE0] dark:bg-[#15100C] text-sm"
          >
            <option value="">All Verification</option>
            <option value="Verified">Verified</option>
            <option value="Pending Verification">Pending Verification</option>
            <option value="Rejected">Rejected</option>
            <option value="Expired">Expired</option>
          </select>

          <select
            value={lifecycleFilter}
            onChange={(e) => setLifecycleFilter(e.target.value)}
            aria-label="Filter by lifecycle status"
            className="px-3 py-2 rounded border border-[#B8913F]/45 bg-[#F5EFE0] dark:bg-[#15100C] text-sm"
          >
            <option value="">All Decisions</option>
            <option value="Offered">Offered</option>
            <option value="Accepted">Accepted</option>
            <option value="Joined">Joined</option>
            <option value="Declined">Declined</option>
            <option value="Withdrawn">Withdrawn</option>
          </select>

          <div className="flex gap-2">
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as any)}
              aria-label="Sort records"
              className="flex-1 px-2.5 py-2 rounded border border-[#B8913F]/45 bg-[#F5EFE0] dark:bg-[#15100C] text-xs"
            >
              <option value="newest">Newest</option>
              <option value="ctc_desc">Highest CTC</option>
              <option value="name_asc">Candidate A–Z</option>
            </select>
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded bg-[#1B2A41] dark:bg-[#D4AF63] dark:text-[#15100C] text-[#F5EFE0] text-xs font-medium cursor-pointer shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              CSV
            </button>
          </div>
        </div>

        {loading ? (
          <DashboardSkeleton />
        ) : records.length === 0 ? (
          <EmptyState
            title="No company offer records match"
            description="Adjust your filters or issue a new official offer."
          />
        ) : (
          <div className="notary-card overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#B8913F]/30 text-xs font-stamp uppercase tracking-wider text-[#8E6C27] dark:text-[#D4AF63]">
                <tr>
                  <th className="py-3 px-4">Offer ID</th>
                  <th className="py-3 px-4">Candidate</th>
                  <th className="py-3 px-4">Role & CTC</th>
                  <th className="py-3 px-4">Verification</th>
                  <th className="py-3 px-4">Lifecycle Status</th>
                  <th className="py-3 px-4 text-right">History & PDF</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#B8913F]/20">
                {records.map((rec) => {
                  const locked = rec.status === 'Rejected' || rec.status === 'Expired';
                  return (
                    <tr key={rec._id} className="hover:bg-[#ECE3CE]/35 dark:hover:bg-[#292019]/40">
                      <td className="py-3 px-4 font-stamp text-xs whitespace-nowrap">
                        {rec.offerId}
                        <span className="block text-[10px] text-[#4B5568] dark:text-[#C7B99E]">
                          {formatDate(rec.createdAt)}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-semibold">{rec.candidateName}</p>
                        <p className="text-xs text-[#4B5568] dark:text-[#C7B99E]">
                          {rec.candidateEmail}
                        </p>
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-medium">{rec.role}</p>
                        <p className="text-xs tabular-nums text-[#4B5568] dark:text-[#C7B99E]">
                          {formatExactCurrency(rec.ctc, rec.currency)}
                        </p>
                      </td>
                      <td className="py-3 px-4">
                        <VerificationStamp status={rec.status} />
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <OfferLifecycleLabel status={rec.candidateStatus} />
                          {!locked && (
                            <select
                              aria-label={`Update lifecycle status for ${rec.offerId}`}
                              disabled={updatingOfferId === rec.offerId}
                              value={rec.candidateStatus}
                              onChange={(e) =>
                                handleLifecycleChange(rec, e.target.value as CandidateOfferStatus)
                              }
                              className="px-2 py-1 rounded border border-[#B8913F]/45 bg-[#F5EFE0] dark:bg-[#15100C] text-xs"
                            >
                              {(['Offered', 'Accepted', 'Declined', 'Withdrawn', 'Joined'] as CandidateOfferStatus[]).map(
                                (st) => (
                                  <option key={st} value={st}>
                                    {st}
                                  </option>
                                )
                              )}
                            </select>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap space-x-2">
                        <button
                          type="button"
                          onClick={() => setHistoryOffer(rec)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#B8913F]/45 text-xs hover:bg-[#ECE3CE] dark:hover:bg-[#292019] cursor-pointer"
                        >
                          <History className="w-3.5 h-3.5" />
                          Log
                        </button>
                        {rec.document?.originalName && (
                          <button
                            type="button"
                            onClick={() => api.downloadOfferDocument(rec.offerId)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#B8913F]/45 text-xs hover:bg-[#ECE3CE] dark:hover:bg-[#292019] cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
                            PDF
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {totalPages > 1 && (
          <div className="flex items-center justify-between text-xs text-[#4B5568] dark:text-[#C7B99E]">
            <span className="tabular-nums">
              Total {total} records · Page {page} of {totalPages}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-[#B8913F]/45 disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                Prev
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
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

      {/* Logged Status History Modal */}
      {historyOffer && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#15100C]/65"
          role="dialog"
          aria-modal="true"
        >
          <div className="notary-card w-full max-w-lg p-6 space-y-4">
            <div className="flex items-start justify-between">
              <div>
                <p className="font-stamp text-xs text-[#8E6C27] dark:text-[#D4AF63]">
                  {historyOffer.offerId}
                </p>
                <h3 className="font-display text-xl font-bold">
                  Logged Status Changes — {historyOffer.candidateName}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setHistoryOffer(null)}
                className="px-2.5 py-1 rounded border border-[#B8913F]/45 text-xs cursor-pointer"
              >
                Close
              </button>
            </div>

            <ol className="space-y-3 border-l border-[#B8913F]/45 ml-2 pl-4 max-h-72 overflow-y-auto">
              {(historyOffer.statusHistory || []).map((entry, idx) => (
                <li key={`${entry.status}-${idx}`} className="text-xs">
                  <div className="flex justify-between font-semibold">
                    <span>{entry.status}</span>
                    <span className="text-[#4B5568] dark:text-[#C7B99E]">
                      {formatDateTime(entry.timestamp)}
                    </span>
                  </div>
                  <p className="text-[#4B5568] dark:text-[#C7B99E]">
                    By {entry.changedByRole.replace('_', ' ')}
                    {entry.note ? ` — ${entry.note}` : ''}
                  </p>
                </li>
              ))}
            </ol>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
