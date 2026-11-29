import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertOctagon,
  CheckCircle2,
  Download,
  FileText,
  History,
  MessageSquarePlus,
  ShieldAlert,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { DashboardLayout } from '../../components/DashboardLayout.tsx';
import { EmptyState } from '../../components/EmptyState.tsx';
import { DashboardSkeleton } from '../../components/Skeleton.tsx';
import { VerificationStamp } from '../../components/StatusStamp.tsx';
import { api } from '../../services/api.ts';
import {
  AuditLogItem,
  FraudReportItem,
  FraudReportStatus,
  OfferRecord,
} from '../../types/index.ts';
import { formatDateTime, formatExactCurrency, getErrorMessage } from '../../utils/format.ts';

const WORKFLOW_STATUSES: Array<'All' | FraudReportStatus> = [
  'All',
  'Submitted',
  'Under Review',
  'Evidence Requested',
  'Verified Fraud',
  'Dismissed',
];

export function AdminFraudWorkflowPage() {
  const [statusFilter, setStatusFilter] = useState<'All' | FraudReportStatus>('All');
  const [reports, setReports] = useState<FraudReportItem[]>([]);
  const [selected, setSelected] = useState<FraudReportItem | null>(null);
  const [loading, setLoading] = useState(true);

  // Unified Case View extras
  const [caseOffer, setCaseOffer] = useState<OfferRecord | null>(null);
  const [caseAudit, setCaseAudit] = useState<AuditLogItem[]>([]);
  const [caseLoading, setCaseLoading] = useState(false);

  // Admin decision controls
  const [nextStatus, setNextStatus] = useState<FraudReportStatus>('Under Review');
  const [internalNote, setInternalNote] = useState('');
  const [requestedInfoMessage, setRequestedInfoMessage] = useState('');
  const [resolutionNotes, setResolutionNotes] = useState('');
  const [updating, setUpdating] = useState(false);

  // Blacklist Modal (strictly gated on Verified Fraud + evidence)
  const [blacklistOpen, setBlacklistOpen] = useState(false);
  const [blTargetType, setBlTargetType] = useState<'user' | 'company'>('company');
  const [blUserId, setBlUserId] = useState('');
  const [blCompanyId, setBlCompanyId] = useState('');
  const [blDurationType, setBlDurationType] = useState<'temporary' | 'permanent'>('temporary');
  const [blDurationDays, setBlDurationDays] = useState('90');
  const [blReason, setBlReason] = useState('');
  const [blBusy, setBlBusy] = useState(false);

  const loadReports = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.listFraudReports(
        statusFilter === 'All' ? undefined : statusFilter
      );
      const list: FraudReportItem[] = res.reports || [];
      setReports(list);
      setSelected((prev) => {
        if (prev) {
          const match = list.find((r) => r._id === prev._id);
          if (match) return match;
        }
        return list[0] || null;
      });
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Failed to load fraud reports'));
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  useEffect(() => {
    if (!selected) {
      setCaseOffer(null);
      setCaseAudit([]);
      return;
    }
    setNextStatus(selected.status);
    setResolutionNotes(selected.resolutionNotes || '');
    setRequestedInfoMessage(selected.requestedInfoMessage || '');

    setCaseLoading(true);
    const offerPromise = selected.offerId?.offerId
      ? api.getOfferById(selected.offerId.offerId).then((r) => r.offer).catch(() => null)
      : Promise.resolve(null);
    const auditPromises = [
      api.listAuditLogs({ targetId: selected._id, limit: 50 }).then((r) => r.logs).catch(() => []),
      selected.offerId?.offerId
        ? api
            .listAuditLogs({ targetId: selected.offerId.offerId, limit: 50 })
            .then((r) => r.logs)
            .catch(() => [])
        : Promise.resolve([]),
    ];

    Promise.all([offerPromise, ...auditPromises])
      .then(([offerObj, repAud, offAud]) => {
        setCaseOffer(offerObj);
        const merged = [...(repAud || []), ...(offAud || [])].sort(
          (a, b) => b.sequence - a.sequence
        );
        const seen = new Set<string>();
        setCaseAudit(
          merged.filter((item) => {
            if (seen.has(item._id)) return false;
            seen.add(item._id);
            return true;
          })
        );
      })
      .finally(() => setCaseLoading(false));
  }, [selected]);

  const handleUpdateCase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;

    if (
      nextStatus === 'Evidence Requested' &&
      requestedInfoMessage.trim().length < 5
    ) {
      toast.error('Please specify what additional evidence is requested.');
      return;
    }
    if (
      (nextStatus === 'Verified Fraud' || nextStatus === 'Dismissed') &&
      resolutionNotes.trim().length < 5
    ) {
      toast.error('Please enter a resolution reason (minimum 5 characters).');
      return;
    }

    setUpdating(true);
    try {
      await api.resolveFraudReport(selected._id, {
        status: nextStatus,
        internalNote: internalNote.trim() || undefined,
        requestedInfoMessage: requestedInfoMessage.trim() || undefined,
        resolutionNotes: resolutionNotes.trim() || undefined,
      });
      toast.success(`Case updated to "${nextStatus}"`);
      setInternalNote('');
      await loadReports();
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Failed to update fraud report'));
    } finally {
      setUpdating(false);
    }
  };

  const openBlacklistModal = () => {
    if (!selected) return;
    const defaultUser =
      selected.targetUserId?._id ||
      selected.offerId?.candidateId ||
      selected.offerId?.issuedBy ||
      selected.offerId?.uploadedBy ||
      '';
    const defaultCompany = selected.targetCompanyId?._id || '';

    setBlUserId(defaultUser);
    setBlCompanyId(defaultCompany);
    setBlTargetType(selected.targetType === 'company' || (!defaultUser && defaultCompany) ? 'company' : 'user');
    setBlReason(selected.resolutionNotes || selected.reason || '');
    setBlacklistOpen(true);
  };

  const handleBlacklistSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    setBlBusy(true);
    try {
      await api.createBlacklistEntry({
        targetType: blTargetType,
        userId: blTargetType === 'user' ? blUserId : undefined,
        companyId: blTargetType === 'company' ? blCompanyId : undefined,
        fraudReportId: selected._id,
        reason: blReason.trim(),
        evidence: selected.evidence || 'Verified fraud evidence attached on case dossier',
        evidenceLinks: [`/api/fraud-reports/${selected._id}`],
        durationType: blDurationType,
        durationDays: blDurationType === 'temporary' ? Number(blDurationDays || 90) : undefined,
      });
      toast.success('Entity blacklisted and logged on the audit trail');
      setBlacklistOpen(false);
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Could not blacklist entity'));
    } finally {
      setBlBusy(false);
    }
  };

  const hasDocumentedEvidence = Boolean(
    selected &&
      ((selected.evidence && selected.evidence.trim().length > 0) ||
        (selected.evidenceFiles && selected.evidenceFiles.length > 0))
  );
  const canBlacklist = Boolean(
    selected && selected.status === 'Verified Fraud' && hasDocumentedEvidence
  );

  return (
    <DashboardLayout
      pageTitle="Fraud Investigation Workbench"
      pageSubtitle="Inspect linked offers, encrypted evidence, and audit trails in one unified case view"
    >
      <div className="space-y-5">
        {/* Status Filter Tabs */}
        <div className="flex flex-wrap gap-1.5 p-1 rounded border border-[#B8913F]/45 bg-[#FBF7EC] dark:bg-[#1E1712] w-fit">
          {WORKFLOW_STATUSES.map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded text-xs font-medium transition-colors cursor-pointer ${
                statusFilter === st
                  ? 'bg-[#7A1F2B] text-[#F5EFE0]'
                  : 'text-[#4B5568] dark:text-[#C7B99E]'
              }`}
            >
              {st}
            </button>
          ))}
        </div>

        {loading ? (
          <DashboardSkeleton />
        ) : reports.length === 0 ? (
          <EmptyState
            title="No fraud reports in this status"
            description="Select another workflow status tab to inspect open or resolved fraud cases."
          />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Case Queue */}
            <div className="lg:col-span-4 space-y-3">
              {reports.map((r) => (
                <button
                  key={r._id}
                  type="button"
                  onClick={() => setSelected(r)}
                  className={`w-full text-left notary-card p-4 space-y-2 cursor-pointer transition-colors ${
                    selected?._id === r._id ? 'ring-2 ring-[#7A1F2B] dark:ring-[#D4AF63]' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-stamp text-[11px] uppercase text-[#8E6C27] dark:text-[#D4AF63]">
                      {r.category.replace('_', ' ')}
                    </span>
                    <span className="font-stamp text-[10px] uppercase px-2 py-0.5 rounded border border-[#B8913F]/50">
                      {r.status}
                    </span>
                  </div>
                  <p className="font-display font-bold text-base">
                    {r.targetCompanyId?.name ||
                      r.offerId?.companyName ||
                      r.targetUserId?.name ||
                      'Entity Case'}
                  </p>
                  <p className="text-xs text-[#4B5568] dark:text-[#C7B99E] line-clamp-2">
                    {r.reason}
                  </p>
                </button>
              ))}
            </div>

            {/* Unified Case View */}
            {selected && (
              <div className="lg:col-span-8 notary-card p-6 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#B8913F]/25 pb-4">
                  <div>
                    <p className="font-stamp text-xs uppercase text-[#8E6C27] dark:text-[#D4AF63]">
                      Case #{selected._id.slice(-6).toUpperCase()} · Reported by{' '}
                      {selected.reportedBy?.email || selected.reporterRole} ·{' '}
                      {formatDateTime(selected.createdAt)}
                    </p>
                    <h2 className="font-display text-2xl font-bold mt-1">
                      {selected.category.replace('_', ' ')} ({selected.targetType})
                    </h2>
                  </div>

                  <button
                    type="button"
                    disabled={!canBlacklist}
                    onClick={openBlacklistModal}
                    title={
                      canBlacklist
                        ? 'Blacklist target entity'
                        : 'Requires Verified Fraud status with documented evidence'
                    }
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-[#7A1F2B] hover:bg-[#621822] text-[#F5EFE0] text-xs font-medium cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <AlertOctagon className="w-4 h-4" />
                    Blacklist Entity
                  </button>
                </div>

                <div className="p-4 rounded border border-[#B8913F]/35 bg-[#F5EFE0] dark:bg-[#15100C] space-y-2 text-xs">
                  <p className="font-semibold text-sm">{selected.reason}</p>
                  {selected.evidence && (
                    <p className="text-[#4B5568] dark:text-[#C7B99E] whitespace-pre-wrap">
                      <strong>Evidence Summary:</strong> {selected.evidence}
                    </p>
                  )}
                  {selected.evidenceFiles?.length > 0 && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {selected.evidenceFiles.map((ef, idx) => (
                        <button
                          key={`${ef.sha256Hash}-${idx}`}
                          type="button"
                          onClick={async () => {
                            try {
                              await api.downloadFraudEvidence(selected._id, idx, ef.originalName);
                            } catch (err: unknown) {
                              toast.error(
                                getErrorMessage(err, 'Could not download evidence file')
                              );
                            }
                          }}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-[#B8913F]/45 hover:bg-[#ECE3CE] dark:hover:bg-[#292019] cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                          {ef.originalName}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Linked Offer + Audit Trail Side-by-Side */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-4 rounded border border-[#B8913F]/30 space-y-2 text-xs">
                    <h3 className="font-stamp uppercase text-[11px] text-[#8E6C27] dark:text-[#D4AF63] flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5" />
                      Linked Offer Dossier
                    </h3>
                    {caseLoading ? (
                      <p>Loading offer dossier...</p>
                    ) : caseOffer ? (
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="font-stamp">{caseOffer.offerId}</span>
                          <VerificationStamp status={caseOffer.status} />
                        </div>
                        <p className="font-semibold">
                          {caseOffer.companyName} — {caseOffer.role}
                        </p>
                        <p className="text-[#4B5568] dark:text-[#C7B99E]">
                          Candidate: {caseOffer.candidateName} ({caseOffer.candidateEmail})
                        </p>
                        <p className="tabular-nums">
                          CTC: {formatExactCurrency(caseOffer.ctc, caseOffer.currency)} · Risk:{' '}
                          <span className="font-bold text-[#7A1F2B] dark:text-[#E26D7B]">
                            {caseOffer.fraudRiskScore}/100
                          </span>
                        </p>
                      </div>
                    ) : (
                      <p className="text-[#4B5568] dark:text-[#C7B99E]">
                        No specific Offer ID attached to this report.
                      </p>
                    )}
                  </div>

                  <div className="p-4 rounded border border-[#B8913F]/30 space-y-2 text-xs">
                    <h3 className="font-stamp uppercase text-[11px] text-[#8E6C27] dark:text-[#D4AF63] flex items-center gap-1.5">
                      <History className="w-3.5 h-3.5" />
                      Case Audit Trail ({caseAudit.length})
                    </h3>
                    <div className="space-y-2 max-h-40 overflow-y-auto">
                      {caseAudit.length === 0 ? (
                        <p className="text-[#4B5568] dark:text-[#C7B99E]">
                          No audit entries found.
                        </p>
                      ) : (
                        caseAudit.map((a) => (
                          <div key={a._id} className="border-b border-[#B8913F]/15 pb-1.5">
                            <p className="font-stamp text-[11px]">
                              #{a.sequence} · {a.action}
                            </p>
                            <p className="text-[11px] text-[#4B5568] dark:text-[#C7B99E]">
                              {a.actorEmail} · {formatDateTime(a.createdAt)}
                            </p>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>

                {/* Internal Investigator Notes */}
                {selected.internalNotes?.length > 0 && (
                  <div className="p-4 rounded border border-[#B8913F]/30 space-y-2 text-xs">
                    <h3 className="font-stamp uppercase text-[11px] text-[#8E6C27] dark:text-[#D4AF63]">
                      Internal Investigation Notes
                    </h3>
                    {selected.internalNotes.map((n, idx) => (
                      <div key={idx} className="p-2 rounded bg-[#F5EFE0] dark:bg-[#15100C]">
                        <p>{n.note}</p>
                        <p className="text-[10px] text-[#4B5568] dark:text-[#C7B99E] mt-0.5">
                          {n.addedByEmail} · {formatDateTime(n.createdAt)}
                        </p>
                      </div>
                    ))}
                  </div>
                )}

                {/* Workflow Decision Form */}
                <form
                  onSubmit={handleUpdateCase}
                  className="p-4 rounded border border-[#B8913F]/45 bg-[#ECE3CE]/40 dark:bg-[#292019]/40 space-y-3"
                >
                  <h3 className="font-display text-base font-bold flex items-center gap-2">
                    <ShieldAlert className="w-4 h-4 text-[#7A1F2B] dark:text-[#D4AF63]" />
                    Update Investigation Workflow
                  </h3>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label htmlFor="wf-status" className="block text-xs font-semibold">
                        New Workflow Status
                      </label>
                      <select
                        id="wf-status"
                        value={nextStatus}
                        onChange={(e) => setNextStatus(e.target.value as FraudReportStatus)}
                        className="w-full px-3 py-2 rounded border border-[#B8913F]/50 bg-[#F5EFE0] dark:bg-[#15100C] text-xs"
                      >
                        {WORKFLOW_STATUSES.filter((s) => s !== 'All').map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label htmlFor="wf-note" className="block text-xs font-semibold">
                        Add Internal Note (optional)
                      </label>
                      <input
                        id="wf-note"
                        type="text"
                        value={internalNote}
                        onChange={(e) => setInternalNote(e.target.value)}
                        placeholder="Investigator observation..."
                        className="w-full px-3 py-2 rounded border border-[#B8913F]/50 bg-[#F5EFE0] dark:bg-[#15100C] text-xs"
                      />
                    </div>
                  </div>

                  {nextStatus === 'Evidence Requested' && (
                    <div className="space-y-1">
                      <label htmlFor="wf-req" className="block text-xs font-semibold">
                        Message to Reporter (Request More Info)
                      </label>
                      <input
                        id="wf-req"
                        type="text"
                        value={requestedInfoMessage}
                        onChange={(e) => setRequestedInfoMessage(e.target.value)}
                        placeholder="Please upload original .eml or HR correspondence..."
                        className="w-full px-3 py-2 rounded border border-[#B8913F]/50 bg-[#F5EFE0] dark:bg-[#15100C] text-xs"
                      />
                    </div>
                  )}

                  {(nextStatus === 'Verified Fraud' || nextStatus === 'Dismissed') && (
                    <div className="space-y-1">
                      <label htmlFor="wf-res" className="block text-xs font-semibold">
                        Decision Reason (Recorded in Decisions Log)
                      </label>
                      <textarea
                        id="wf-res"
                        rows={2}
                        value={resolutionNotes}
                        onChange={(e) => setResolutionNotes(e.target.value)}
                        placeholder="Document verification conclusion and reasoning..."
                        className="w-full p-2.5 rounded border border-[#B8913F]/50 bg-[#F5EFE0] dark:bg-[#15100C] text-xs"
                      />
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={updating}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-[#1B2A41] dark:bg-[#D4AF63] dark:text-[#15100C] text-[#F5EFE0] text-xs font-medium cursor-pointer disabled:opacity-60"
                  >
                    <MessageSquarePlus className="w-3.5 h-3.5" />
                    {updating ? 'Saving Decision...' : 'Save Workflow Update'}
                  </button>
                </form>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Blacklist Modal */}
      {blacklistOpen && selected && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#15100C]/65"
          role="dialog"
          aria-modal="true"
        >
          <form onSubmit={handleBlacklistSubmit} className="notary-card w-full max-w-md p-6 space-y-4">
            <h3 className="font-display text-xl font-bold flex items-center gap-2">
              <AlertOctagon className="w-5 h-5 text-[#7A1F2B] dark:text-[#E26D7B]" />
              Enforce Verified-Fraud Blacklist
            </h3>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="space-y-1">
                <label htmlFor="bl-target-type" className="font-semibold block">Target Type</label>
                <select
                  id="bl-target-type"
                  value={blTargetType}
                  onChange={(e) => setBlTargetType(e.target.value as 'user' | 'company')}
                  className="w-full px-3 py-2 rounded border border-[#B8913F]/50 bg-[#F5EFE0] dark:bg-[#15100C]"
                >
                  <option value="user">User / Candidate / HR</option>
                  <option value="company">Company</option>
                </select>
              </div>
              <div className="space-y-1">
                <label htmlFor="bl-duration-type" className="font-semibold block">Duration</label>
                <select
                  id="bl-duration-type"
                  value={blDurationType}
                  onChange={(e) => setBlDurationType(e.target.value as 'temporary' | 'permanent')}
                  className="w-full px-3 py-2 rounded border border-[#B8913F]/50 bg-[#F5EFE0] dark:bg-[#15100C]"
                >
                  <option value="temporary">Temporary</option>
                  <option value="permanent">Permanent</option>
                </select>
              </div>
            </div>

            {blTargetType === 'user' ? (
              <div className="space-y-1 text-xs">
                <label htmlFor="bl-user-id" className="font-semibold block">Target User ID</label>
                <input
                  id="bl-user-id"
                  type="text"
                  value={blUserId}
                  onChange={(e) => setBlUserId(e.target.value)}
                  placeholder="Mongo User _id"
                  className="w-full px-3 py-2 rounded border border-[#B8913F]/50 bg-[#F5EFE0] dark:bg-[#15100C] font-mono"
                  required
                />
              </div>
            ) : (
              <div className="space-y-1 text-xs">
                <label htmlFor="bl-company-id" className="font-semibold block">Target Company ID</label>
                <input
                  id="bl-company-id"
                  type="text"
                  value={blCompanyId}
                  onChange={(e) => setBlCompanyId(e.target.value)}
                  placeholder="Mongo Company _id"
                  className="w-full px-3 py-2 rounded border border-[#B8913F]/50 bg-[#F5EFE0] dark:bg-[#15100C] font-mono"
                  required
                />
              </div>
            )}

            {blDurationType === 'temporary' && (
              <div className="space-y-1 text-xs">
                <label htmlFor="bl-duration-days" className="font-semibold block">Sanction Duration (days)</label>
                <input
                  id="bl-duration-days"
                  type="number"
                  min={1}
                  max={3650}
                  value={blDurationDays}
                  onChange={(e) => setBlDurationDays(e.target.value)}
                  className="w-full px-3 py-2 rounded border border-[#B8913F]/50 bg-[#F5EFE0] dark:bg-[#15100C]"
                />
              </div>
            )}

            <div className="space-y-1 text-xs">
              <label htmlFor="bl-reason" className="font-semibold block">Sanction Reason</label>
              <textarea
                id="bl-reason"
                rows={3}
                value={blReason}
                onChange={(e) => setBlReason(e.target.value)}
                className="w-full p-2.5 rounded border border-[#B8913F]/50 bg-[#F5EFE0] dark:bg-[#15100C]"
                required
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={blBusy}
                onClick={() => setBlacklistOpen(false)}
                className="px-4 py-2 rounded border border-[#B8913F]/45 text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={blBusy}
                className="px-4 py-2 rounded bg-[#7A1F2B] text-[#F5EFE0] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                {blBusy ? 'Applying...' : 'Confirm Blacklist'}
              </button>
            </div>
          </form>
        </div>
      )}
    </DashboardLayout>
  );
}
