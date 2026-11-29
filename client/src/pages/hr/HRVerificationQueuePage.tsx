import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileText,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { DashboardLayout } from '../../components/DashboardLayout.tsx';
import { EmptyState } from '../../components/EmptyState.tsx';
import { DashboardSkeleton } from '../../components/Skeleton.tsx';
import { VerificationStamp } from '../../components/StatusStamp.tsx';
import { api } from '../../services/api.ts';
import { OfferStatus, VerificationQueueOffer } from '../../types/index.ts';
import {
  formatDate,
  formatExactCurrency,
  getErrorMessage,
  getRiskMeta,
} from '../../utils/format.ts';

export function HRVerificationQueuePage() {
  const [statusFilter, setStatusFilter] = useState<OfferStatus>('Pending Verification');
  const [queue, setQueue] = useState<VerificationQueueOffer[]>([]);
  const [selected, setSelected] = useState<VerificationQueueOffer | null>(null);
  const [loading, setLoading] = useState(true);

  const [docPreview, setDocPreview] = useState<{ blobUrl: string; mimeType: string } | null>(null);
  const [docLoading, setDocLoading] = useState(false);

  const [rejectModalOpen, setRejectModalOpen] = useState(false);
  const [rejectionReason, setRejectionReason] = useState('');
  const [actionBusy, setActionBusy] = useState(false);

  const loadQueue = useCallback(async (targetStatus: OfferStatus) => {
    setLoading(true);
    try {
      const res = await api.getVerificationQueue(targetStatus);
      const list: VerificationQueueOffer[] = res.queue || [];
      setQueue(list);
      setSelected((prev) => {
        if (prev) {
          const match = list.find((item) => item.offerId === prev.offerId);
          if (match) return match;
        }
        return list[0] || null;
      });
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Failed to load verification queue'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadQueue(statusFilter);
  }, [loadQueue, statusFilter]);

  useEffect(() => {
    let activeUrl: string | null = null;
    if (!selected?.document?.originalName) {
      setDocPreview(null);
      return;
    }
    setDocLoading(true);
    api
      .fetchOfferDocumentBlob(selected.offerId)
      .then((res) => {
        activeUrl = res.blobUrl;
        setDocPreview(res);
      })
      .catch(() => {
        setDocPreview(null);
      })
      .finally(() => setDocLoading(false));

    return () => {
      if (activeUrl) URL.revokeObjectURL(activeUrl);
    };
  }, [selected?.offerId, selected?.document?.originalName]);

  const handleDecision = async (decision: 'Verified' | 'Rejected') => {
    if (!selected) return;
    if (decision === 'Rejected' && rejectionReason.trim().length < 5) {
      toast.error('Please provide a clear rejection reason (at least 5 characters).');
      return;
    }

    setActionBusy(true);
    try {
      await api.updateOfferVerificationStatus(
        selected.offerId,
        decision,
        decision === 'Rejected' ? rejectionReason.trim() : undefined
      );
      toast.success(
        decision === 'Verified'
          ? `Offer ${selected.offerId} verified, RSA-signed, and anchored on ledger`
          : `Offer ${selected.offerId} rejected`
      );
      setRejectModalOpen(false);
      setRejectionReason('');
      await loadQueue(statusFilter);
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Verification decision failed'));
    } finally {
      setActionBusy(false);
    }
  };

  const riskMeta = selected ? getRiskMeta(selected.fraudRiskScore) : null;

  return (
    <DashboardLayout
      pageTitle="Candidate Letter Verification Queue"
      pageSubtitle="Inspect candidate-uploaded documents side-by-side with fraud scoring & company record matching"
    >
      <div className="space-y-5">
        {/* Status Tabs */}
        <div className="inline-flex rounded border border-[#B8913F]/45 bg-[#FBF7EC] dark:bg-[#1E1712] p-1 gap-1">
          {(['Pending Verification', 'Verified', 'Rejected'] as OfferStatus[]).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3.5 py-1.5 rounded text-xs font-medium transition-colors cursor-pointer ${
                statusFilter === st
                  ? 'bg-[#7A1F2B] text-[#F5EFE0]'
                  : 'text-[#4B5568] dark:text-[#C7B99E] hover:text-[#1B2A41] dark:hover:text-[#F5EFE0]'
              }`}
            >
              {st}
            </button>
          ))}
        </div>

        {loading ? (
          <DashboardSkeleton />
        ) : queue.length === 0 ? (
          <EmptyState
            title={`No ${statusFilter} submissions`}
            description="Candidate-uploaded offer letters matching your company will appear here for verification review."
          />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left List */}
            <div className="lg:col-span-4 space-y-3">
              {queue.map((item) => {
                const isSelected = selected?.offerId === item.offerId;
                return (
                  <button
                    key={item._id}
                    type="button"
                    onClick={() => setSelected(item)}
                    className={`w-full text-left notary-card p-4 space-y-2 transition-colors cursor-pointer ${
                      isSelected ? 'ring-2 ring-[#7A1F2B] dark:ring-[#D4AF63]' : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-stamp text-xs text-[#8E6C27] dark:text-[#D4AF63]">
                        {item.offerId}
                      </span>
                      <VerificationStamp status={item.status} />
                    </div>
                    <div>
                      <p className="font-display font-bold text-base">{item.candidateName}</p>
                      <p className="text-xs text-[#4B5568] dark:text-[#C7B99E]">
                        {item.role} · {formatExactCurrency(item.ctc, item.currency)}
                      </p>
                    </div>
                    <div className="flex items-center justify-between pt-1 text-[11px]">
                      <span>Match: {item.companyMatchScore}%</span>
                      <span className={getRiskMeta(item.fraudRiskScore).textClass}>
                        Risk: {item.fraudRiskScore}/100
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Right Detail: Side-by-Side Document + Entered Data */}
            {selected && (
              <div className="lg:col-span-8 notary-card p-6 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#B8913F]/25 pb-4">
                  <div>
                    <p className="font-stamp text-xs text-[#8E6C27] dark:text-[#D4AF63]">
                      {selected.offerId} · Submitted {formatDate(selected.createdAt)}
                    </p>
                    <h2 className="font-display text-2xl font-bold">
                      {selected.candidateName} — {selected.role}
                    </h2>
                    <p className="text-xs text-[#4B5568] dark:text-[#C7B99E]">
                      {selected.candidateEmail} · Match Score {selected.companyMatchScore}%
                    </p>
                  </div>

                  {selected.status === 'Pending Verification' && (
                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={() => handleDecision('Verified')}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-[#4F6F52] hover:bg-[#3F5A42] text-[#F5EFE0] text-xs font-medium cursor-pointer disabled:opacity-50"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        Verify & Sign
                      </button>
                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={() => setRejectModalOpen(true)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded border border-[#7A1F2B]/60 text-[#7A1F2B] dark:text-[#E26D7B] hover:bg-[#7A1F2B]/10 text-xs font-medium cursor-pointer disabled:opacity-50"
                      >
                        <XCircle className="w-4 h-4" />
                        Reject
                      </button>
                    </div>
                  )}
                </div>

                {/* Side-by-Side Comparison */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  {/* Left: Uploaded Document Preview */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="font-stamp text-xs uppercase tracking-wider text-[#8E6C27] dark:text-[#D4AF63]">
                        Uploaded Document
                      </span>
                      {selected.document?.originalName && (
                        <button
                          type="button"
                          onClick={() => api.downloadOfferDocument(selected.offerId)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#7A1F2B] dark:text-[#D4AF63] hover:underline cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                          Download
                        </button>
                      )}
                    </div>

                    <div className="rounded border border-[#B8913F]/40 bg-[#F5EFE0] dark:bg-[#15100C] min-h-[280px] flex flex-col items-center justify-center overflow-hidden">
                      {docLoading ? (
                        <p className="text-xs text-[#4B5568] dark:text-[#C7B99E]">
                          Decrypting document preview...
                        </p>
                      ) : docPreview && docPreview.mimeType.startsWith('image/') ? (
                        <img
                          src={docPreview.blobUrl}
                          alt={`Uploaded offer ${selected.offerId}`}
                          className="w-full max-h-[340px] object-contain"
                        />
                      ) : docPreview ? (
                        <iframe
                          src={docPreview.blobUrl}
                          title={`Offer Document ${selected.offerId}`}
                          className="w-full h-[320px] border-0"
                        />
                      ) : (
                        <div className="p-6 text-center space-y-2 text-xs text-[#4B5568] dark:text-[#C7B99E]">
                          <FileText className="w-8 h-8 mx-auto text-[#B8913F]" />
                          <p>
                            {selected.document?.originalName || 'No attached document preview available'}
                          </p>
                        </div>
                      )}
                    </div>

                    {selected.ocrExtracted?.rawText && (
                      <details className="text-xs">
                        <summary className="cursor-pointer font-medium text-[#7A1F2B] dark:text-[#D4AF63]">
                          OCR Extracted Text ({Math.round(selected.ocrExtracted.confidence)}% conf.)
                        </summary>
                        <pre className="mt-2 p-2.5 rounded border border-[#B8913F]/30 bg-[#F5EFE0] dark:bg-[#15100C] whitespace-pre-wrap max-h-36 overflow-y-auto text-[11px]">
                          {selected.ocrExtracted.rawText.slice(0, 800)}
                        </pre>
                      </details>
                    )}
                  </div>

                  {/* Right: Candidate-Entered Data + Match & Fraud Signals */}
                  <div className="space-y-4">
                    <span className="font-stamp text-xs uppercase tracking-wider text-[#8E6C27] dark:text-[#D4AF63] block">
                      Entered Claim Data
                    </span>

                    <div className="p-4 rounded border border-[#B8913F]/35 bg-[#F5EFE0] dark:bg-[#15100C] space-y-2 text-xs">
                      <div className="flex justify-between">
                        <span className="text-[#4B5568] dark:text-[#C7B99E]">Company</span>
                        <span className="font-semibold">{selected.companyName}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[#4B5568] dark:text-[#C7B99E]">Role</span>
                        <span className="font-semibold">{selected.role}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[#4B5568] dark:text-[#C7B99E]">Total CTC</span>
                        <span className="font-semibold tabular-nums">
                          {formatExactCurrency(selected.ctc, selected.currency)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[#4B5568] dark:text-[#C7B99E]">Fixed / Variable</span>
                        <span className="tabular-nums">
                          {formatExactCurrency(selected.fixedPay, selected.currency)} /{' '}
                          {formatExactCurrency(selected.variablePay, selected.currency)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[#4B5568] dark:text-[#C7B99E]">Joining Date</span>
                        <span>{formatDate(selected.joiningDate)}</span>
                      </div>
                      {selected.senderEmail && (
                        <div className="flex justify-between">
                          <span className="text-[#4B5568] dark:text-[#C7B99E]">Sender Email</span>
                          <span className="font-mono text-[11px]">{selected.senderEmail}</span>
                        </div>
                      )}
                    </div>

                    {/* Company Match Score */}
                    <div className="p-3.5 rounded border border-[#B8913F]/35 space-y-1.5 text-xs">
                      <div className="flex justify-between font-semibold">
                        <span>Company Record Match Score</span>
                        <span className="font-stamp tabular-nums">{selected.companyMatchScore}%</span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-[#ECE3CE] dark:bg-[#292019] overflow-hidden">
                        <div
                          className="h-full bg-[#4F6F52] dark:bg-[#8DC092]"
                          style={{ width: `${selected.companyMatchScore}%` }}
                        />
                      </div>
                    </div>

                    {/* Fraud Risk Score & Reasons */}
                    {riskMeta && (
                      <div className="p-3.5 rounded border border-[#B8913F]/35 space-y-2 text-xs">
                        <div className="flex items-center justify-between font-semibold">
                          <span className="inline-flex items-center gap-1.5">
                            <ShieldAlert className="w-4 h-4 text-[#B8913F]" />
                            Fraud Risk Score
                          </span>
                          <span className={`font-stamp tabular-nums ${riskMeta.textClass}`}>
                            {selected.fraudRiskScore} / 100 · {riskMeta.label}
                          </span>
                        </div>
                        {(selected.fraudReasons || []).length === 0 ? (
                          <p className="text-[#4B5568] dark:text-[#C7B99E]">
                            No high-severity fraud indicators detected.
                          </p>
                        ) : (
                          <div className="space-y-1.5">
                            {selected.fraudReasons.map((r, i) => (
                              <div
                                key={`${r.code}-${i}`}
                                className="p-2 rounded bg-[#F5EFE0] dark:bg-[#15100C] border border-[#B8913F]/25"
                              >
                                <div className="flex justify-between font-semibold">
                                  <span>{r.label}</span>
                                  <span className="font-stamp text-[#7A1F2B] dark:text-[#E26D7B]">
                                    +{r.weight}
                                  </span>
                                </div>
                                <p className="text-[#4B5568] dark:text-[#C7B99E] mt-0.5">
                                  {r.detail}
                                </p>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    {selected.rejectionReason && (
                      <div className="p-3 rounded border border-[#7A1F2B]/50 bg-[#7A1F2B]/10 text-xs text-[#7A1F2B] dark:text-[#E26D7B]">
                        <strong>Rejection Reason:</strong> {selected.rejectionReason}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Reject Reason Modal */}
      {rejectModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#15100C]/65"
          role="dialog"
          aria-modal="true"
        >
          <div className="notary-card w-full max-w-md p-6 space-y-4">
            <h3 className="font-display text-xl font-bold">
              Reject Offer {selected?.offerId}
            </h3>
            <p className="text-xs text-[#4B5568] dark:text-[#C7B99E]">
              Enter a clear verification rejection reason. The candidate will be notified immediately.
            </p>
            <textarea
              rows={3}
              value={rejectionReason}
              onChange={(e) => setRejectionReason(e.target.value)}
              placeholder="e.g. Offer reference ID does not exist in Apex Cloud HR records."
              className="w-full p-3 rounded border border-[#B8913F]/50 bg-[#F5EFE0] dark:bg-[#15100C] text-sm"
            />
            <div className="flex justify-end gap-2.5">
              <button
                type="button"
                disabled={actionBusy}
                onClick={() => setRejectModalOpen(false)}
                className="px-4 py-2 rounded border border-[#B8913F]/45 text-xs font-medium cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={actionBusy}
                onClick={() => handleDecision('Rejected')}
                className="px-4 py-2 rounded bg-[#7A1F2B] text-[#F5EFE0] text-xs font-medium cursor-pointer disabled:opacity-60"
              >
                {actionBusy ? 'Rejecting...' : 'Confirm Rejection'}
              </button>
            </div>
          </div>
        </div>
      )}

    </DashboardLayout>
  );
}
