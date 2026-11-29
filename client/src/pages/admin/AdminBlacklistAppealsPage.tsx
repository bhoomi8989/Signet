import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertOctagon,
  CheckCircle2,
  Download,
  RotateCcw,
  Scale,
  XCircle,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { DashboardLayout } from '../../components/DashboardLayout.tsx';
import { EmptyState } from '../../components/EmptyState.tsx';
import { DashboardSkeleton } from '../../components/Skeleton.tsx';
import { api } from '../../services/api.ts';
import { AppealItem, BlacklistEntryItem } from '../../types/index.ts';
import { formatDate, formatDateTime, getErrorMessage } from '../../utils/format.ts';

export function AdminBlacklistAppealsPage() {
  const [entries, setEntries] = useState<BlacklistEntryItem[]>([]);
  const [appeals, setAppeals] = useState<AppealItem[]>([]);
  const [loading, setLoading] = useState(true);

  // Lift modal
  const [liftTarget, setLiftTarget] = useState<BlacklistEntryItem | null>(null);
  const [liftReason, setLiftReason] = useState('');
  const [liftBusy, setLiftBusy] = useState(false);

  // Review appeal modal
  const [reviewTarget, setReviewTarget] = useState<{
    appeal: AppealItem;
    decision: 'approved' | 'rejected';
  } | null>(null);
  const [reviewNotes, setReviewNotes] = useState('');
  const [reviewBusy, setReviewBusy] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [blRes, apRes] = await Promise.all([
        api.listBlacklistEntries(),
        api.listAppeals(),
      ]);
      setEntries(blRes.entries || []);
      setAppeals(apRes.appeals || []);
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Could not load blacklist and appeals'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleLiftSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!liftTarget) return;
    setLiftBusy(true);
    try {
      await api.liftBlacklistEntry(
        liftTarget._id,
        liftReason.trim() || 'Lifted on administrative review'
      );
      toast.success(`Sanction lifted for ${liftTarget.targetName}`);
      setLiftTarget(null);
      setLiftReason('');
      await loadData();
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Could not lift blacklist entry'));
    } finally {
      setLiftBusy(false);
    }
  };

  const handleAppealDecision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewTarget) return;
    setReviewBusy(true);
    try {
      await api.reviewAppeal(
        reviewTarget.appeal._id,
        reviewTarget.decision,
        reviewNotes.trim() || undefined
      );
      toast.success(
        reviewTarget.decision === 'approved'
          ? 'Appeal approved — blacklist sanction reversed'
          : 'Appeal rejected — blacklist sanction upheld'
      );
      setReviewTarget(null);
      setReviewNotes('');
      await loadData();
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Appeal review failed'));
    } finally {
      setReviewBusy(false);
    }
  };

  return (
    <DashboardLayout
      pageTitle="Blacklist & Appeals Governance"
      pageSubtitle="Manage active sanctions backed by Verified Fraud evidence and adjudicate due-process appeals"
    >
      {loading ? (
        <DashboardSkeleton />
      ) : (
        <div className="space-y-8">
          {/* Appeals Queue */}
          <section className="space-y-4">
            <h2 className="font-display text-xl font-bold flex items-center gap-2">
              <Scale className="w-5 h-5 text-[#7A1F2B] dark:text-[#D4AF63]" />
              Submitted Blacklist Appeals ({appeals.length})
            </h2>

            {appeals.length === 0 ? (
              <EmptyState
                title="No blacklist appeals submitted"
                description="When blacklisted users or companies file an appeal with evidence, it appears here for review."
              />
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {appeals.map((ap) => (
                  <div key={ap._id} className="notary-card p-5 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-stamp text-[11px] uppercase text-[#8E6C27] dark:text-[#D4AF63]">
                          Appeal · {ap.blacklistEntryId?.targetName || ap.appellantEmail}
                        </p>
                        <h3 className="font-display text-lg font-bold">{ap.appellantEmail}</h3>
                        <p className="text-[11px] text-[#4B5568] dark:text-[#C7B99E]">
                          Filed {formatDateTime(ap.createdAt)}
                        </p>
                      </div>
                      <span
                        className={`px-2.5 py-0.5 rounded border font-stamp text-[10px] uppercase ${
                          ap.status === 'approved'
                            ? 'border-[#4F6F52] text-[#3B573E] dark:text-[#8DC092]'
                            : ap.status === 'rejected'
                            ? 'border-[#7A1F2B] text-[#7A1F2B] dark:text-[#E26D7B]'
                            : 'border-[#B8913F] text-[#8E6C27] dark:text-[#D4AF63]'
                        }`}
                      >
                        {ap.status === 'approved'
                          ? 'Reversed'
                          : ap.status === 'rejected'
                          ? 'Upheld'
                          : 'Pending'}
                      </span>
                    </div>

                    <p className="text-xs leading-relaxed">{ap.reason}</p>
                    {ap.supportingDetails && (
                      <p className="text-xs text-[#4B5568] dark:text-[#C7B99E] italic">
                        Details: {ap.supportingDetails}
                      </p>
                    )}

                    {ap.evidenceFiles?.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {ap.evidenceFiles.map((ef, idx) => (
                          <button
                            key={`${ef.sha256Hash}-${idx}`}
                            type="button"
                            onClick={async () => {
                              try {
                                await api.downloadAppealEvidence(ap._id, idx, ef.originalName);
                              } catch (err: unknown) {
                                toast.error(
                                  getErrorMessage(err, 'Could not download appeal evidence')
                                );
                              }
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#B8913F]/45 text-xs hover:bg-[#ECE3CE] dark:hover:bg-[#292019] cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
                            {ef.originalName}
                          </button>
                        ))}
                      </div>
                    )}

                    {ap.status === 'pending' ? (
                      <div className="flex items-center gap-2 pt-2 border-t border-[#B8913F]/20">
                        <button
                          type="button"
                          onClick={() => {
                            setReviewTarget({ appeal: ap, decision: 'approved' });
                            setReviewNotes('Appeal evidence verified; sanction reversed.');
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#4F6F52] text-[#F5EFE0] text-xs font-medium cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Reverse & Restore
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setReviewTarget({ appeal: ap, decision: 'rejected' });
                            setReviewNotes('Original Verified Fraud determination upheld.');
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-[#7A1F2B]/55 text-[#7A1F2B] dark:text-[#E26D7B] text-xs font-medium cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          Uphold Blacklist
                        </button>
                      </div>
                    ) : (
                      ap.reviewNotes && (
                        <p className="text-xs text-[#4B5568] dark:text-[#C7B99E] pt-1 border-t border-[#B8913F]/20">
                          <strong>Review Decision:</strong> {ap.reviewNotes}
                        </p>
                      )
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Blacklist Entries Ledger */}
          <section className="space-y-4">
            <h2 className="font-display text-xl font-bold flex items-center gap-2">
              <AlertOctagon className="w-5 h-5 text-[#7A1F2B] dark:text-[#E26D7B]" />
              Blacklist Entries ({entries.length})
            </h2>

            {entries.length === 0 ? (
              <EmptyState
                title="No blacklist entries"
                description="Blacklisting requires a Fraud Report in Verified Fraud status with attached evidence."
              />
            ) : (
              <div className="notary-card overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#B8913F]/30 font-stamp uppercase text-[#8E6C27] dark:text-[#D4AF63]">
                    <tr>
                      <th className="py-3 px-4">Entity</th>
                      <th className="py-3 px-4">Type & Duration</th>
                      <th className="py-3 px-4">Reason & Evidence</th>
                      <th className="py-3 px-4">Decided Date</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#B8913F]/20">
                    {entries.map((e) => (
                      <tr key={e._id}>
                        <td className="py-3 px-4">
                          <p className="font-semibold text-sm">{e.targetName}</p>
                          <p className="text-[#4B5568] dark:text-[#C7B99E]">
                            {e.targetEmail || e.companyId?.domain || '—'}
                          </p>
                        </td>
                        <td className="py-3 px-4 capitalize">
                          {e.targetType} · {e.durationType}
                          {e.expiresAt && (
                            <span className="block text-[10px] text-[#4B5568] dark:text-[#C7B99E]">
                              Until {formatDate(e.expiresAt)}
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 max-w-xs">
                          <p className="font-medium">{e.reason}</p>
                          {e.evidenceLinks?.length > 0 && (
                            <p className="text-[10px] font-mono text-[#8E6C27] dark:text-[#D4AF63]">
                              {e.evidenceLinks.join(', ')}
                            </p>
                          )}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">{formatDate(e.decidedAt)}</td>
                        <td className="py-3 px-4 font-stamp uppercase">
                          <span
                            className={
                              e.status === 'active'
                                ? 'text-[#7A1F2B] dark:text-[#E26D7B]'
                                : 'text-[#4F6F52] dark:text-[#8DC092]'
                            }
                          >
                            {e.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          {e.status === 'active' ? (
                            <button
                              type="button"
                              onClick={() => {
                                setLiftTarget(e);
                                setLiftReason('');
                              }}
                              className="inline-flex items-center gap-1 px-3 py-1 rounded border border-[#4F6F52]/60 text-[#3B573E] dark:text-[#8DC092] hover:bg-[#4F6F52]/10 cursor-pointer"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              Lift
                            </button>
                          ) : (
                            <span className="text-[11px] text-[#4B5568] dark:text-[#C7B99E]">
                              {e.liftReason || 'Lifted'}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* Lift Sanction Modal */}
      {liftTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#15100C]/65" role="dialog" aria-modal="true">
          <form onSubmit={handleLiftSubmit} className="notary-card w-full max-w-md p-6 space-y-4">
            <h3 className="font-display text-xl font-bold">
              Lift Blacklist for {liftTarget.targetName}
            </h3>
            <textarea
              rows={3}
              value={liftReason}
              onChange={(e) => setLiftReason(e.target.value)}
              placeholder="Document administrative reason for lifting sanction..."
              className="w-full p-2.5 rounded border border-[#B8913F]/50 bg-[#F5EFE0] dark:bg-[#15100C] text-xs"
              required
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={liftBusy}
                onClick={() => setLiftTarget(null)}
                className="px-4 py-2 rounded border border-[#B8913F]/45 text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={liftBusy}
                className="px-4 py-2 rounded bg-[#4F6F52] text-[#F5EFE0] text-xs font-medium cursor-pointer disabled:opacity-60"
              >
                {liftBusy ? 'Lifting...' : 'Confirm Lift'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Review Appeal Modal */}
      {reviewTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#15100C]/65" role="dialog" aria-modal="true">
          <form onSubmit={handleAppealDecision} className="notary-card w-full max-w-md p-6 space-y-4">
            <h3 className="font-display text-xl font-bold">
              {reviewTarget.decision === 'approved'
                ? 'Reverse Blacklist & Approve Appeal'
                : 'Uphold Blacklist & Reject Appeal'}
            </h3>
            <textarea
              rows={3}
              value={reviewNotes}
              onChange={(e) => setReviewNotes(e.target.value)}
              placeholder="Decision notes (logged permanently in audit trail)..."
              className="w-full p-2.5 rounded border border-[#B8913F]/50 bg-[#F5EFE0] dark:bg-[#15100C] text-xs"
              required
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={reviewBusy}
                onClick={() => setReviewTarget(null)}
                className="px-4 py-2 rounded border border-[#B8913F]/45 text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={reviewBusy}
                className={`px-4 py-2 rounded text-[#F5EFE0] text-xs font-medium cursor-pointer disabled:opacity-60 ${
                  reviewTarget.decision === 'approved' ? 'bg-[#4F6F52]' : 'bg-[#7A1F2B]'
                }`}
              >
                {reviewBusy ? 'Recording...' : 'Confirm Decision'}
              </button>
            </div>
          </form>
        </div>
      )}
    </DashboardLayout>
  );
}
