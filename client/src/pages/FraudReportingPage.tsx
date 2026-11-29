import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Download,
  FileUp,
  Flag,
  Send,
  ShieldAlert,
  UploadCloud,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { DashboardLayout } from '../components/DashboardLayout.tsx';
import { EmptyState } from '../components/EmptyState.tsx';
import { DashboardSkeleton } from '../components/Skeleton.tsx';
import { api } from '../services/api.ts';
import { CompanySummary, FraudCategory, FraudReportItem } from '../types/index.ts';
import { formatDateTime, getErrorMessage } from '../utils/format.ts';

const STATUS_STYLE: Record<string, string> = {
  Submitted: 'border-[#B8913F] text-[#8E6C27] dark:text-[#D4AF63] bg-[#B8913F]/10',
  'Under Review': 'border-[#1B2A41] text-[#1B2A41] dark:text-[#E7DEC8] bg-[#1B2A41]/10',
  'Evidence Requested': 'border-[#7A1F2B] text-[#7A1F2B] dark:text-[#E26D7B] bg-[#7A1F2B]/10',
  'Verified Fraud': 'border-[#7A1F2B] text-[#F5EFE0] bg-[#7A1F2B]',
  Dismissed: 'border-[#6B7280] text-[#4B5568] dark:text-[#C7B99E] bg-[#6B7280]/10',
};

