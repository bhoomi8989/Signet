import React, { useCallback, useEffect, useState } from 'react';
import { Lock, Search, Send, ShieldCheck } from 'lucide-react';
import toast from 'react-hot-toast';
import { DashboardLayout } from '../../components/DashboardLayout.tsx';
import { EmptyState } from '../../components/EmptyState.tsx';
import { OfferLifecycleLabel, VerificationStamp } from '../../components/StatusStamp.tsx';
import { api } from '../../services/api.ts';
import { CandidateOtherOfferResult, ConsentRequestItem } from '../../types/index.ts';
import { formatDate, formatExactCurrency, getErrorMessage } from '../../utils/format.ts';

export function HRCheckCandidatePage() {
  const [query, setQuery] = useState('candidate@demo.com');
  const [searching, setSearching] = useState(false);
  const [searchedEmail, setSearchedEmail] = useState<string | null>(null);
  const [results, setResults] = useState<CandidateOtherOfferResult[]>([]);
  const [sentRequests, setSentRequests] = useState<ConsentRequestItem[]>([]);

  // Request Consent Modal
  const [requestOfferId, setRequestOfferId] = useState<string | null>(null);
  const [reqScopes, setReqScopes] = useState<string[]>([
    'basic_verification',
    'compensation_details',
  ]);
  const [reqReason, setReqReason] = useState(
    'Verifying competing offer compensation for matching package review'
  );
  const [submittingReq, setSubmittingReq] = useState(false);

  const loadSentRequests = useCallback(async () => {
    try {
      const res = await api.listConsentRequests();
      setSentRequests(res.requests || []);
    } catch {
      // Quiet fallback
    }
  }, []);

  useEffect(() => {
    loadSentRequests();
  }, [loadSentRequests]);

  const handleSearch = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleaned = query.trim();
    if (!cleaned) {
      toast.error('Enter a candidate email or Offer ID.');
      return;
    }
    setSearching(true);
    try {
      const [checkRes] = await Promise.all([
        api.checkCandidateOtherOffers(cleaned),
        loadSentRequests(),
      ]);
      setSearchedEmail(checkRes.candidateEmail);
      setResults(checkRes.offers || []);
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Candidate lookup failed'));
    } finally {
      setSearching(false);
    }
  };

  const toggleScope = (scope: string) => {
    setReqScopes((prev) =>
      prev.includes(scope) ? prev.filter((s) => s !== scope) : [...prev, scope]
    );
  };

  const handleSendConsentRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!requestOfferId) return;
    if (reqScopes.length === 0) {
      toast.error('Select at least one permission scope.');
      return;
    }
    if (reqReason.trim().length < 3) {
      toast.error('Provide a short reason for requesting access.');
      return;
    }

    setSubmittingReq(true);
    try {
      await api.requestConsent({
        offerId: requestOfferId,
        requestedScope: reqScopes,
        reason: reqReason.trim(),
      });
      toast.success(`Consent request sent for ${requestOfferId}`);
      setRequestOfferId(null);
      await loadSentRequests();
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Could not send consent request'));
    } finally {
      setSubmittingReq(false);
    }
  };

  const getLatestRequestForOffer = (offerId: string) =>
    sentRequests.find((r) => r.offerId?.offerId === offerId);

  return (
    <DashboardLayout
      pageTitle="Check Candidate's Other Offers"
      pageSubtitle="Consent-gated inspection of competing verified offers with live request tracking"
    >
      <div className="space-y-6">
        <form onSubmit={handleSearch} className="notary-card p-5 flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#8E6C27] dark:text-[#D4AF63] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by candidate email (e.g. candidate@demo.com) or Offer ID"
              aria-label="Candidate email or Offer ID"
              className="w-full pl-10 pr-4 py-2.5 rounded border border-[#B8913F]/50 bg-[#F5EFE0] dark:bg-[#15100C] text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={searching}
            className="px-5 py-2.5 rounded bg-[#7A1F2B] hover:bg-[#621822] text-[#F5EFE0] text-sm font-medium cursor-pointer disabled:opacity-60"
          >
            {searching ? 'Checking Consent...' : 'Check Candidate Offers'}
          </button>
        </form>

        {searchedEmail && (
          <div className="space-y-4">
            <p className="text-sm text-[#4B5568] dark:text-[#C7B99E]">
              Showing {results.length} offer record(s) for{' '}
              <span className="font-semibold text-[#1B2A41] dark:text-[#F5EFE0]">
                {searchedEmail}
              </span>
            </p>

            {results.length === 0 ? (
              <EmptyState
                title="No offer records found"
                description="No offers are associated with this candidate identifier."
              />
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {results.map((off) => {
                  const latestReq = getLatestRequestForOffer(off.offerId);
                  return (
                    <div key={off.offerId} className="notary-card p-5 space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="font-stamp text-xs text-[#8E6C27] dark:text-[#D4AF63]">
                            {off.offerId} {off.sameCompany ? '· Your Company' : ''}
                          </p>
                          {off.hasConsent ? (
                            <>
                              <h3 className="font-display text-lg font-bold">
                                {off.companyName}
                              </h3>
                              <p className="text-xs text-[#4B5568] dark:text-[#C7B99E]">
                                {off.role}
                              </p>
                            </>
                          ) : (
                            <h3 className="font-display text-lg font-bold flex items-center gap-2 mt-1">
                              <Lock className="w-4 h-4 text-[#7A1F2B] dark:text-[#E26D7B]" />
                              {off.message || 'Candidate has not shared this'}
                            </h3>
                          )}
                        </div>
                        {off.status && <VerificationStamp status={off.status} />}
                      </div>

                      {off.hasConsent && (
                        <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[#B8913F]/25 text-xs">
                          <div>
                            <span className="text-[#4B5568] dark:text-[#C7B99E] block">CTC</span>
                            <span className="font-semibold tabular-nums">
                              {off.compensationRedacted
                                ? 'Redacted'
                                : formatExactCurrency(off.ctc, 'INR')}
                            </span>
                          </div>
                          <div>
                            <span className="text-[#4B5568] dark:text-[#C7B99E] block">Fixed</span>
                            <span className="font-semibold tabular-nums">
                              {off.compensationRedacted
                                ? 'Redacted'
                                : formatExactCurrency(off.fixedPay, 'INR')}
                            </span>
                          </div>
                          <div>
                            <span className="text-[#4B5568] dark:text-[#C7B99E] block">Decision</span>
                            {off.candidateStatus ? (
                              <OfferLifecycleLabel status={off.candidateStatus} />
                            ) : (
                              '—'
                            )}
                          </div>
                        </div>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#B8913F]/20 text-xs">
                        {latestReq ? (
                          <span className="font-stamp uppercase text-[11px] text-[#8E6C27] dark:text-[#D4AF63]">
                            Request Status: {latestReq.status} ({formatDate(latestReq.createdAt)})
                          </span>
                        ) : (
                          <span className="text-[#4B5568] dark:text-[#C7B99E]">
                            {off.hasConsent && !off.compensationRedacted
                              ? 'Full compensation shared'
                              : 'Protected by candidate consent'}
                          </span>
                        )}

                        {off.canRequestConsent && (
                          <button
                            type="button"
                            onClick={() => setRequestOfferId(off.offerId)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#7A1F2B] hover:bg-[#621822] text-[#F5EFE0] text-xs font-medium cursor-pointer"
                          >
                            <Send className="w-3.5 h-3.5" />
                            Request Consent
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Sent Consent Requests Log */}
        <div className="notary-card p-6 space-y-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#4F6F52] dark:text-[#8DC092]" />
            <h2 className="font-display text-xl font-bold">
              Sent Consent Requests ({sentRequests.length})
            </h2>
          </div>

          {sentRequests.length === 0 ? (
            <p className="text-xs text-[#4B5568] dark:text-[#C7B99E]">
              You have not sent any consent requests yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#B8913F]/30 font-stamp uppercase text-[#8E6C27] dark:text-[#D4AF63]">
                  <tr>
                    <th className="py-2.5 px-3">Offer ID</th>
                    <th className="py-2.5 px-3">Requested Scope</th>
                    <th className="py-2.5 px-3">Reason</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#B8913F]/20">
                  {sentRequests.map((req) => (
                    <tr key={req._id}>
                      <td className="py-2.5 px-3 font-stamp">
                        {req.offerId?.offerId || '—'}
                      </td>
                      <td className="py-2.5 px-3">{req.requestedScope.join(', ')}</td>
                      <td className="py-2.5 px-3 max-w-xs truncate">{req.reason}</td>
                      <td className="py-2.5 px-3 font-stamp uppercase">
                        <span
                          className={
                            req.status === 'approved'
                              ? 'text-[#4F6F52] dark:text-[#8DC092]'
                              : req.status === 'rejected'
                              ? 'text-[#7A1F2B] dark:text-[#E26D7B]'
                              : 'text-[#8E6C27] dark:text-[#D4AF63]'
                          }
                        >
                          {req.status}
                        </span>
                      </td>
                      <td className="py-2.5 px-3">{formatDate(req.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Request Consent Modal */}
      {requestOfferId && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#15100C]/65"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSendConsentRequest}
            className="notary-card w-full max-w-md p-6 space-y-4"
          >
            <h3 className="font-display text-xl font-bold">
              Request Consent for {requestOfferId}
            </h3>
            <p className="text-xs text-[#4B5568] dark:text-[#C7B99E]">
              The candidate will receive a real-time notification and may approve or deny access.
            </p>

            <div className="space-y-1.5">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#4B5568] dark:text-[#C7B99E] block">
                Requested Scope
              </span>
              {[
                { id: 'basic_verification', label: 'Basic Verification (Company & Role)' },
                { id: 'compensation_details', label: 'Verified Compensation (CTC / Fixed / Var)' },
                { id: 'document_download', label: 'Sealed Offer PDF Download' },
              ].map((sc) => (
                <label key={sc.id} className="flex items-center gap-2 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={reqScopes.includes(sc.id)}
                    onChange={() => toggleScope(sc.id)}
                  />
                  <span>{sc.label}</span>
                </label>
              ))}
            </div>

            <div className="space-y-1">
              <label htmlFor="consent-reason" className="text-xs font-semibold uppercase tracking-wider text-[#4B5568] dark:text-[#C7B99E] block">
                Purpose / Justification
              </label>
              <textarea
                id="consent-reason"
                rows={3}
                value={reqReason}
                onChange={(e) => setReqReason(e.target.value)}
                className="w-full p-2.5 rounded border border-[#B8913F]/50 bg-[#F5EFE0] dark:bg-[#15100C] text-xs"
                required
              />
            </div>

            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={submittingReq}
                onClick={() => setRequestOfferId(null)}
                className="px-4 py-2 rounded border border-[#B8913F]/45 text-xs font-medium cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingReq}
                className="px-4 py-2 rounded bg-[#7A1F2B] text-[#F5EFE0] text-xs font-medium cursor-pointer disabled:opacity-60"
              >
                {submittingReq ? 'Sending...' : 'Send Request'}
              </button>
            </div>
          </form>
        </div>
      )}
    </DashboardLayout>
  );
}
