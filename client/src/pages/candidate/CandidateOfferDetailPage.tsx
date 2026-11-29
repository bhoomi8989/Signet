import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Download,
  Lock,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { Link, useParams } from 'react-router-dom';
import { ConfirmModal } from '../../components/ConfirmModal.tsx';
import { DashboardLayout } from '../../components/DashboardLayout.tsx';
import { CornerFlourishes, OrnamentalDivider } from '../../components/SignetLogo.tsx';
import { DashboardSkeleton } from '../../components/Skeleton.tsx';
import { OfferLifecycleLabel, VerificationStamp } from '../../components/StatusStamp.tsx';
import { api } from '../../services/api.ts';
import {
  CandidateOfferStatus,
  CompanySummary,
  ConsentGrantItem,
  LedgerBlockItem,
  OfferConsentMode,
  OfferRecord,
} from '../../types/index.ts';
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  formatExactCurrency,
  getErrorMessage,
  getRiskMeta,
} from '../../utils/format.ts';

export function CandidateOfferDetailPage() {
  const { id } = useParams();
  const [offer, setOffer] = useState<OfferRecord | null>(null);
  const [companies, setCompanies] = useState<CompanySummary[]>([]);
  const [grants, setGrants] = useState<ConsentGrantItem[]>([]);
  const [loading, setLoading] = useState(true);

  // Consent settings state
  const [mode, setMode] = useState<OfferConsentMode>('private');
  const [allowedCompanyIds, setAllowedCompanyIds] = useState<string[]>([]);
  const [visibility, setVisibility] = useState({
    existence: true,
    company: true,
    role: true,
    ctcBreakdown: false,
    documentDownload: false,
  });
  const [savingConsent, setSavingConsent] = useState(false);

  // Signature verification state
  const [sigCheck, setSigCheck] = useState<{
    signed: boolean;
    valid: boolean;
    keyId?: string;
    ledgerBlock?: Pick<LedgerBlockItem, 'index' | 'hash' | 'prevHash' | 'timestamp'> | null;
  } | null>(null);
  const [checkingSig, setCheckingSig] = useState(false);

  // Modals
  const [revokeTarget, setRevokeTarget] = useState<ConsentGrantItem | null>(null);
  const [statusModal, setStatusModal] = useState<CandidateOfferStatus | null>(null);
  const [modalBusy, setModalBusy] = useState(false);

  const loadDetail = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      const [offerRes, compRes, grantsRes] = await Promise.all([
        api.getOfferById(id),
        api.listCompanies(),
        api.listConsentGrants(),
      ]);
      const o: OfferRecord = offerRes.offer;
      setOffer(o);
      setCompanies((compRes.companies || []).filter((c: CompanySummary) => !c.isBlacklisted));
      setGrants(
        (grantsRes.grants || []).filter(
          (g: ConsentGrantItem) => g.status === 'active' && g.offerId?.offerId === o.offerId
        )
      );

      if (o.consentSettings) {
        setMode(o.consentSettings.mode || 'private');
        setAllowedCompanyIds((o.consentSettings.allowedCompanyIds || []).map(String));
        setVisibility({
          existence: o.consentSettings.visibility?.existence ?? true,
          company: o.consentSettings.visibility?.company ?? true,
          role: o.consentSettings.visibility?.role ?? true,
          ctcBreakdown: Boolean(o.consentSettings.visibility?.ctcBreakdown),
          documentDownload: Boolean(o.consentSettings.visibility?.documentDownload),
        });
      }
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Could not load offer details'));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  const handleSaveConsent = async () => {
    if (!offer) return;
    if (mode === 'specific_company' && allowedCompanyIds.length === 0) {
      toast.error('Select at least one company when using Specific Company mode.');
      return;
    }
    setSavingConsent(true);
    try {
      const res = await api.updateOfferConsentSettings(offer.offerId, {
        mode,
        allowedCompanyIds: mode === 'specific_company' ? allowedCompanyIds : [],
        visibility,
      });
      setOffer((prev) => (prev ? { ...prev, consentSettings: res.consentSettings } : prev));
      toast.success('Per-offer consent settings saved');
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Failed to save consent settings'));
    } finally {
      setSavingConsent(false);
    }
  };

  const handleRevokeGrant = async () => {
    if (!revokeTarget) return;
    setModalBusy(true);
    try {
      await api.revokeConsentGrant(revokeTarget._id);
      setGrants((prev) => prev.filter((g) => g._id !== revokeTarget._id));
      toast.success('Consent grant revoked immediately');
      setRevokeTarget(null);
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Failed to revoke consent'));
    } finally {
      setModalBusy(false);
    }
  };

  const handleStatusUpdate = async (next: CandidateOfferStatus) => {
    if (!offer) return;
    setModalBusy(true);
    try {
      const res = await api.updateCandidateOfferStatus(offer.offerId, next);
      setOffer(res.offer);
      toast.success(`Offer status updated to ${next}`);
      setStatusModal(null);
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Could not update status'));
    } finally {
      setModalBusy(false);
    }
  };

  const handleVerifySignature = async () => {
    if (!offer) return;
    setCheckingSig(true);
    try {
      const res = await api.verifyOfferSignature(offer.offerId);
      setSigCheck(res);
      toast.success(
        res.valid ? 'RSA signature & SHA-256 document hash verified' : 'Offer is not RSA-signed yet'
      );
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Signature check failed'));
    } finally {
      setCheckingSig(false);
    }
  };

  const handleDownloadPdf = async () => {
    if (!offer) return;
    try {
      await api.downloadOfferDocument(offer.offerId);
      toast.success('Encrypted offer document decrypted and downloaded');
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Document download failed'));
    }
  };

  const toggleCompany = (cid: string) => {
    setAllowedCompanyIds((prev) =>
      prev.includes(cid) ? prev.filter((idVal) => idVal !== cid) : [...prev, cid]
    );
  };

  const riskMeta = offer ? getRiskMeta(offer.fraudRiskScore) : null;
  const canDecide = offer && offer.status !== 'Rejected' && offer.status !== 'Expired';

  return (
    <DashboardLayout
      pageTitle={offer ? `Offer ${offer.offerId}` : 'Offer Certificate'}
      pageSubtitle={offer ? `${offer.companyName} — ${offer.role}` : 'Inspect record & manage consent'}
    >
      <div className="space-y-6">
        <Link
          to="/candidate/offers"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#7A1F2B] dark:text-[#D4AF63] hover:underline"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to My Offers
        </Link>

        {loading || !offer ? (
          <DashboardSkeleton />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left 7 Cols: Certificate, Compensation, Document & Timeline */}
            <div className="lg:col-span-7 space-y-6">
              <div className="relative notary-card p-6 sm:p-7 space-y-5">
                <CornerFlourishes />
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="space-y-1">
                    <p className="font-stamp text-xs text-[#8E6C27] dark:text-[#D4AF63]">
                      {offer.offerId} · {offer.source === 'hr_issued' ? 'Official HR Issuance' : 'Candidate Uploaded'}
                    </p>
                    <h2 className="font-display text-2xl font-bold">{offer.companyName}</h2>
                    <p className="text-base text-[#4B5568] dark:text-[#C7B99E]">
                      {offer.role} · {offer.employmentType} · {offer.location || 'Remote / India'}
                    </p>
                  </div>
                  <VerificationStamp status={offer.status} size="lg" animate />
                </div>

                <OrnamentalDivider label="Compensation Schedule" />

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
                  <div>
                    <span className="text-[#4B5568] dark:text-[#C7B99E] block">Total CTC</span>
                    <span className="font-display text-lg font-bold tabular-nums">
                      {formatCurrency(offer.ctc, offer.currency)}
                    </span>
                    <span className="block text-[11px] text-[#4B5568] dark:text-[#C7B99E] tabular-nums">
                      {formatExactCurrency(offer.ctc, offer.currency)}
                    </span>
                  </div>
                  <div>
                    <span className="text-[#4B5568] dark:text-[#C7B99E] block">Fixed Pay</span>
                    <span className="font-semibold text-sm tabular-nums">
                      {formatCurrency(offer.fixedPay, offer.currency)}
                    </span>
                  </div>
                  <div>
                    <span className="text-[#4B5568] dark:text-[#C7B99E] block">Variable Pay</span>
                    <span className="font-semibold text-sm tabular-nums">
                      {formatCurrency(offer.variablePay, offer.currency)}
                    </span>
                  </div>
                  <div>
                    <span className="text-[#4B5568] dark:text-[#C7B99E] block">Joining Bonus</span>
                    <span className="font-semibold text-sm tabular-nums">
                      {formatCurrency(offer.joiningBonus, offer.currency)}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 pt-3 border-t border-[#B8913F]/25 text-xs">
                  <div>
                    <span className="text-[#4B5568] dark:text-[#C7B99E] block">Joining Date</span>
                    <span className="font-semibold">{formatDate(offer.joiningDate)}</span>
                  </div>
                  <div>
                    <span className="text-[#4B5568] dark:text-[#C7B99E] block">Valid Until</span>
                    <span className="font-semibold">{formatDate(offer.validUntil)}</span>
                  </div>
                  <div>
                    <span className="text-[#4B5568] dark:text-[#C7B99E] block">Current Decision</span>
                    <OfferLifecycleLabel status={offer.candidateStatus} />
                  </div>
                </div>

                {/* Actions */}
                <div className="flex flex-wrap items-center gap-2.5 pt-2">
                  {offer.document?.originalName && (
                    <button
                      type="button"
                      onClick={handleDownloadPdf}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded border border-[#B8913F]/55 text-xs font-medium hover:bg-[#ECE3CE] dark:hover:bg-[#292019] cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download Sealed Document
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={checkingSig}
                    onClick={handleVerifySignature}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded border border-[#4F6F52]/55 text-xs font-medium text-[#3B573E] dark:text-[#8DC092] hover:bg-[#4F6F52]/10 cursor-pointer disabled:opacity-50"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    {checkingSig ? 'Verifying RSA...' : 'Verify RSA & Ledger Proof'}
                  </button>

                  {canDecide && offer.candidateStatus === 'Offered' && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleStatusUpdate('Accepted')}
                        className="px-3.5 py-2 rounded bg-[#4F6F52] hover:bg-[#3F5A42] text-[#F5EFE0] text-xs font-medium cursor-pointer"
                      >
                        Accept Offer
                      </button>
                      <button
                        type="button"
                        onClick={() => setStatusModal('Declined')}
                        className="px-3.5 py-2 rounded border border-[#7A1F2B]/55 text-[#7A1F2B] dark:text-[#E26D7B] text-xs font-medium cursor-pointer"
                      >
                        Decline
                      </button>
                    </>
                  )}
                  {canDecide && offer.candidateStatus === 'Accepted' && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleStatusUpdate('Joined')}
                        className="px-3.5 py-2 rounded bg-[#1B2A41] dark:bg-[#D4AF63] dark:text-[#15100C] text-[#F5EFE0] text-xs font-medium cursor-pointer"
                      >
                        Mark as Joined
                      </button>
                      <button
                        type="button"
                        onClick={() => setStatusModal('Withdrawn')}
                        className="px-3.5 py-2 rounded border border-[#7A1F2B]/55 text-[#7A1F2B] dark:text-[#E26D7B] text-xs font-medium cursor-pointer"
                      >
                        Withdraw Acceptance
                      </button>
                    </>
                  )}
                </div>

                {sigCheck && (
                  <div className="p-3.5 rounded border border-[#4F6F52]/40 bg-[#4F6F52]/10 text-xs space-y-1">
                    <p className="font-semibold inline-flex items-center gap-1.5 text-[#3B573E] dark:text-[#8DC092]">
                      <CheckCircle2 className="w-4 h-4" />
                      {sigCheck.valid
                        ? `RSA-2048 Signature Valid (Key: ${sigCheck.keyId || 'signet-root'})`
                        : 'Pending official RSA signature'}
                    </p>
                    {sigCheck.ledgerBlock && (
                      <p className="text-[#4B5568] dark:text-[#C7B99E]">
                        Ledger Block #{sigCheck.ledgerBlock.index} · {sigCheck.ledgerBlock.hash}
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* Status Timeline Stepper */}
              <div className="notary-card p-6 space-y-4">
                <h3 className="font-display text-lg font-bold">Offer Status History</h3>
                <ol className="space-y-4 border-l border-[#B8913F]/45 ml-2 pl-5">
                  {(offer.statusHistory || []).map((entry, idx) => (
                    <li key={`${entry.status}-${idx}`} className="relative">
                      <span
                        aria-hidden="true"
                        className="absolute -left-[25px] top-1 w-2.5 h-2.5 rounded-full bg-[#7A1F2B] dark:bg-[#D4AF63] ring-4 ring-[#FBF7EC] dark:ring-[#1E1712]"
                      />
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-sm">{entry.status}</span>
                        <span className="text-xs text-[#4B5568] dark:text-[#C7B99E]">
                          {formatDateTime(entry.timestamp)}
                        </span>
                      </div>
                      <p className="text-xs text-[#4B5568] dark:text-[#C7B99E] mt-0.5">
                        Updated by {entry.changedByRole.replace('_', ' ')}
                        {entry.note ? ` — ${entry.note}` : ''}
                      </p>
                    </li>
                  ))}
                </ol>
              </div>

              {/* Fraud & Authenticity Telemetry */}
              {riskMeta && (
                <div className="notary-card p-6 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-lg font-bold">Authenticity & Fraud Analysis</h3>
                    <span className={`font-stamp text-xs font-bold ${riskMeta.textClass}`}>
                      Risk {offer.fraudRiskScore}/100 · {riskMeta.label}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                    {[
                      { label: 'Hash Integrity', ok: offer.authenticityChecks?.hashMatch },
                      { label: 'OCR Consistency', ok: offer.authenticityChecks?.ocrConsistency },
                      { label: 'Metadata Check', ok: offer.authenticityChecks?.metadataCheck },
                      { label: 'Company Record', ok: offer.authenticityChecks?.companyRecordMatch },
                    ].map((chk) => (
                      <div
                        key={chk.label}
                        className="p-2.5 rounded border border-[#B8913F]/30 bg-[#F5EFE0]/70 dark:bg-[#15100C]/70"
                      >
                        <span className="block text-[11px] text-[#4B5568] dark:text-[#C7B99E]">
                          {chk.label}
                        </span>
                        <span
                          className={`font-semibold ${
                            chk.ok
                              ? 'text-[#4F6F52] dark:text-[#8DC092]'
                              : 'text-[#8E6C27] dark:text-[#D4AF63]'
                          }`}
                        >
                          {chk.ok ? 'Passed' : 'Review'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Right 5 Cols: Per-Offer Consent Control Panel */}
            <div className="lg:col-span-5 space-y-6">
              <div className="notary-card p-6 space-y-5">
                <div className="flex items-center gap-2 text-[#7A1F2B] dark:text-[#D4AF63]">
                  <Lock className="w-5 h-5" />
                  <h3 className="font-display text-xl font-bold">Consent & Privacy Vault</h3>
                </div>
                <p className="text-xs text-[#4B5568] dark:text-[#C7B99E] leading-relaxed">
                  Control what verified HR recruiters can inspect when checking your competing offers. Every view and update is recorded on the audit log.
                </p>

                {/* Consent Mode */}
                <div className="space-y-2">
                  <span className="block text-xs font-semibold uppercase tracking-wider text-[#4B5568] dark:text-[#C7B99E]">
                    Sharing Mode
                  </span>
                  <div className="space-y-2">
                    {[
                      {
                        value: 'private',
                        title: 'Private (Locked)',
                        desc: 'No HR can inspect this offer without an explicit one-off Consent Request.',
                      },
                      {
                        value: 'specific_company',
                        title: 'Specific Companies Only',
                        desc: 'Share only with selected verified companies below.',
                      },
                      {
                        value: 'all_verified_hr',
                        title: 'Allow All Verified HR',
                        desc: 'Any verified HR recruiter may inspect the enabled fields below.',
                      },
                    ].map((opt) => (
                      <label
                        key={opt.value}
                        className={`block p-3 rounded border cursor-pointer transition-colors ${
                          mode === opt.value
                            ? 'border-[#7A1F2B] bg-[#7A1F2B]/8 dark:border-[#D4AF63] dark:bg-[#D4AF63]/10'
                            : 'border-[#B8913F]/35 hover:bg-[#ECE3CE]/40 dark:hover:bg-[#292019]/40'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <input
                            type="radio"
                            name="consent-mode"
                            value={opt.value}
                            checked={mode === opt.value}
                            onChange={() => setMode(opt.value as OfferConsentMode)}
                          />
                          <span className="text-sm font-semibold">{opt.title}</span>
                        </div>
                        <p className="text-xs text-[#4B5568] dark:text-[#C7B99E] mt-1 pl-5">
                          {opt.desc}
                        </p>
                      </label>
                    ))}
                  </div>
                </div>

                {mode === 'specific_company' && (
                  <div className="space-y-2 p-3 rounded border border-[#B8913F]/40 bg-[#F5EFE0] dark:bg-[#15100C]">
                    <span className="block text-xs font-semibold">Allowed Companies</span>
                    <div className="space-y-1.5 max-h-36 overflow-y-auto">
                      {companies.map((c) => (
                        <label key={c._id} className="flex items-center gap-2 text-xs cursor-pointer">
                          <input
                            type="checkbox"
                            checked={allowedCompanyIds.includes(c._id)}
                            onChange={() => toggleCompany(c._id)}
                          />
                          <span>
                            {c.name} ({c.domain})
                          </span>
                        </label>
                      ))}
                    </div>
                  </div>
                )}

                {/* Field Visibility Toggles */}
                <div className="space-y-2">
                  <span className="block text-xs font-semibold uppercase tracking-wider text-[#4B5568] dark:text-[#C7B99E]">
                    Visible Fields
                  </span>
                  <div className="space-y-2">
                    {[
                      { key: 'existence', label: 'Offer Existence (Verified Count)' },
                      { key: 'company', label: 'Issuing Company Name' },
                      { key: 'role', label: 'Role & Designation' },
                      { key: 'ctcBreakdown', label: 'CTC, Fixed & Variable Breakdown' },
                      { key: 'documentDownload', label: 'Encrypted Letter PDF Download' },
                    ].map((field) => {
                      const k = field.key as keyof typeof visibility;
                      return (
                        <label
                          key={field.key}
                          className="flex items-center justify-between p-2.5 rounded border border-[#B8913F]/30 text-xs cursor-pointer"
                        >
                          <span>{field.label}</span>
                          <input
                            type="checkbox"
                            checked={visibility[k]}
                            disabled={mode === 'private'}
                            onChange={(e) =>
                              setVisibility((prev) => ({ ...prev, [k]: e.target.checked }))
                            }
                          />
                        </label>
                      );
                    })}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={savingConsent}
                  onClick={handleSaveConsent}
                  className="w-full py-2.5 px-4 rounded bg-[#7A1F2B] hover:bg-[#621822] text-[#F5EFE0] text-sm font-medium cursor-pointer disabled:opacity-60"
                >
                  {savingConsent ? 'Saving Consent Policy...' : 'Save Consent Settings'}
                </button>
              </div>

              {/* Active Consent Grants */}
              <div className="notary-card p-6 space-y-3">
                <h3 className="font-display text-lg font-bold">
                  Active Individual Grants ({grants.length})
                </h3>
                {grants.length === 0 ? (
                  <p className="text-xs text-[#4B5568] dark:text-[#C7B99E]">
                    No individual HR grants are currently active for this offer.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {grants.map((grant) => (
                      <div
                        key={grant._id}
                        className="p-3 rounded border border-[#B8913F]/35 bg-[#F5EFE0]/75 dark:bg-[#15100C]/75 flex items-start justify-between gap-3"
                      >
                        <div className="text-xs space-y-0.5">
                          <p className="font-semibold">
                            {grant.grantedToUserId?.name} ({grant.grantedToCompanyId?.name || 'HR'})
                          </p>
                          <p className="text-[#4B5568] dark:text-[#C7B99E]">
                            Scope: {grant.scope.join(', ')}
                          </p>
                          {grant.expiresAt && (
                            <p className="text-[11px] text-[#8E6C27] dark:text-[#D4AF63]">
                              Expires {formatDate(grant.expiresAt)}
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => setRevokeTarget(grant)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#7A1F2B]/50 text-[#7A1F2B] dark:text-[#E26D7B] text-xs font-medium hover:bg-[#7A1F2B]/10 cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-3 h-3" />
                          Revoke
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      <ConfirmModal
        open={Boolean(revokeTarget)}
        title="Revoke HR Consent Grant?"
        description={
          revokeTarget
            ? `${revokeTarget.grantedToUserId?.name || 'This recruiter'} will immediately lose access to inspect ${offer?.offerId}. This revocation is permanently logged.`
            : ''
        }
        confirmLabel="Revoke Access"
        destructive
        loading={modalBusy}
        onCancel={() => setRevokeTarget(null)}
        onConfirm={handleRevokeGrant}
      />

      <ConfirmModal
        open={Boolean(statusModal)}
        title={`Mark ${offer?.offerId || ''} as ${statusModal || ''}?`}
        description="Confirming this decision updates your official status history and notifies the issuing employer."
        confirmLabel={`Confirm ${statusModal || ''}`}
        destructive
        loading={modalBusy}
        onCancel={() => setStatusModal(null)}
        onConfirm={() => {
          if (statusModal) return handleStatusUpdate(statusModal);
          return undefined;
        }}
      />
    </DashboardLayout>
  );
}