export function FraudReportingPage() {
  const [reports, setReports] = useState<FraudReportItem[]>([]);
  const [companies, setCompanies] = useState<CompanySummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Report Form
  const [targetType, setTargetType] = useState<'offer' | 'hr' | 'company' | 'candidate'>('offer');
  const [offerId, setOfferId] = useState('');
  const [targetCompanyId, setTargetCompanyId] = useState('');
  const [category, setCategory] = useState<FraudCategory>('forged_document');
  const [reason, setReason] = useState('');
  const [evidenceText, setEvidenceText] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [formError, setFormError] = useState<string | null>(null);

  // Supplemental evidence modal/drawer
  const [supplementId, setSupplementId] = useState<string | null>(null);
  const [supplementText, setSupplementText] = useState('');
  const [supplementFiles, setSupplementFiles] = useState<File[]>([]);
  const [supplementBusy, setSupplementBusy] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [repRes, compRes] = await Promise.all([
        api.listFraudReports(),
        api.listCompanies(),
      ]);
      setReports(repRes.reports || []);
      setCompanies(compRes.companies || []);
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Could not load fraud reports'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (reason.trim().length < 5) {
      setFormError('Description must be at least 5 characters explaining the suspected fraud.');
      return;
    }

    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append('targetType', targetType);
      if (offerId.trim()) fd.append('offerId', offerId.trim());
      if (targetCompanyId) fd.append('targetCompanyId', targetCompanyId);
      fd.append('category', category);
      fd.append('reason', reason.trim());
      if (evidenceText.trim()) fd.append('evidence', evidenceText.trim());
      files.slice(0, 3).forEach((f) => fd.append('evidenceFiles', f));

      await api.createFraudReport(fd);
      toast.success('Fraud report filed and logged for Platform Admin review');
      setOfferId('');
      setTargetCompanyId('');
      setReason('');
      setEvidenceText('');
      setFiles([]);
      await loadData();
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Could not submit fraud report'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSupplementSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supplementId) return;
    if (supplementText.trim().length < 3) {
      toast.error('Please enter supplemental details (minimum 3 characters).');
      return;
    }
    setSupplementBusy(true);
    try {
      const fd = new FormData();
      fd.append('additionalEvidence', supplementText.trim());
      supplementFiles.slice(0, 3).forEach((f) => fd.append('evidenceFiles', f));
      await api.provideFraudEvidence(supplementId, fd);
      toast.success('Supplemental evidence submitted — report moved to Under Review');
      setSupplementId(null);
      setSupplementText('');
      setSupplementFiles([]);
      await loadData();
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Could not upload supplemental evidence'));
    } finally {
      setSupplementBusy(false);
    }
  };

  return (
    <DashboardLayout
      pageTitle="Fraud Reporting Desk"
      pageSubtitle="Submit suspected offer forgery, inflated CTC claims, or entity impersonation with encrypted evidence"
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Submit Fraud Report Form */}
        <form onSubmit={handleSubmitReport} className="lg:col-span-5 notary-card p-6 space-y-4 h-fit">
          <div className="flex items-center gap-2 border-b border-[#B8913F]/25 pb-3">
            <Flag className="w-5 h-5 text-[#7A1F2B] dark:text-[#D4AF63]" />
            <h2 className="font-display text-xl font-bold">File a Fraud Report</h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor="fr-target-type" className="block text-xs font-semibold uppercase tracking-wider text-[#4B5568] dark:text-[#C7B99E]">
                Target Entity Type
              </label>
              <select
                id="fr-target-type"
                value={targetType}
                onChange={(e) => setTargetType(e.target.value as FraudReportItem['targetType'])}
                className="w-full px-3 py-2 rounded border border-[#B8913F]/50 bg-[#F5EFE0] dark:bg-[#15100C] text-sm"
              >
                <option value="offer">Offer Letter</option>
                <option value="company">Company</option>
                <option value="hr">HR Recruiter</option>
                <option value="candidate">Candidate</option>
              </select>
            </div>

            <div className="space-y-1">
              <label htmlFor="fr-category" className="block text-xs font-semibold uppercase tracking-wider text-[#4B5568] dark:text-[#C7B99E]">
                Fraud Category
              </label>
              <select
                id="fr-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as FraudCategory)}
                className="w-full px-3 py-2 rounded border border-[#B8913F]/50 bg-[#F5EFE0] dark:bg-[#15100C] text-sm"
              >
                <option value="forged_document">Forged Document</option>
                <option value="inflated_ctc">Inflated CTC</option>
                <option value="fake_company">Fake Company</option>
                <option value="duplicate_offer">Duplicate Offer</option>
                <option value="impersonation">Impersonation</option>
                <option value="other">Other</option>
              </select>
            </div>
          </div>

          <div className="space-y-1">
            <label htmlFor="fr-offer-id" className="block text-xs font-semibold uppercase tracking-wider text-[#4B5568] dark:text-[#C7B99E]">
              Offer ID (optional, links offer dossier automatically)
            </label>
            <input
              id="fr-offer-id"
              type="text"
              value={offerId}
              onChange={(e) => setOfferId(e.target.value)}
              placeholder="e.g. SG-2026-000405"
              className="w-full px-3.5 py-2 rounded border border-[#B8913F]/50 bg-[#F5EFE0] dark:bg-[#15100C] font-stamp text-sm"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="fr-company" className="block text-xs font-semibold uppercase tracking-wider text-[#4B5568] dark:text-[#C7B99E]">
              Target Company (optional)
            </label>
            <select
              id="fr-company"
              value={targetCompanyId}
              onChange={(e) => setTargetCompanyId(e.target.value)}
              className="w-full px-3 py-2 rounded border border-[#B8913F]/50 bg-[#F5EFE0] dark:bg-[#15100C] text-sm"
            >
              <option value="">Select company (auto-linked if Offer ID provided)</option>
              {companies.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.name} ({c.domain})
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label htmlFor="fr-reason" className="block text-xs font-semibold uppercase tracking-wider text-[#4B5568] dark:text-[#C7B99E]">
              Detailed Description
            </label>
            <textarea
              id="fr-reason"
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Describe spoofed email headers, forged letterhead, mismatched CTC..."
              className="w-full p-3 rounded border border-[#B8913F]/50 bg-[#F5EFE0] dark:bg-[#15100C] text-sm"
              required
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="fr-evidence" className="block text-xs font-semibold uppercase tracking-wider text-[#4B5568] dark:text-[#C7B99E]">
              Evidence Notes / URLs (optional)
            </label>
            <textarea
              id="fr-evidence"
              rows={2}
              value={evidenceText}
              onChange={(e) => setEvidenceText(e.target.value)}
              placeholder="Email SPF/DKIM trace, ATS log reference, etc."
              className="w-full p-2.5 rounded border border-[#B8913F]/50 bg-[#F5EFE0] dark:bg-[#15100C] text-xs"
            />
          </div>

          <label className="flex flex-col items-center justify-center gap-1.5 p-4 border border-dashed border-[#B8913F]/55 rounded bg-[#F5EFE0] dark:bg-[#15100C] cursor-pointer text-center">
            <UploadCloud className="w-5 h-5 text-[#7A1F2B] dark:text-[#D4AF63]" />
            <span className="text-xs font-medium">
              {files.length > 0
                ? `${files.length} file(s): ${files.map((f) => f.name).join(', ')}`
                : 'Attach Evidence Files (PDF / PNG / JPG, up to 3)'}
            </span>
            <input
              type="file"
              accept=".pdf,.png,.jpg,.jpeg"
              multiple
              onChange={(e) => setFiles(Array.from(e.target.files || []).slice(0, 3))}
              className="sr-only"
            />
          </label>

          {formError && (
            <p role="alert" className="text-xs text-[#7A1F2B] dark:text-[#E26D7B]">
              {formError}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 px-4 rounded bg-[#7A1F2B] hover:bg-[#621822] text-[#F5EFE0] text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
          >
            <Send className="w-4 h-4" />
            {submitting ? 'Encrypting & Filing Report...' : 'Submit Fraud Report'}
          </button>
        </form>

        {/* My Reports Status Tracking */}
        <div className="lg:col-span-7 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-bold flex items-center gap-2">
              <ShieldAlert className="w-5 h-5 text-[#7A1F2B] dark:text-[#D4AF63]" />
              My Filed Reports ({reports.length})
            </h2>
          </div>

          {loading ? (
            <DashboardSkeleton />
          ) : reports.length === 0 ? (
            <EmptyState
              title="No fraud reports filed"
              description="Reports you submit appear here with real-time investigation status and admin evidence requests."
            />
          ) : (
            <div className="space-y-4">
              {reports.map((rep) => (
                <div key={rep._id} className="notary-card p-5 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="font-stamp text-[11px] uppercase text-[#8E6C27] dark:text-[#D4AF63]">
                        {rep.category.replace('_', ' ')} · Target: {rep.targetType}
                        {rep.offerId?.offerId ? ` · ${rep.offerId.offerId}` : ''}
                      </p>
                      <h3 className="font-display text-lg font-bold">
                        {rep.targetCompanyId?.name ||
                          rep.offerId?.companyName ||
                          rep.targetUserId?.name ||
                          'Reported Entity'}
                      </h3>
                      <p className="text-[11px] text-[#4B5568] dark:text-[#C7B99E]">
                        Filed {formatDateTime(rep.createdAt)}
                      </p>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded border font-stamp text-[11px] uppercase ${
                        STATUS_STYLE[rep.status] || STATUS_STYLE.Submitted
                      }`}
                    >
                      {rep.status}
                    </span>
                  </div>

                  <p className="text-sm leading-relaxed">{rep.reason}</p>

                  {rep.evidence && (
                    <div className="p-3 rounded border border-[#B8913F]/30 bg-[#F5EFE0] dark:bg-[#15100C] text-xs whitespace-pre-wrap">
                      <span className="font-stamp uppercase text-[10px] text-[#8E6C27] dark:text-[#D4AF63] block mb-1">
                        Documented Evidence
                      </span>
                      {rep.evidence}
                    </div>
                  )}

                  {rep.evidenceFiles?.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {rep.evidenceFiles.map((ef, idx) => (
                        <button
                          key={`${ef.sha256Hash}-${idx}`}
                          type="button"
                          onClick={async () => {
                            try {
                              await api.downloadFraudEvidence(rep._id, idx, ef.originalName);
                            } catch (err: unknown) {
                              toast.error(
                                getErrorMessage(err, 'Could not download evidence file')
                              );
                            }
                          }}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-[#B8913F]/45 text-xs hover:bg-[#ECE3CE] dark:hover:bg-[#292019] cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                          {ef.originalName}
                        </button>
                      ))}
                    </div>
                  )}

                  {rep.status === 'Evidence Requested' && (
                    <div className="p-3.5 rounded border border-[#7A1F2B]/55 bg-[#7A1F2B]/8 space-y-2 text-xs">
                      <p className="font-semibold text-[#7A1F2B] dark:text-[#E26D7B] inline-flex items-center gap-1.5">
                        <AlertTriangle className="w-4 h-4" />
                        Admin Requested Additional Evidence:
                      </p>
                      <p>{rep.requestedInfoMessage || 'Please provide supporting documents.'}</p>
                      <button
                        type="button"
                        onClick={() => {
                          setSupplementId(rep._id);
                          setSupplementText('');
                          setSupplementFiles([]);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#7A1F2B] text-[#F5EFE0] text-xs font-medium cursor-pointer"
                      >
                        <FileUp className="w-3.5 h-3.5" />
                        Upload Supplemental Evidence
                      </button>
                    </div>
                  )}

                  {rep.resolutionNotes && (
                    <p className="text-xs text-[#4B5568] dark:text-[#C7B99E] pt-1 border-t border-[#B8913F]/20">
                      <strong>Resolution Note:</strong> {rep.resolutionNotes}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Supplemental Evidence Modal */}
      {supplementId && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#15100C]/65"
          role="dialog"
          aria-modal="true"
        >
          <form onSubmit={handleSupplementSubmit} className="notary-card w-full max-w-md p-6 space-y-4">
            <h3 className="font-display text-xl font-bold">Submit Additional Evidence</h3>
            <textarea
              rows={3}
              value={supplementText}
              onChange={(e) => setSupplementText(e.target.value)}
              placeholder="Explain the supplemental proof..."
              className="w-full p-3 rounded border border-[#B8913F]/50 bg-[#F5EFE0] dark:bg-[#15100C] text-xs"
              required
            />
            <input
              type="file"
              accept=".pdf,.png,.jpg,.jpeg"
              multiple
              onChange={(e) =>
                setSupplementFiles(Array.from(e.target.files || []).slice(0, 3))
              }
              className="text-xs w-full"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={supplementBusy}
                onClick={() => setSupplementId(null)}
                className="px-4 py-2 rounded border border-[#B8913F]/45 text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={supplementBusy}
                className="px-4 py-2 rounded bg-[#7A1F2B] text-[#F5EFE0] text-xs font-medium cursor-pointer disabled:opacity-60"
              >
                {supplementBusy ? 'Submitting...' : 'Send Evidence'}
              </button>
            </div>
          </form>
        </div>
      )}
    </DashboardLayout>
  );
}
