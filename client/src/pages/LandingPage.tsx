import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useInView } from 'framer-motion';
import {
  ArrowRight,
  ChevronDown,
  FileCheck2,
  Flame,
  Lock,
  Search,
  ShieldCheck,
  Sparkles,
  Sun,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { getHomePathForRole } from '../components/ProtectedRoute.tsx';
import {
  CornerFlourishes,
  OrnamentalDivider,
  SignetWaxSeal,
} from '../components/SignetLogo.tsx';
import { VerificationStamp } from '../components/StatusStamp.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { useTheme } from '../context/ThemeContext.tsx';
import { api } from '../services/api.ts';
import { PublicVerificationResult } from '../types/index.ts';
import { formatDate, getErrorMessage } from '../utils/format.ts';

function AnimatedCounter({
  target,
  suffix = '',
  label,
}: {
  target: number;
  suffix?: string;
  label: string;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const inView = useInView(ref, { once: true, margin: '-40px' });
  const [value, setValue] = useState(0);

  useEffect(() => {
    if (!inView) return;
    let frame = 0;
    const totalFrames = 28;
    const timer = window.setInterval(() => {
      frame += 1;
      const progress = Math.min(1, frame / totalFrames);
      const eased = 1 - Math.pow(1 - progress, 3);
      setValue(Math.round(target * eased));
      if (frame >= totalFrames) window.clearInterval(timer);
    }, 24);
    return () => window.clearInterval(timer);
  }, [inView, target]);

  return (
    <div ref={ref} className="text-center px-4 py-3">
      <p className="font-display text-3xl sm:text-4xl font-bold text-[#1B2A41] dark:text-[#F5EFE0] tabular-nums">
        {value.toLocaleString('en-IN')}
        <span className="text-[#7A1F2B] dark:text-[#D4AF63]">{suffix}</span>
      </p>
      <p className="font-stamp text-[11px] uppercase tracking-[0.16em] text-[#4B5568] dark:text-[#C7B99E] mt-1">
        {label}
      </p>
    </div>
  );
}

const FAQS = [
  {
    q: 'Does public verification reveal my salary or personal contact details?',
    a: 'Never. Public verification via Offer ID or QR code exposes only authenticity status, issuing company, role title, issue date, and RSA ledger proof. Compensation breakdown and documents remain locked behind explicit candidate consent.',
  },
  {
    q: 'How does Signet detect forged or duplicate offer letters?',
    a: 'Every uploaded PDF or image undergoes SHA-256 cryptographic hashing, pure-JS OCR field extraction, 4-way duplicate matching, and anomaly scoring across corporate domain headers and compensation ratios.',
  },
  {
    q: 'Can candidates control which HR recruiters see their competing offers?',
    a: 'Yes. Candidates configure per-offer visibility (All Verified HR, Specific Companies only, or Private) and toggle individual fields such as existence, company, role, and CTC breakdown—or revoke any active grant immediately.',
  },
  {
    q: 'What happens if an HR recruiter or company is flagged for fraud?',
    a: 'Verified fraud reports are escalated to the Platform Admin, who can issue a time-bound or permanent blacklist entry. Blacklisted accounts are blocked at sign-in and shown a direct link to submit a formal appeal.',
  },
];

export function LandingPage() {
  const { isAuthenticated, user } = useAuth();
  const { isDark, toggleTheme } = useTheme();

  const [envelopeOpen, setEnvelopeOpen] = useState(true);
  const [offerQuery, setOfferQuery] = useState('SG-2026-0003E8');
  const [verifying, setVerifying] = useState(false);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [verifyResult, setVerifyResult] = useState<PublicVerificationResult | null>(null);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const handleVerifySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = offerQuery.trim().toUpperCase();
    if (!cleaned) {
      setVerifyError('Enter an Offer ID such as SG-2026-0003E8.');
      return;
    }
    setVerifying(true);
    setVerifyError(null);
    setVerifyResult(null);
    try {
      const res = await api.publicVerifyOffer(cleaned);
      setVerifyResult(res.verification);
    } catch (err: unknown) {
      setVerifyError(getErrorMessage(err, 'No matching offer record found in the Signet ledger.'));
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div className="min-h-screen parchment-surface text-[#1B2A41] dark:text-[#F5EFE0]">
      {/* 3-Zone Header Bar */}
      <header className="sticky top-0 z-40 h-16 bg-[#FBF7EC]/95 dark:bg-[#1E1712]/95 backdrop-blur-sm border-b border-[#B8913F]/30">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4">
          {/* Left: Brand */}
          <Link to="/" className="flex items-center gap-2.5 shrink-0">
            <SignetWaxSeal size={34} />
            <span className="font-display text-xl font-bold tracking-tight">Signet</span>
          </Link>

          {/* Center: Single-line navigation links */}
          <nav
            aria-label="Primary"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-[#4B5568] dark:text-[#C7B99E]"
          >
            <a href="#verify-offer" className="hover:text-[#7A1F2B] dark:hover:text-[#D4AF63] whitespace-nowrap transition-colors">
              Verify
            </a>
            <Link to="/ledger" className="hover:text-[#7A1F2B] dark:hover:text-[#D4AF63] whitespace-nowrap transition-colors">
              Ledger
            </Link>
            <a href="#how-it-works" className="hover:text-[#7A1F2B] dark:hover:text-[#D4AF63] whitespace-nowrap transition-colors">
              How It Works
            </a>
            <a href="#roles" className="hover:text-[#7A1F2B] dark:hover:text-[#D4AF63] whitespace-nowrap transition-colors">
              Roles
            </a>
            <a href="#faq" className="hover:text-[#7A1F2B] dark:hover:text-[#D4AF63] whitespace-nowrap transition-colors">
              FAQ
            </a>
          </nav>

          {/* Right: Single Primary Action */}
          <div className="flex items-center gap-3 shrink-0">
            <Link
              to={isAuthenticated && user ? getHomePathForRole(user.role) : '/login'}
              className="px-4 py-2 rounded bg-[#7A1F2B] hover:bg-[#621822] text-[#F5EFE0] text-sm font-medium whitespace-nowrap transition-colors"
            >
              {isAuthenticated ? 'Open Portal' : 'Sign In'}
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative max-w-7xl mx-auto px-4 sm:px-6 pt-10 pb-14 lg:pt-14 lg:pb-16">
        <div className="flex justify-end mb-4">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isDark ? 'Switch to Parchment Light theme' : 'Switch to Candlelit Dark theme'}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-[#B8913F]/40 bg-[#FBF7EC] dark:bg-[#1E1712] text-xs font-medium text-[#1B2A41] dark:text-[#D4AF63] hover:bg-[#ECE3CE] dark:hover:bg-[#292019] transition-colors cursor-pointer"
          >
            {isDark ? <Sun className="w-3.5 h-3.5" /> : <Flame className="w-3.5 h-3.5 text-[#B8913F]" />}
            <span>{isDark ? 'Parchment Light' : 'Candlelit Mode'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          {/* Left 7 Cols: Copy + Public Offer Verify Search */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
            className="lg:col-span-7 space-y-6"
          >
            <p className="font-stamp text-xs uppercase tracking-[0.24em] text-[#7A1F2B] dark:text-[#D4AF63]">
              OfferTrust Verification Registry
            </p>
            <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-bold leading-[1.08] tracking-tight">
              Sealed. Verified. <span className="text-[#7A1F2B] dark:text-[#D4AF63]">Trusted.</span>
            </h1>
            <p className="text-base sm:text-lg text-[#4B5568] dark:text-[#C7B99E] max-w-2xl leading-relaxed">
              A cryptographic notary for campus and corporate recruitment offers. Employers seal authentic letters on an immutable ledger; candidates share verified credentials strictly by consent.
            </p>

            {/* Verify an Offer Search Box */}
            <div id="verify-offer" className="notary-card p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-display text-base font-bold">Verify an Offer Instantly</span>
                <button
                  type="button"
                  onClick={() => setOfferQuery('SG-2026-0003E8')}
                  className="text-xs font-stamp text-[#7A1F2B] dark:text-[#D4AF63] hover:underline cursor-pointer"
                >
                  Try sample: SG-2026-0003E8
                </button>
              </div>
              <form onSubmit={handleVerifySubmit} className="flex flex-col sm:flex-row gap-2.5">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-[#8E6C27] dark:text-[#D4AF63] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={offerQuery}
                    onChange={(e) => setOfferQuery(e.target.value)}
                    placeholder="Enter Offer ID (e.g. SG-2026-0003E8)"
                    aria-label="Offer ID to verify"
                    className="w-full pl-10 pr-4 py-2.5 rounded border border-[#B8913F]/50 bg-[#F5EFE0] dark:bg-[#15100C] font-stamp text-sm text-[#1B2A41] dark:text-[#F5EFE0] placeholder:text-[#4B5568]/60"
                  />
                </div>
                <button
                  type="submit"
                  disabled={verifying}
                  className="px-5 py-2.5 rounded bg-[#7A1F2B] hover:bg-[#621822] text-[#F5EFE0] text-sm font-medium transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
                >
                  {verifying ? 'Inspecting Ledger...' : 'Verify Offer'}
                </button>
              </form>

              <AnimatePresence mode="wait">
                {verifyError && (
                  <motion.div
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    className="p-3 rounded border border-[#7A1F2B]/40 bg-[#7A1F2B]/10 text-xs text-[#7A1F2B] dark:text-[#E26D7B]"
                  >
                    {verifyError}
                  </motion.div>
                )}

                {verifyResult && (
                  <motion.div
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    className="p-4 rounded border border-[#B8913F]/45 bg-[#F5EFE0]/90 dark:bg-[#15100C]/90 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2.5 flex-wrap">
                        <span className="font-stamp text-sm font-bold">{verifyResult.offerId}</span>
                        <span className="text-xs text-[#4B5568] dark:text-[#C7B99E]">
                          · {verifyResult.valid ? 'Authentic Ledger Record' : 'Not Validated'}
                        </span>
                      </div>
                      <p className="font-display text-base font-bold">
                        {verifyResult.company} — {verifyResult.role}
                      </p>
                      <p className="text-xs text-[#4B5568] dark:text-[#C7B99E]">
                        Issued {formatDate(verifyResult.issueDate)} · RSA Signature{' '}
                        {verifyResult.signatureValid ? 'Valid' : 'Unsigned'}
                        {verifyResult.ledgerBlockIndex !== null
                          ? ` · Block #${verifyResult.ledgerBlockIndex}`
                          : ''}
                      </p>
                      <Link
                        to={`/verify/${encodeURIComponent(verifyResult.offerId)}`}
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#7A1F2B] dark:text-[#D4AF63] hover:underline pt-1"
                      >
                        View full public certificate
                        <ArrowRight className="w-3 h-3" />
                      </Link>
                    </div>
                    <VerificationStamp status={verifyResult.status} animate />
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <div className="flex flex-wrap items-center gap-3 sm:gap-4 pt-1">
              <Link
                to="/register"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded bg-[#1B2A41] hover:bg-[#273B59] dark:bg-[#D4AF63] dark:text-[#15100C] dark:hover:bg-[#E0BE74] text-[#F5EFE0] text-sm font-medium transition-colors"
              >
                Create Account
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/login"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded border border-[#B8913F]/55 text-sm font-medium hover:bg-[#ECE3CE] dark:hover:bg-[#292019] transition-colors"
              >
                Quick Demo Login
              </Link>
              <Link
                to="/ledger"
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-stamp uppercase tracking-wider text-[#7A1F2B] dark:text-[#D4AF63] hover:underline"
              >
                Explore Public Ledger →
              </Link>
            </div>
          </motion.div>

          {/* Right 5 Cols: Interactive Sealed-Envelope Animation */}
          <div className="lg:col-span-5">
            <div className="relative notary-card p-6 sm:p-8 overflow-hidden">
              <CornerFlourishes />
              <div className="flex items-center justify-between mb-4">
                <span className="font-stamp text-[11px] uppercase tracking-[0.2em] text-[#8E6C27] dark:text-[#D4AF63]">
                  Interactive Credential
                </span>
                <button
                  type="button"
                  onClick={() => setEnvelopeOpen((v) => !v)}
                  className="text-xs font-medium text-[#7A1F2B] dark:text-[#D4AF63] hover:underline cursor-pointer"
                >
                  {envelopeOpen ? 'Re-seal Envelope' : 'Break Wax Seal'}
                </button>
              </div>

              <div className="relative min-h-[300px] flex flex-col justify-end">
                {/* Inner Rising Offer Letter */}
                <motion.div
                  initial={false}
                  animate={{
                    y: envelopeOpen ? -16 : 54,
                    opacity: envelopeOpen ? 1 : 0.15,
                    scale: envelopeOpen ? 1 : 0.94,
                  }}
                  transition={{ type: 'spring', stiffness: 180, damping: 20 }}
                  className="relative z-10 rounded border border-[#B8913F]/55 bg-[#FBF7EC] dark:bg-[#15100C] p-5 shadow-md space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-stamp text-[11px] text-[#8E6C27] dark:text-[#D4AF63]">
                        SG-2026-0003E8
                      </p>
                      <h3 className="font-display text-lg font-bold">Apex Cloud Systems</h3>
                      <p className="text-xs text-[#4B5568] dark:text-[#C7B99E]">
                        Software Engineer · Full-Time · Bengaluru
                      </p>
                    </div>
                    <VerificationStamp status="Verified" animate={envelopeOpen} />
                  </div>
                  <OrnamentalDivider />
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <span className="text-[#4B5568] dark:text-[#C7B99E] block">Signature</span>
                      <span className="font-stamp">RSA-2048 Verified</span>
                    </div>
                    <div>
                      <span className="text-[#4B5568] dark:text-[#C7B99E] block">Ledger</span>
                      <span className="font-stamp">SHA-256 Sealed</span>
                    </div>
                  </div>
                </motion.div>

                {/* Envelope Base + Animated Wax Seal Flap */}
                <div
                  onClick={() => setEnvelopeOpen((v) => !v)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setEnvelopeOpen((v) => !v);
                    }
                  }}
                  aria-label={envelopeOpen ? 'Close sealed offer envelope' : 'Open sealed offer envelope'}
                  className="relative z-20 -mt-5 rounded-b border border-[#B8913F]/60 bg-[#ECE3CE] dark:bg-[#292019] px-5 py-4 flex items-center justify-between cursor-pointer select-none"
                >
                  <div>
                    <p className="font-display text-sm font-bold">Notarized Offer Dispatch</p>
                    <p className="text-xs text-[#4B5568] dark:text-[#C7B99E]">
                      {envelopeOpen ? 'Seal broken — letter verified' : 'Click the wax seal to unseal'}
                    </p>
                  </div>
                  <motion.div
                    animate={{
                      rotate: envelopeOpen ? -12 : 0,
                      scale: envelopeOpen ? 0.92 : 1.04,
                    }}
                    transition={{ type: 'spring', stiffness: 260, damping: 18 }}
                  >
                    <SignetWaxSeal size={46} />
                  </motion.div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Stats Bar */}
      <section className="border-y border-[#B8913F]/30 bg-[#FBF7EC]/75 dark:bg-[#1E1712]/75">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 grid grid-cols-2 lg:grid-cols-4 gap-4 divide-y sm:divide-y-0 sm:divide-x divide-[#B8913F]/25">
          <AnimatedCounter target={42} suffix="+" label="Seeded Ledger Offers" />
          <AnimatedCounter target={2048} suffix="-bit" label="RSA Digital Signatures" />
          <AnimatedCounter target={4} suffix="-Way" label="Duplicate Fraud Checks" />
          <AnimatedCounter target={100} suffix="%" label="Candidate Consent Control" />
        </div>
      </section>

      {/* How It Works — 3 Steps on Parchment Scroll */}
      <section id="how-it-works" className="max-w-7xl mx-auto px-4 sm:px-6 py-16 space-y-10">
        <div className="max-w-2xl space-y-2">
          <p className="font-stamp text-xs uppercase tracking-[0.22em] text-[#7A1F2B] dark:text-[#D4AF63]">
            Chain of Custody
          </p>
          <h2 className="font-display text-3xl sm:text-4xl font-bold">
            Three steps from issuance to undeniable proof
          </h2>
        </div>

        <div className="relative notary-card p-6 sm:p-10">
          <CornerFlourishes />
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <div className="space-y-2.5">
              <span className="font-stamp text-xs text-[#7A1F2B] dark:text-[#D4AF63]">
                01 / ISSUE & SEAL
              </span>
              <h3 className="font-display text-xl font-bold">Cryptographic Issuance</h3>
              <p className="text-sm text-[#4B5568] dark:text-[#C7B99E] leading-relaxed">
                Verified employers generate QR-embedded offer PDFs signed with RSA-2048 and anchored to a hash-chained ledger block, or candidates upload letters for OCR inspection.
              </p>
            </div>
            <div className="space-y-2.5 md:border-l md:border-[#B8913F]/25 md:pl-8">
              <span className="font-stamp text-xs text-[#7A1F2B] dark:text-[#D4AF63]">
                02 / CONSENT GATE
              </span>
              <h3 className="font-display text-xl font-bold">Candidate Privacy Vault</h3>
              <p className="text-sm text-[#4B5568] dark:text-[#C7B99E] leading-relaxed">
                Candidates decide per offer whether to stay Private, share existence only, or expose full CTC breakdown to approved recruiters—with instant one-click revocation.
              </p>
            </div>
            <div className="space-y-2.5 md:border-l md:border-[#B8913F]/25 md:pl-8">
              <span className="font-stamp text-xs text-[#7A1F2B] dark:text-[#D4AF63]">
                03 / VERIFY ANYWHERE
              </span>
              <h3 className="font-display text-xl font-bold">Zero-Leak Verification</h3>
              <p className="text-sm text-[#4B5568] dark:text-[#C7B99E] leading-relaxed">
                Campus placement coordinators and third parties verify any Offer ID in seconds without exposing private salary figures or candidate contact records.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Asymmetric Bento Features Grid (2+1 layout) */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pb-16 space-y-6">
        <OrnamentalDivider label="Notary Architecture" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-4">
          <div className="lg:col-span-7 notary-card p-7 space-y-4">
            <div className="flex items-center gap-2.5 text-[#7A1F2B] dark:text-[#D4AF63]">
              <FileCheck2 className="w-5 h-5" />
              <span className="font-stamp text-xs uppercase tracking-wider">OCR + Fraud Engine</span>
            </div>
            <h3 className="font-display text-2xl font-bold">
              Automated Letter Inspection Before Submission
            </h3>
            <p className="text-sm text-[#4B5568] dark:text-[#C7B99E] leading-relaxed">
              Every uploaded offer PDF or scan passes through pure-JS OCR field extraction to pre-fill company, role, CTC, fixed, and variable pay. Signet runs 4-way duplicate checks, domain authenticity matching, and a transparent 0–100 risk score before sealing.
            </p>
            <div className="pt-2 flex flex-wrap gap-6 text-xs text-[#4B5568] dark:text-[#C7B99E]">
              <span>AES-256-GCM Encrypted Storage</span>
              <span>·</span>
              <span>Magic-Byte Upload Checks</span>
              <span>·</span>
              <span>Hash-Chained Audit Log</span>
            </div>
          </div>

          <div className="lg:col-span-5 notary-card p-7 space-y-4">
            <div className="flex items-center gap-2.5 text-[#4F6F52] dark:text-[#8DC092]">
              <Lock className="w-5 h-5" />
              <span className="font-stamp text-xs uppercase tracking-wider">Granular Consent</span>
            </div>
            <h3 className="font-display text-2xl font-bold">
              Compete Without Exposing Private Figures
            </h3>
            <p className="text-sm text-[#4B5568] dark:text-[#C7B99E] leading-relaxed">
              HR teams requesting proof of a competing offer trigger an auditable Consent Request. Candidates approve specific fields for time-limited review or deny outright.
            </p>
          </div>

          <div className="lg:col-span-5 notary-card p-7 space-y-4">
            <div className="flex items-center gap-2.5 text-[#8E6C27] dark:text-[#D4AF63]">
              <Sparkles className="w-5 h-5" />
              <span className="font-stamp text-xs uppercase tracking-wider">Offer Intelligence</span>
            </div>
            <h3 className="font-display text-2xl font-bold">
              Side-by-Side In-Hand Comparison
            </h3>
            <p className="text-sm text-[#4B5568] dark:text-[#C7B99E] leading-relaxed">
              Compare 2 to 4 verified offers side by side with estimated monthly and annual take-home pay, fixed-to-variable stability, and a Best Value highlight.
            </p>
          </div>

          <div className="lg:col-span-7 notary-card p-7 space-y-4">
            <div className="flex items-center gap-2.5 text-[#7A1F2B] dark:text-[#E26D7B]">
              <ShieldCheck className="w-5 h-5" />
              <span className="font-stamp text-xs uppercase tracking-wider">Trust & Blacklist Governance</span>
            </div>
            <h3 className="font-display text-2xl font-bold">
              Accountable Enforcement with Transparent Appeals
            </h3>
            <p className="text-sm text-[#4B5568] dark:text-[#C7B99E] leading-relaxed">
              Placement cells and employers report suspicious offers with encrypted evidence. Verified bad actors are blocked globally, while legitimate entities retain a clear, audited appeal path.
            </p>
          </div>
        </div>
      </section>

      {/* Role Cards */}
      <section id="roles" className="max-w-7xl mx-auto px-4 sm:px-6 pb-16 space-y-8">
        <div className="max-w-2xl space-y-2">
          <p className="font-stamp text-xs uppercase tracking-[0.22em] text-[#7A1F2B] dark:text-[#D4AF63]">
            Four Dedicated Portals
          </p>
          <h2 className="font-display text-3xl sm:text-4xl font-bold">
            Built for every stakeholder in campus & lateral hiring
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {[
            {
              role: 'Candidate',
              desc: 'Upload offers with OCR auto-fill, track lifecycle status, control HR consent, and compare verified CTCs.',
              to: '/register?role=candidate',
              cta: 'Candidate Portal',
            },
            {
              role: 'HR Recruiter',
              desc: 'Issue QR-sealed offers, verify candidate-submitted letters, and request consented offer proofs.',
              to: '/register?role=hr',
              cta: 'HR Onboarding',
            },
            {
              role: 'Company Admin',
              desc: 'Approve HR team members, manage corporate domain verification, and bulk-issue official letters.',
              to: '/register?role=company_admin',
              cta: 'Register Company',
            },
            {
              role: 'Platform Admin',
              desc: 'Investigate fraud reports, enforce blacklists, review appeals, and monitor placement analytics.',
              to: '/login',
              cta: 'Admin Sign In',
            },
          ].map((card) => (
            <div key={card.role} className="notary-card p-6 flex flex-col justify-between space-y-5">
              <div className="space-y-2">
                <span className="font-stamp text-[11px] uppercase tracking-wider text-[#8E6C27] dark:text-[#D4AF63]">
                  Role Workspace
                </span>
                <h3 className="font-display text-xl font-bold">{card.role}</h3>
                <p className="text-sm text-[#4B5568] dark:text-[#C7B99E] leading-relaxed">
                  {card.desc}
                </p>
              </div>
              <Link
                to={card.to}
                className="inline-flex items-center gap-1.5 text-sm font-medium text-[#7A1F2B] dark:text-[#D4AF63] hover:underline"
              >
                {card.cta}
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          ))}
        </div>
      </section>

      {/* FAQ Ledger Accordion */}
      <section id="faq" className="max-w-4xl mx-auto px-4 sm:px-6 pb-20 space-y-6">
        <div className="text-center space-y-2">
          <p className="font-stamp text-xs uppercase tracking-[0.22em] text-[#7A1F2B] dark:text-[#D4AF63]">
            Registry Ledger FAQ
          </p>
          <h2 className="font-display text-3xl font-bold">Common Questions</h2>
        </div>

        <div className="notary-card divide-y divide-[#B8913F]/25">
          {FAQS.map((item, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div key={item.q}>
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  aria-expanded={isOpen}
                  className="w-full px-6 py-4 flex items-center justify-between gap-4 text-left cursor-pointer hover:bg-[#ECE3CE]/40 dark:hover:bg-[#292019]/50 transition-colors"
                >
                  <span className="font-display text-base font-semibold">{item.q}</span>
                  <ChevronDown
                    className={`w-4 h-4 text-[#8E6C27] dark:text-[#D4AF63] shrink-0 transition-transform ${
                      isOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.2 }}
                      className="overflow-hidden"
                    >
                      <p className="px-6 pb-5 text-sm text-[#4B5568] dark:text-[#C7B99E] leading-relaxed">
                        {item.a}
                      </p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-[#B8913F]/30 bg-[#FBF7EC] dark:bg-[#1E1712]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#4B5568] dark:text-[#C7B99E]">
          <div className="flex items-center gap-2.5">
            <SignetWaxSeal size={24} />
            <span className="font-display font-bold text-sm text-[#1B2A41] dark:text-[#F5EFE0]">
              Signet
            </span>
            <span>· Sealed. Verified. Trusted.</span>
          </div>
          <div className="flex items-center gap-5">
            <Link to="/verify" className="hover:text-[#7A1F2B] dark:hover:text-[#D4AF63]">
              Public Verifier
            </Link>
            <Link to="/ledger" className="hover:text-[#7A1F2B] dark:hover:text-[#D4AF63]">
              Ledger Explorer
            </Link>
            <Link to="/login" className="hover:text-[#7A1F2B] dark:hover:text-[#D4AF63]">
              Sign In
            </Link>
            <Link to="/register" className="hover:text-[#7A1F2B] dark:hover:text-[#D4AF63]">
              Register
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
