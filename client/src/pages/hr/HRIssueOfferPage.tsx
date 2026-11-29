import React, { useEffect, useState } from 'react';
import { Award, CheckCircle2, Download, ShieldCheck } from 'lucide-react';
import QRCode from 'qrcode';
import toast from 'react-hot-toast';
import { DashboardLayout } from '../../components/DashboardLayout.tsx';
import {
  CornerFlourishes,
  OrnamentalDivider,
  SignetWaxSeal,
} from '../../components/SignetLogo.tsx';
import { VerificationStamp } from '../../components/StatusStamp.tsx';
import { useAuth } from '../../context/AuthContext.tsx';
import { api } from '../../services/api.ts';
import { CompanySummary, OfferRecord } from '../../types/index.ts';
import { formatDate, formatExactCurrency, getErrorMessage } from '../../utils/format.ts';

function plusDaysIso(days: number): string {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export function HRIssueOfferPage() {
  const { user } = useAuth();
  const [company, setCompany] = useState<CompanySummary | null>(null);

  const [candidateName, setCandidateName] = useState('');
  const [candidateEmail, setCandidateEmail] = useState('');
  const [role, setRole] = useState('Software Engineer');
  const [department, setDepartment] = useState('Engineering');
  const [location, setLocation] = useState('Bengaluru');
  const [employmentType, setEmploymentType] = useState<'Full-Time' | 'Internship' | 'PPO' | 'Contract'>('Full-Time');
  const [ctc, setCtc] = useState('2400000');
  const [fixedPay, setFixedPay] = useState('1920000');
  const [variablePay, setVariablePay] = useState('360000');
  const [joiningBonus, setJoiningBonus] = useState('120000');
  const [joiningDate, setJoiningDate] = useState(plusDaysIso(60));
  const [validUntil, setValidUntil] = useState(plusDaysIso(30));

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [issuedOffer, setIssuedOffer] = useState<OfferRecord | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');

  useEffect(() => {
    const cid =
      typeof user?.companyId === 'object' ? user.companyId?._id : user?.companyId;
    if (cid) {
      api
        .getCompanyById(cid)
        .then((res) => setCompany(res.company))
        .catch(() => undefined);
    }
  }, [user?.companyId]);

  const previewOfferId = issuedOffer?.offerId || 'SG-2026-PREVIEW';
  const companyLabel =
    issuedOffer?.companyName ||
    company?.name ||
    (typeof user?.companyId === 'object' ? user.companyId?.name : '') ||
    'Verified Employer';

  useEffect(() => {
    const verifyUrl = `${window.location.origin}/verify/${previewOfferId}`;
    QRCode.toDataURL(verifyUrl, {
      width: 112,
      margin: 1,
      color: { dark: '#1B2A41', light: '#FBF7EC' },
    })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(''));
  }, [previewOfferId]);

  const validate = () => {
    const next: Record<string, string> = {};
    if (candidateName.trim().length < 2) next.candidateName = 'Candidate name is required.';
    if (!/^\S+@\S+\.\S+$/.test(candidateEmail.trim())) {
      next.candidateEmail = 'Valid candidate email is required.';
    }
    if (role.trim().length < 2) next.role = 'Role is required.';
    const ctcNum = Number(ctc);
    const fixedNum = Number(fixedPay);
    if (!ctc || Number.isNaN(ctcNum) || ctcNum <= 0) next.ctc = 'Enter valid total CTC.';
    if (!fixedPay || Number.isNaN(fixedNum) || fixedNum < 0 || fixedNum > ctcNum) {
      next.fixedPay = 'Fixed pay must be between 0 and total CTC.';
    }
    if (!joiningDate) next.joiningDate = 'Joining date is required.';
    if (!validUntil) next.validUntil = 'Offer validity date is required.';
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleIssue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    setSubmitting(true);
    try {
      const res = await api.issueOfficialOffer({
        candidateName: candidateName.trim(),
        candidateEmail: candidateEmail.trim().toLowerCase(),
        role: role.trim(),
        department: department.trim() || undefined,
        location: location.trim() || undefined,
        employmentType,
        ctc: Number(ctc),
        fixedPay: Number(fixedPay),
        variablePay: Number(variablePay || 0),
        joiningBonus: Number(joiningBonus || 0),
        currency: 'INR',
        joiningDate,
        validUntil,
      });
      setIssuedOffer(res.offer);
      toast.success(
        `Official offer ${res.offer.offerId} issued with QR PDF & RSA signature!`
      );
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Could not issue offer'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DashboardLayout
      pageTitle="Issue Official Offer Letter"
      pageSubtitle="Generate a QR-embedded PDF offer sealed with RSA-2048 and anchored to the Signet ledger"
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Form */}
        <form onSubmit={handleIssue} noValidate className="lg:col-span-6 notary-card p-6 space-y-4">
          <h2 className="font-display text-xl font-bold">Candidate & Compensation Details</h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label htmlFor="iss-cname" className="block text-xs font-semibold uppercase tracking-wider text-[#4B5568] dark:text-[#C7B99E]">
                Candidate Full Name
              </label>
              <input
                id="iss-cname"
                type="text"
                value={candidateName}
                onChange={(e) => setCandidateName(e.target.value)}
                placeholder="Aarav Mehta"
                className="w-full px-3.5 py-2 rounded border border-[#B8913F]/50 bg-[#F5EFE0] dark:bg-[#15100C] text-sm"
              />
              {errors.candidateName && (
                <p className="text-xs text-[#7A1F2B] dark:text-[#E26D7B]">{errors.candidateName}</p>
              )}
            </div>

            <div className="space-y-1">
              <label htmlFor="iss-cemail" className="block text-xs font-semibold uppercase tracking-wider text-[#4B5568] dark:text-[#C7B99E]">
                Candidate Email
              </label>
              <input
                id="iss-cemail"
                type="email"
                value={candidateEmail}
                onChange={(e) => setCandidateEmail(e.target.value)}
                placeholder="candidate@campus.edu"
                className="w-full px-3.5 py-2 rounded border border-[#B8913F]/50 bg-[#F5EFE0] dark:bg-[#15100C] text-sm"
              />
              {errors.candidateEmail && (
                <p className="text-xs text-[#7A1F2B] dark:text-[#E26D7B]">{errors.candidateEmail}</p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label htmlFor="iss-role" className="block text-xs font-semibold uppercase tracking-wider text-[#4B5568] dark:text-[#C7B99E]">
                Role Title
              </label>
              <input
                id="iss-role"
                type="text"
                value={role}
                onChange={(e) => setRole(e.target.value)}
                className="w-full px-3.5 py-2 rounded border border-[#B8913F]/50 bg-[#F5EFE0] dark:bg-[#15100C] text-sm"
              />
              {errors.role && (
                <p className="text-xs text-[#7A1F2B] dark:text-[#E26D7B]">{errors.role}</p>
              )}
            </div>

            <div className="space-y-1">
              <label htmlFor="iss-dept" className="block text-xs font-semibold uppercase tracking-wider text-[#4B5568] dark:text-[#C7B99E]">
                Department
              </label>
              <input
                id="iss-dept"
                type="text"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="w-full px-3.5 py-2 rounded border border-[#B8913F]/50 bg-[#F5EFE0] dark:bg-[#15100C] text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label htmlFor="iss-loc" className="block text-xs font-semibold uppercase tracking-wider text-[#4B5568] dark:text-[#C7B99E]">
                Location
              </label>
              <input
                id="iss-loc"
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                className="w-full px-3.5 py-2 rounded border border-[#B8913F]/50 bg-[#F5EFE0] dark:bg-[#15100C] text-sm"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="iss-type" className="block text-xs font-semibold uppercase tracking-wider text-[#4B5568] dark:text-[#C7B99E]">
                Employment Type
              </label>
              <select
                id="iss-type"
                value={employmentType}
                onChange={(e) => setEmploymentType(e.target.value as OfferRecord['employmentType'])}
                className="w-full px-3.5 py-2 rounded border border-[#B8913F]/50 bg-[#F5EFE0] dark:bg-[#15100C] text-sm"
              >
                <option value="Full-Time">Full-Time</option>
                <option value="Internship">Internship</option>
                <option value="PPO">PPO</option>
                <option value="Contract">Contract</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="space-y-1">
              <label htmlFor="iss-ctc" className="block text-xs font-semibold text-[#4B5568] dark:text-[#C7B99E]">
                Total CTC
              </label>
              <input
                id="iss-ctc"
                type="number"
                value={ctc}
                onChange={(e) => setCtc(e.target.value)}
                className="w-full px-3 py-2 rounded border border-[#B8913F]/50 bg-[#F5EFE0] dark:bg-[#15100C] text-sm tabular-nums"
              />
              {errors.ctc && (
                <p className="text-[11px] text-[#7A1F2B] dark:text-[#E26D7B]">{errors.ctc}</p>
              )}
            </div>
            <div className="space-y-1">
              <label htmlFor="iss-fixed" className="block text-xs font-semibold text-[#4B5568] dark:text-[#C7B99E]">
                Fixed Pay
              </label>
              <input
                id="iss-fixed"
                type="number"
                value={fixedPay}
                onChange={(e) => setFixedPay(e.target.value)}
                className="w-full px-3 py-2 rounded border border-[#B8913F]/50 bg-[#F5EFE0] dark:bg-[#15100C] text-sm tabular-nums"
              />
              {errors.fixedPay && (
                <p className="text-[11px] text-[#7A1F2B] dark:text-[#E26D7B]">{errors.fixedPay}</p>
              )}
            </div>
            <div className="space-y-1">
              <label htmlFor="iss-var" className="block text-xs font-semibold text-[#4B5568] dark:text-[#C7B99E]">
                Variable
              </label>
              <input
                id="iss-var"
                type="number"
                value={variablePay}
                onChange={(e) => setVariablePay(e.target.value)}
                className="w-full px-3 py-2 rounded border border-[#B8913F]/50 bg-[#F5EFE0] dark:bg-[#15100C] text-sm tabular-nums"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="iss-bonus" className="block text-xs font-semibold text-[#4B5568] dark:text-[#C7B99E]">
                Bonus
              </label>
              <input
                id="iss-bonus"
                type="number"
                value={joiningBonus}
                onChange={(e) => setJoiningBonus(e.target.value)}
                className="w-full px-3 py-2 rounded border border-[#B8913F]/50 bg-[#F5EFE0] dark:bg-[#15100C] text-sm tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label htmlFor="iss-jdate" className="block text-xs font-semibold uppercase tracking-wider text-[#4B5568] dark:text-[#C7B99E]">
                Joining Date
              </label>
              <input
                id="iss-jdate"
                type="date"
                value={joiningDate}
                onChange={(e) => setJoiningDate(e.target.value)}
                className="w-full px-3.5 py-2 rounded border border-[#B8913F]/50 bg-[#F5EFE0] dark:bg-[#15100C] text-sm"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="iss-valid" className="block text-xs font-semibold uppercase tracking-wider text-[#4B5568] dark:text-[#C7B99E]">
                Valid Until
              </label>
              <input
                id="iss-valid"
                type="date"
                value={validUntil}
                onChange={(e) => setValidUntil(e.target.value)}
                className="w-full px-3.5 py-2 rounded border border-[#B8913F]/50 bg-[#F5EFE0] dark:bg-[#15100C] text-sm"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 px-5 rounded bg-[#7A1F2B] hover:bg-[#621822] text-[#F5EFE0] text-sm font-medium cursor-pointer disabled:opacity-60"
          >
            {submitting ? 'Sealing & Generating PDF...' : 'Issue & Digitally Sign Offer'}
          </button>
        </form>

        {/* Live Vintage Certificate Preview */}
        <div className="lg:col-span-6 space-y-4">
          <div className="flex items-center justify-between">
            <span className="font-stamp text-xs uppercase tracking-wider text-[#8E6C27] dark:text-[#D4AF63]">
              {issuedOffer ? 'Issued Official Certificate' : 'Live Certificate Preview'}
            </span>
            {issuedOffer && (
              <button
                type="button"
                onClick={() => api.downloadOfferDocument(issuedOffer.offerId)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded bg-[#1B2A41] dark:bg-[#D4AF63] dark:text-[#15100C] text-[#F5EFE0] text-xs font-medium cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Download Official PDF
              </button>
            )}
          </div>

          <div className="relative notary-card p-6 sm:p-8 space-y-5 bg-[#FBF7EC] dark:bg-[#1E1712]">
            <CornerFlourishes />
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <SignetWaxSeal size={44} />
                <div>
                  <p className="font-stamp text-[11px] uppercase tracking-[0.2em] text-[#8E6C27] dark:text-[#D4AF63]">
                    Official Letter of Employment
                  </p>
                  <h3 className="font-display text-2xl font-bold">{companyLabel}</h3>
                </div>
              </div>
              <VerificationStamp
                status={issuedOffer ? issuedOffer.status : 'Verified'}
                animate={Boolean(issuedOffer)}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-stamp text-[#7A1F2B] dark:text-[#D4AF63]">
                OFFER ID: {previewOfferId}
              </span>
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#3B573E] dark:text-[#8DC092]">
                <ShieldCheck className="w-4 h-4" />
                Digitally signed by {companyLabel}
              </span>
            </div>

            <OrnamentalDivider />

            <div className="space-y-3 text-sm leading-relaxed">
              <p>
                Dear{' '}
                <strong className="font-display text-base">
                  {candidateName.trim() || 'Candidate Name'}
                </strong>{' '}
                ({candidateEmail.trim() || 'candidate@email.com'}),
              </p>
              <p className="text-[#4B5568] dark:text-[#C7B99E]">
                {companyLabel} is pleased to extend an official offer for the position of{' '}
                <strong className="text-[#1B2A41] dark:text-[#F5EFE0]">{role || 'Role'}</strong>{' '}
                ({employmentType}) in {location || 'India'}, commencing{' '}
                <strong>{formatDate(joiningDate)}</strong>.
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-4 rounded border border-[#B8913F]/35 bg-[#F5EFE0] dark:bg-[#15100C] text-xs tabular-nums">
              <div>
                <span className="text-[#4B5568] dark:text-[#C7B99E] block">Total CTC</span>
                <span className="font-bold">{formatExactCurrency(Number(ctc || 0), 'INR')}</span>
              </div>
              <div>
                <span className="text-[#4B5568] dark:text-[#C7B99E] block">Fixed</span>
                <span className="font-semibold">
                  {formatExactCurrency(Number(fixedPay || 0), 'INR')}
                </span>
              </div>
              <div>
                <span className="text-[#4B5568] dark:text-[#C7B99E] block">Variable</span>
                <span className="font-semibold">
                  {formatExactCurrency(Number(variablePay || 0), 'INR')}
                </span>
              </div>
              <div>
                <span className="text-[#4B5568] dark:text-[#C7B99E] block">Valid Until</span>
                <span className="font-semibold">{formatDate(validUntil)}</span>
              </div>
            </div>

            <div className="flex items-center justify-between gap-4 pt-2 border-t border-[#B8913F]/25">
              <div className="space-y-1 text-xs">
                <p className="font-semibold inline-flex items-center gap-1.5">
                  <Award className="w-4 h-4 text-[#B8913F]" />
                  {issuedOffer?.ledgerBlockIndex !== undefined
                    ? `Anchored at Ledger Block #${issuedOffer.ledgerBlockIndex}`
                    : 'QR & Ledger Seal Ready on Issuance'}
                </p>
                {issuedOffer?.digitalSignature && (
                  <p className="font-stamp text-[11px] text-[#4F6F52] dark:text-[#8DC092] inline-flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    RSA Key {issuedOffer.digitalSignature.keyId}
                  </p>
                )}
              </div>

              {qrDataUrl && (
                <div className="text-center shrink-0">
                  <img
                    src={qrDataUrl}
                    alt={`QR verification code for ${previewOfferId}`}
                    className="w-20 h-20 rounded border border-[#B8913F]/45"
                  />
                  <span className="block font-stamp text-[9px] text-[#8E6C27] dark:text-[#D4AF63] mt-1">
                    SCAN TO VERIFY
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
