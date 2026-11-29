import React, { useState } from 'react';
import { motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  CopyCheck,
  Loader2,
  ScanText,
  ShieldAlert,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { Link } from 'react-router-dom';
import { DashboardLayout } from '../../components/DashboardLayout.tsx';
import { FileDropzone } from '../../components/FileDropzone.tsx';
import { CornerFlourishes } from '../../components/SignetLogo.tsx';
import { VerificationStamp } from '../../components/StatusStamp.tsx';
import { useAuth } from '../../context/AuthContext.tsx';
import { ApiError, api } from '../../services/api.ts';
import { DuplicateFlag, OfferRecord } from '../../types/index.ts';
import { getErrorMessage, getRiskMeta } from '../../utils/format.ts';

function defaultDatePlusDays(days: number): string {
  const d = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  return d.toISOString().slice(0, 10);
}

export function CandidateUploadOfferPage() {
  const { user } = useAuth();

  const [file, setFile] = useState<File | null>(null);
  const [ocrRunning, setOcrRunning] = useState(false);
  const [ocrMeta, setOcrMeta] = useState<{
    engine: string;
    confidence: number;
    rawTextSnippet: string;
    sha256Hash: string;
  } | null>(null);

  const [companyName, setCompanyName] = useState('');
  const [role, setRole] = useState('');
  const [employmentType, setEmploymentType] = useState<'Full-Time' | 'Internship' | 'PPO' | 'Contract'>('Full-Time');
  const [location, setLocation] = useState('');
  const [ctc, setCtc] = useState('');
  const [fixedPay, setFixedPay] = useState('');
  const [variablePay, setVariablePay] = useState('0');
  const [joiningBonus, setJoiningBonus] = useState('0');
  const [joiningDate, setJoiningDate] = useState(defaultDatePlusDays(60));
  const [validUntil, setValidUntil] = useState(defaultDatePlusDays(90));
  const [senderEmail, setSenderEmail] = useState('');
  const [requestedOfferId, setRequestedOfferId] = useState('');

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [duplicateAlert, setDuplicateAlert] = useState<{
    message: string;
    records: DuplicateFlag[];
  } | null>(null);
  const [submittedOffer, setSubmittedOffer] = useState<OfferRecord | null>(null);

  const handleFilePicked = async (picked: File | null) => {
    setFile(picked);
    setDuplicateAlert(null);
    setSubmittedOffer(null);
    if (!picked) {
      setOcrMeta(null);
      return;
    }

    setOcrRunning(true);
    try {
      const res = await api.ocrPrefill(picked);
      const p = res.prefill;
      if (p.company) setCompanyName(p.company);
      if (p.role) setRole(p.role);
      if (p.ctc !== null && p.ctc !== undefined) setCtc(String(p.ctc));
      if (p.fixedPay !== null && p.fixedPay !== undefined) setFixedPay(String(p.fixedPay));
      if (p.variablePay !== null && p.variablePay !== undefined) setVariablePay(String(p.variablePay));
      if (p.joiningDate) {
        const parsed = new Date(p.joiningDate);
        if (!Number.isNaN(parsed.getTime())) {
          setJoiningDate(parsed.toISOString().slice(0, 10));
        }
      }
      if (p.offerIdFound) setRequestedOfferId(p.offerIdFound);

      setOcrMeta({
        engine: p.engine || 'tesseract',
        confidence: p.confidence ?? 0,
        rawTextSnippet: p.rawTextSnippet || '',
        sha256Hash: p.sha256Hash || '',
      });
      toast.success('OCR pre-filled offer fields — please verify values before submitting');
    } catch (err: unknown) {
      toast.error(
        getErrorMessage(err, 'OCR pre-fill could not read document; please fill manually')
      );
    } finally {
      setOcrRunning(false);
    }
  };

  const validate = () => {
    const next: Record<string, string> = {};
    if (!file) next.file = 'Please attach the offer letter PDF or image.';
    if (companyName.trim().length < 2) next.companyName = 'Company name is required.';
    if (role.trim().length < 2) next.role = 'Role title is required.';
    const ctcNum = Number(ctc);
    const fixedNum = Number(fixedPay);
    const varNum = Number(variablePay || 0);
    if (!ctc || Number.isNaN(ctcNum) || ctcNum <= 0) next.ctc = 'Enter a valid annual CTC.';
    if (!fixedPay || Number.isNaN(fixedNum) || fixedNum < 0) next.fixedPay = 'Enter valid fixed pay.';
    if (!Number.isNaN(ctcNum) && !Number.isNaN(fixedNum) && fixedNum > ctcNum) {
      next.fixedPay = 'Fixed pay cannot exceed total CTC.';
    }
    if (Number.isNaN(varNum) || varNum < 0) next.variablePay = 'Variable pay cannot be negative.';
    if (!joiningDate) next.joiningDate = 'Joining date is required.';
    if (!validUntil) next.validUntil = 'Offer validity date is required.';
    if (senderEmail.trim() && !/^\S+@\S+\.\S+$/.test(senderEmail.trim())) {
      next.senderEmail = 'Enter a valid HR sender email address.';
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate() || !file || !user) return;

    setSubmitting(true);
    setDuplicateAlert(null);
    try {
      const fd = new FormData();
      fd.append('document', file);
      fd.append('candidateEmail', user.email);
      fd.append('candidateName', user.name);
      fd.append('companyName', companyName.trim());
      fd.append('role', role.trim());
      fd.append('employmentType', employmentType);
      if (location.trim()) fd.append('location', location.trim());
      fd.append('ctc', String(Number(ctc)));
      fd.append('fixedPay', String(Number(fixedPay)));
      fd.append('variablePay', String(Number(variablePay || 0)));
      fd.append('joiningBonus', String(Number(joiningBonus || 0)));
      fd.append('currency', 'INR');
      fd.append('joiningDate', joiningDate);
      fd.append('validUntil', validUntil);
      if (senderEmail.trim()) fd.append('senderEmail', senderEmail.trim());
      if (requestedOfferId.trim()) fd.append('requestedOfferId', requestedOfferId.trim().toUpperCase());

      const res = await api.submitOffer(fd);
      setSubmittedOffer(res.offer);
      toast.success(`Offer ${res.offer.offerId} encrypted & scored!`);
    } catch (err: unknown) {
      if (err instanceof ApiError && err.code === 'DUPLICATE_OFFER') {
        const details = err.details as { matchingRecords?: DuplicateFlag[] } | undefined;
        setDuplicateAlert({
          message: err.message,
          records: details?.matchingRecords || [],
        });
        toast.error('Duplicate offer detected and blocked');
      } else {
        toast.error(getErrorMessage(err, 'Offer submission failed'));
      }
    } finally {
      setSubmitting(false);
    }
  };

  const riskMeta = submittedOffer ? getRiskMeta(submittedOffer.fraudRiskScore) : null;

  return (
    <DashboardLayout
      pageTitle="Upload & Verify Offer Letter"
      pageSubtitle="OCR auto-fill, SHA-256 duplicate checks, and automated fraud scoring"
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 space-y-5">
          {duplicateAlert && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              role="alert"
              className="notary-card p-5 border-[#7A1F2B]/65 bg-[#7A1F2B]/8 space-y-3"
            >
              <div className="flex items-start gap-3 text-[#7A1F2B] dark:text-[#E26D7B]">
                <CopyCheck className="w-5 h-5 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="font-stamp text-xs uppercase tracking-wider font-bold">
                    Duplicate Offer Detected
                  </p>
                  <p className="text-sm leading-relaxed">{duplicateAlert.message}</p>
                </div>
              </div>
              {duplicateAlert.records.length > 0 && (
                <div className="space-y-2 pt-2 border-t border-[#7A1F2B]/25">
                  <p className="text-xs font-semibold">Matching Ledger Records:</p>
                  {duplicateAlert.records.map((rec, idx) => (
                    <div
                      key={`${rec.matchedOfferId}-${idx}`}
                      className="p-3 rounded border border-[#7A1F2B]/30 bg-[#FBF7EC] dark:bg-[#15100C] text-xs space-y-0.5"
                    >
                      <p className="font-stamp font-bold">
                        {rec.matchedOfferId} · {rec.type.replace(/_/g, ' ')} ({rec.similarityScore}% match)
                      </p>
                      <p className="text-[#4B5568] dark:text-[#C7B99E]">{rec.details}</p>
                    </div>
                  ))}
                </div>
              )}
            </motion.div>
          )}

          <form onSubmit={handleSubmit} noValidate className="notary-card p-6 space-y-5">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold uppercase tracking-wider text-[#4B5568] dark:text-[#C7B99E]">
                  1. Attach Official Offer Document
                </label>
                {ocrRunning && (
                  <span className="inline-flex items-center gap-1.5 text-xs text-[#7A1F2B] dark:text-[#D4AF63]">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Running OCR extraction...
                  </span>
                )}
              </div>
              <FileDropzone file={file} onFileSelect={handleFilePicked} />
              {errors.file && (
                <p className="text-xs text-[#7A1F2B] dark:text-[#E26D7B]">{errors.file}</p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label htmlFor="up-company" className="block text-xs font-semibold uppercase tracking-wider text-[#4B5568] dark:text-[#C7B99E]">
                  Company Name
                </label>
                <input
                  id="up-company"
                  type="text"
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  placeholder="Apex Cloud Systems"
                  className="w-full px-3.5 py-2 rounded border border-[#B8913F]/50 bg-[#F5EFE0] dark:bg-[#15100C] text-sm"
                />
                {errors.companyName && (
                  <p className="text-xs text-[#7A1F2B] dark:text-[#E26D7B]">{errors.companyName}</p>
                )}
              </div>

              <div className="space-y-1">
                <label htmlFor="up-role" className="block text-xs font-semibold uppercase tracking-wider text-[#4B5568] dark:text-[#C7B99E]">
                  Role / Designation
                </label>
                <input
                  id="up-role"
                  type="text"
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  placeholder="Software Engineer"
                  className="w-full px-3.5 py-2 rounded border border-[#B8913F]/50 bg-[#F5EFE0] dark:bg-[#15100C] text-sm"
                />
                {errors.role && (
                  <p className="text-xs text-[#7A1F2B] dark:text-[#E26D7B]">{errors.role}</p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="space-y-1">
                <label htmlFor="up-ctc" className="block text-xs font-semibold uppercase tracking-wider text-[#4B5568] dark:text-[#C7B99E]">
                  Total CTC (INR)
                </label>
                <input
                  id="up-ctc"
                  type="number"
                  min={0}
                  value={ctc}
                  onChange={(e) => setCtc(e.target.value)}
                  placeholder="2200000"
                  className="w-full px-3.5 py-2 rounded border border-[#B8913F]/50 bg-[#F5EFE0] dark:bg-[#15100C] text-sm tabular-nums"
                />
                {errors.ctc && (
                  <p className="text-xs text-[#7A1F2B] dark:text-[#E26D7B]">{errors.ctc}</p>
                )}
              </div>

              <div className="space-y-1">
                <label htmlFor="up-fixed" className="block text-xs font-semibold uppercase tracking-wider text-[#4B5568] dark:text-[#C7B99E]">
                  Fixed Pay (INR)
                </label>
                <input
                  id="up-fixed"
                  type="number"
                  min={0}
                  value={fixedPay}
                  onChange={(e) => setFixedPay(e.target.value)}
                  placeholder="1760000"
                  className="w-full px-3.5 py-2 rounded border border-[#B8913F]/50 bg-[#F5EFE0] dark:bg-[#15100C] text-sm tabular-nums"
                />
                {errors.fixedPay && (
                  <p className="text-xs text-[#7A1F2B] dark:text-[#E26D7B]">{errors.fixedPay}</p>
                )}
              </div>

              <div className="space-y-1">
                <label htmlFor="up-var" className="block text-xs font-semibold uppercase tracking-wider text-[#4B5568] dark:text-[#C7B99E]">
                  Variable Pay (INR)
                </label>
                <input
                  id="up-var"
                  type="number"
                  min={0}
                  value={variablePay}
                  onChange={(e) => setVariablePay(e.target.value)}
                  placeholder="330000"
                  className="w-full px-3.5 py-2 rounded border border-[#B8913F]/50 bg-[#F5EFE0] dark:bg-[#15100C] text-sm tabular-nums"
                />
                {errors.variablePay && (
                  <p className="text-xs text-[#7A1F2B] dark:text-[#E26D7B]">{errors.variablePay}</p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="space-y-1">
                <label htmlFor="up-bonus" className="block text-xs font-semibold uppercase tracking-wider text-[#4B5568] dark:text-[#C7B99E]">
                  Joining Bonus
                </label>
                <input
                  id="up-bonus"
                  type="number"
                  min={0}
                  value={joiningBonus}
                  onChange={(e) => setJoiningBonus(e.target.value)}
                  className="w-full px-3.5 py-2 rounded border border-[#B8913F]/50 bg-[#F5EFE0] dark:bg-[#15100C] text-sm tabular-nums"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="up-type" className="block text-xs font-semibold uppercase tracking-wider text-[#4B5568] dark:text-[#C7B99E]">
                  Employment Type
                </label>
                <select
                  id="up-type"
                  value={employmentType}
                  onChange={(e) =>
                    setEmploymentType(e.target.value as OfferRecord['employmentType'])
                  }
                  className="w-full px-3.5 py-2 rounded border border-[#B8913F]/50 bg-[#F5EFE0] dark:bg-[#15100C] text-sm"
                >
                  <option value="Full-Time">Full-Time</option>
                  <option value="Internship">Internship</option>
                  <option value="PPO">PPO</option>
                  <option value="Contract">Contract</option>
                </select>
              </div>

              <div className="space-y-1">
                <label htmlFor="up-loc" className="block text-xs font-semibold uppercase tracking-wider text-[#4B5568] dark:text-[#C7B99E]">
                  Location
                </label>
                <input
                  id="up-loc"
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="Bengaluru"
                  className="w-full px-3.5 py-2 rounded border border-[#B8913F]/50 bg-[#F5EFE0] dark:bg-[#15100C] text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label htmlFor="up-jdate" className="block text-xs font-semibold uppercase tracking-wider text-[#4B5568] dark:text-[#C7B99E]">
                  Joining Date
                </label>
                <input
                  id="up-jdate"
                  type="date"
                  value={joiningDate}
                  onChange={(e) => setJoiningDate(e.target.value)}
                  className="w-full px-3.5 py-2 rounded border border-[#B8913F]/50 bg-[#F5EFE0] dark:bg-[#15100C] text-sm"
                />
                {errors.joiningDate && (
                  <p className="text-xs text-[#7A1F2B] dark:text-[#E26D7B]">{errors.joiningDate}</p>
                )}
              </div>

              <div className="space-y-1">
                <label htmlFor="up-valid" className="block text-xs font-semibold uppercase tracking-wider text-[#4B5568] dark:text-[#C7B99E]">
                  Offer Valid Until
                </label>
                <input
                  id="up-valid"
                  type="date"
                  value={validUntil}
                  onChange={(e) => setValidUntil(e.target.value)}
                  className="w-full px-3.5 py-2 rounded border border-[#B8913F]/50 bg-[#F5EFE0] dark:bg-[#15100C] text-sm"
                />
                {errors.validUntil && (
                  <p className="text-xs text-[#7A1F2B] dark:text-[#E26D7B]">{errors.validUntil}</p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label htmlFor="up-sender" className="block text-xs font-semibold uppercase tracking-wider text-[#4B5568] dark:text-[#C7B99E]">
                  Sender HR Email (Optional)
                </label>
                <input
                  id="up-sender"
                  type="email"
                  value={senderEmail}
                  onChange={(e) => setSenderEmail(e.target.value)}
                  placeholder="recruiter@company.com"
                  className="w-full px-3.5 py-2 rounded border border-[#B8913F]/50 bg-[#F5EFE0] dark:bg-[#15100C] text-sm"
                />
                {errors.senderEmail && (
                  <p className="text-xs text-[#7A1F2B] dark:text-[#E26D7B]">{errors.senderEmail}</p>
                )}
              </div>

              <div className="space-y-1">
                <label htmlFor="up-reqid" className="block text-xs font-semibold uppercase tracking-wider text-[#4B5568] dark:text-[#C7B99E]">
                  Offer Ref ID on Letter (Optional)
                </label>
                <input
                  id="up-reqid"
                  type="text"
                  value={requestedOfferId}
                  onChange={(e) => setRequestedOfferId(e.target.value)}
                  placeholder="SG-2026-..."
                  className="w-full px-3.5 py-2 rounded border border-[#B8913F]/50 bg-[#F5EFE0] dark:bg-[#15100C] font-stamp text-sm"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting || ocrRunning}
              className="w-full py-2.5 px-5 rounded bg-[#7A1F2B] hover:bg-[#621822] text-[#F5EFE0] text-sm font-medium transition-colors cursor-pointer disabled:opacity-60"
            >
              {submitting ? 'Encrypting & Scoring Offer...' : 'Submit Offer for Verification'}
            </button>
          </form>
        </div>

        {/* Right Column: OCR Preview & Fraud Risk Report */}
        <div className="lg:col-span-5 space-y-5">
          {ocrMeta && (
            <div className="notary-card p-5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 font-stamp text-xs uppercase tracking-wider text-[#8E6C27] dark:text-[#D4AF63]">
                  <ScanText className="w-4 h-4" />
                  OCR Inspection
                </span>
                <span className="text-xs font-semibold tabular-nums">
                  {Math.round(ocrMeta.confidence)}% confidence
                </span>
              </div>
              <p className="text-xs text-[#4B5568] dark:text-[#C7B99E]">
                Engine: {ocrMeta.engine} · SHA-256: {ocrMeta.sha256Hash.slice(0, 18)}...
              </p>
              {ocrMeta.rawTextSnippet && (
                <pre className="p-3 rounded border border-[#B8913F]/30 bg-[#F5EFE0] dark:bg-[#15100C] text-[11px] whitespace-pre-wrap max-h-40 overflow-y-auto text-[#4B5568] dark:text-[#C7B99E]">
                  {ocrMeta.rawTextSnippet}
                </pre>
              )}
            </div>
          )}

          {submittedOffer && riskMeta ? (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="relative notary-card p-6 space-y-4"
            >
              <CornerFlourishes />
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="inline-flex items-center gap-1 text-xs font-stamp text-[#4F6F52] dark:text-[#8DC092]">
                    <CheckCircle2 className="w-4 h-4" />
                    Encrypted & Recorded
                  </span>
                  <h2 className="font-display text-xl font-bold mt-1">
                    {submittedOffer.offerId}
                  </h2>
                </div>
                <VerificationStamp status={submittedOffer.status} animate />
              </div>

              <div className="space-y-2 pt-2 border-t border-[#B8913F]/25">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold flex items-center gap-1.5">
                    <ShieldAlert className="w-4 h-4 text-[#8E6C27] dark:text-[#D4AF63]" />
                    Fraud Risk Score
                  </span>
                  <span className={`font-stamp font-bold tabular-nums ${riskMeta.textClass}`}>
                    {submittedOffer.fraudRiskScore} / 100 · {riskMeta.label}
                  </span>
                </div>
                <div className="w-full h-2.5 rounded-full bg-[#ECE3CE] dark:bg-[#292019] overflow-hidden">
                  <div
                    className={`h-full transition-all ${riskMeta.barClass}`}
                    style={{ width: `${Math.max(4, submittedOffer.fraudRiskScore)}%` }}
                  />
                </div>
                <p className="text-xs text-[#4B5568] dark:text-[#C7B99E]">
                  {riskMeta.description}
                </p>
              </div>

              {submittedOffer.fraudReasons && submittedOffer.fraudReasons.length > 0 && (
                <div className="space-y-2 pt-2">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#4B5568] dark:text-[#C7B99E]">
                    Risk Breakdown
                  </p>
                  {submittedOffer.fraudReasons.map((r, i) => (
                    <div
                      key={`${r.code}-${i}`}
                      className="p-2.5 rounded border border-[#B8913F]/30 bg-[#F5EFE0] dark:bg-[#15100C] text-xs space-y-0.5"
                    >
                      <div className="flex items-center justify-between font-semibold">
                        <span>{r.label}</span>
                        <span className="font-stamp text-[#7A1F2B] dark:text-[#D4AF63]">
                          +{r.weight} pts
                        </span>
                      </div>
                      <p className="text-[#4B5568] dark:text-[#C7B99E]">{r.detail}</p>
                    </div>
                  ))}
                </div>
              )}

              <Link
                to={`/candidate/offers/${encodeURIComponent(submittedOffer.offerId)}`}
                className="inline-flex items-center justify-center gap-2 w-full py-2.5 px-4 rounded bg-[#1B2A41] dark:bg-[#D4AF63] dark:text-[#15100C] text-[#F5EFE0] text-sm font-medium"
              >
                Open Offer & Configure Consent
                <ArrowRight className="w-4 h-4" />
              </Link>
            </motion.div>
          ) : (
            <div className="notary-card p-6 space-y-3 text-sm text-[#4B5568] dark:text-[#C7B99E]">
              <div className="flex items-center gap-2 text-[#1B2A41] dark:text-[#F5EFE0] font-display font-bold text-base">
                <AlertTriangle className="w-4 h-4 text-[#B8913F]" />
                How Verification Scoring Works
              </div>
              <p className="text-xs leading-relaxed">
                1. Attached documents are encrypted at rest with AES-256-GCM and stored outside public web directories.
              </p>
              <p className="text-xs leading-relaxed">
                2. Signet checks file hashes, candidate/company/role combinations, and compensation ratios against 4 duplicate rules before saving.
              </p>
              <p className="text-xs leading-relaxed">
                3. Uploaded offers default to <span className="font-stamp">Private</span> consent until you choose to share details with recruiters.
              </p>
            </div>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}
