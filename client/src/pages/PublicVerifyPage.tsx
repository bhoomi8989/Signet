import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  Flame,
  KeyRound,
  Link2,
  QrCode,
  Search,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  CornerFlourishes,
  OrnamentalDivider,
  SignetWaxSeal,
} from '../components/SignetLogo.tsx';
import { VerificationStamp } from '../components/StatusStamp.tsx';
import { useTheme } from '../context/ThemeContext.tsx';
import { api } from '../services/api.ts';
import { PublicVerificationResult } from '../types/index.ts';
import { formatDate, getErrorMessage } from '../utils/format.ts';

interface BarcodeDetectorLike {
  detect(source: ImageBitmapSource): Promise<Array<{ rawValue?: string }>>;
}

type BarcodeDetectorConstructor = new (options?: {
  formats?: string[];
}) => BarcodeDetectorLike;

function extractOfferIdFromInput(raw: string): string {
  const trimmed = raw.trim();
  const match = trimmed.match(/SG-\d{4}-[A-Z0-9]{4,}/i);
  if (match) return match[0].toUpperCase();
  return trimmed.toUpperCase();
}

export function PublicVerifyPage() {
  const { offerId: routeOfferId } = useParams();
  const navigate = useNavigate();
  const { isDark, toggleTheme } = useTheme();

  const [query, setQuery] = useState(routeOfferId || '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PublicVerificationResult | null>(null);

  const [sigDetail, setSigDetail] = useState<{
    signed: boolean;
    valid: boolean;
    signatureValid?: boolean;
    documentIntegrityValid?: boolean;
    keyId?: string;
    algorithm?: string;
    payloadHash?: string;
    publicKey?: string;
    ledgerBlock?: {
      index: number;
      hash: string;
      prevHash: string;
      timestamp: string;
    } | null;
  } | null>(null);
  const [showPublicKey, setShowPublicKey] = useState(false);
  const [chainStatus, setChainStatus] = useState<{
    valid: boolean;
    totalBlocks: number;
  } | null>(null);

  const qrFileInputRef = useRef<HTMLInputElement | null>(null);

  const runVerification = async (idToVerify: string) => {
    const cleaned = extractOfferIdFromInput(idToVerify);
    if (!cleaned) return;
    setLoading(true);
    setError(null);
    setResult(null);
    setSigDetail(null);
    try {
      const [verifyRes, sigRes, ledgerRes] = await Promise.all([
        api.publicVerifyOffer(cleaned),
        api.verifyOfferSignature(cleaned).catch(() => null),
        api.verifyLedgerChain().catch(() => null),
      ]);
      setResult(verifyRes.verification);
      if (sigRes) {
        setSigDetail(sigRes);
      }
      if (ledgerRes?.integrity) {
        setChainStatus({
          valid: Boolean(ledgerRes.integrity.valid),
          totalBlocks: Number(ledgerRes.integrity.totalBlocks || 0),
        });
      }
    } catch (err: unknown) {
      setError(getErrorMessage(err, 'Offer ID not found on the Signet ledger.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (routeOfferId) {
      const extracted = extractOfferIdFromInput(routeOfferId);
      setQuery(extracted);
      runVerification(extracted);
    }
  }, [routeOfferId]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = extractOfferIdFromInput(query);
    if (!cleaned) {
      setError('Please enter an Offer ID or paste a verification QR URL.');
      return;
    }
    navigate(`/verify/${encodeURIComponent(cleaned)}`);
  };

  const handleQrImagePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const DetectorCtor = (
      window as unknown as { BarcodeDetector?: BarcodeDetectorConstructor }
    ).BarcodeDetector;
    if (!DetectorCtor) {
      toast.error(
        'Your browser lacks native BarcodeDetector; paste the QR verification URL or Offer ID directly.'
      );
      return;
    }
    try {
      const bitmap = await createImageBitmap(file);
      const detector = new DetectorCtor({ formats: ['qr_code'] });
      const codes = await detector.detect(bitmap);
      if (!codes || codes.length === 0) {
        toast.error('No QR code detected in that image.');
        return;
      }
      const rawValue = String(codes[0].rawValue || '');
      const extracted = extractOfferIdFromInput(rawValue);
      setQuery(extracted);
      toast.success(`Scanned QR: ${extracted}`);
      navigate(`/verify/${encodeURIComponent(extracted)}`);
    } catch {
      toast.error('Could not decode QR image. Enter the Offer ID directly.');
    }
  };

  return (
    <div className="min-h-screen parchment-surface text-[#1B2A41] dark:text-[#F5EFE0] flex flex-col">
      <header className="h-16 border-b border-[#B8913F]/30 bg-[#FBF7EC]/95 dark:bg-[#1E1712]/95 px-4 sm:px-6 flex items-center justify-between">
        <div className="flex items-center gap-5">
          <Link
            to="/"
            className="inline-flex items-center gap-2 text-sm font-medium hover:text-[#7A1F2B] dark:hover:text-[#D4AF63]"
          >
            <ArrowLeft className="w-4 h-4" />
            Signet Home
          </Link>
          <Link
            to="/ledger"
            className="hidden sm:inline-flex items-center gap-1.5 text-sm font-medium text-[#4B5568] dark:text-[#C7B99E] hover:text-[#7A1F2B] dark:hover:text-[#D4AF63]"
          >
            <Link2 className="w-4 h-4" />
            Ledger Explorer
          </Link>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle theme"
            className="p-2 rounded border border-[#B8913F]/40 cursor-pointer"
          >
            {isDark ? (
              <Sun className="w-4 h-4 text-[#D4AF63]" />
            ) : (
              <Flame className="w-4 h-4 text-[#B8913F]" />
            )}
          </button>
          <Link
            to="/login"
            className="px-4 py-1.5 rounded bg-[#7A1F2B] text-[#F5EFE0] text-sm font-medium"
          >
            Sign In
          </Link>
        </div>
      </header>

      <main className="flex-1 max-w-3xl w-full mx-auto px-4 sm:px-6 py-10 space-y-6">
        <div className="text-center space-y-2">
          <div className="flex justify-center">
            <SignetWaxSeal size={50} />
          </div>
          <p className="font-stamp text-xs uppercase tracking-[0.22em] text-[#7A1F2B] dark:text-[#D4AF63]">
            Public Credential Inspector · No Login Required
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold">
            Verify Offer Authenticity
          </h1>
          <p className="text-sm text-[#4B5568] dark:text-[#C7B99E] max-w-xl mx-auto">
            Enter an Offer ID, paste a certificate URL, or scan a QR image. Public checks never disclose salary figures or personal candidate details.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="notary-card p-5 space-y-3">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#8E6C27] dark:text-[#D4AF63] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Offer ID (e.g. SG-2026-0003E8) or QR URL"
                aria-label="Offer ID or QR URL"
                className="w-full pl-10 pr-4 py-2.5 rounded border border-[#B8913F]/50 bg-[#F5EFE0] dark:bg-[#15100C] font-stamp text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="px-5 py-2.5 rounded bg-[#7A1F2B] hover:bg-[#621822] text-[#F5EFE0] text-sm font-medium cursor-pointer disabled:opacity-60"
            >
              {loading ? 'Inspecting...' : 'Verify Certificate'}
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-[#4B5568] dark:text-[#C7B99E]">
            <div className="flex flex-wrap items-center gap-3">
              <span>Sample IDs:</span>
              {['SG-2026-0003E8', 'SG-2026-000405', 'SG-2026-00040A'].map((sample) => (
                <button
                  key={sample}
                  type="button"
                  onClick={() => navigate(`/verify/${sample}`)}
                  className="font-stamp text-[#7A1F2B] dark:text-[#D4AF63] hover:underline cursor-pointer"
                >
                  {sample}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => qrFileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 font-medium text-[#1B2A41] dark:text-[#F5EFE0] hover:text-[#7A1F2B] dark:hover:text-[#D4AF63] cursor-pointer"
            >
              <QrCode className="w-4 h-4 text-[#B8913F]" />
              Scan QR Image
            </button>
            <input
              ref={qrFileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={handleQrImagePick}
              className="sr-only"
            />
          </div>
        </form>

        {error && (
          <div
            role="alert"
            className="notary-card p-5 border-[#7A1F2B]/50 text-sm text-[#7A1F2B] dark:text-[#E26D7B]"
          >
            {error}
          </div>
        )}

        {result && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="relative notary-card p-7 sm:p-10 space-y-6 bg-[#FBF7EC] dark:bg-[#1E1712]"
          >
            <CornerFlourishes />

            {/* Aged Certificate Masthead */}
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-5">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2.5">
                  <SignetWaxSeal size={32} />
                  <p className="font-stamp text-xs uppercase tracking-[0.2em] text-[#8E6C27] dark:text-[#D4AF63]">
                    Certificate of Offer Authenticity
                  </p>
                </div>
                <p className="font-stamp text-sm text-[#7A1F2B] dark:text-[#D4AF63] pt-1">
                  OFFER ID · {result.offerId}
                </p>
                <h2 className="font-display text-3xl font-bold tracking-tight">
                  {result.company}
                </h2>
                <p className="text-lg text-[#4B5568] dark:text-[#C7B99E]">
                  Position: <span className="text-[#1B2A41] dark:text-[#F5EFE0] font-medium">{result.role}</span>
                </p>
              </div>
              <VerificationStamp status={result.status} size="lg" animate />
            </div>

            <OrnamentalDivider label="Verified Registry Attestation" />

            {/* Strict Non-PII / Non-Salary Attestation Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div className="p-4 rounded border border-[#B8913F]/35 bg-[#F5EFE0]/80 dark:bg-[#15100C]/70">
                <span className="text-xs text-[#4B5568] dark:text-[#C7B99E] block">
                  Registry Determination
                </span>
                <span className="font-semibold inline-flex items-center gap-1.5 mt-1">
                  <ShieldCheck
                    className={`w-4 h-4 ${
                      result.valid
                        ? 'text-[#4F6F52] dark:text-[#8DC092]'
                        : 'text-[#7A1F2B] dark:text-[#E26D7B]'
                    }`}
                  />
                  {result.valid ? 'VALID — Authentic Offer Record' : `INVALID — ${result.status}`}
                </span>
              </div>

              <div className="p-4 rounded border border-[#B8913F]/35 bg-[#F5EFE0]/80 dark:bg-[#15100C]/70">
                <span className="text-xs text-[#4B5568] dark:text-[#C7B99E] block">
                  Issuing Institution
                </span>
                <span className="font-semibold mt-1 block">{result.company}</span>
              </div>

              <div className="p-4 rounded border border-[#B8913F]/35 bg-[#F5EFE0]/80 dark:bg-[#15100C]/70">
                <span className="text-xs text-[#4B5568] dark:text-[#C7B99E] block">Issue Date</span>
                <span className="font-semibold mt-1 block">{formatDate(result.issueDate)}</span>
              </div>

              <div className="p-4 rounded border border-[#B8913F]/35 bg-[#F5EFE0]/80 dark:bg-[#15100C]/70">
                <span className="text-xs text-[#4B5568] dark:text-[#C7B99E] block">
                  Certificate Status
                </span>
                <span className="font-semibold mt-1 block">{result.status}</span>
              </div>
            </div>

            {/* Digital Signature Verification Display */}
            <div className="p-5 rounded border border-[#B8913F]/45 bg-[#ECE3CE]/55 dark:bg-[#292019]/55 space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-stamp uppercase tracking-wider text-[#8E6C27] dark:text-[#D4AF63] inline-flex items-center gap-1.5">
                  <KeyRound className="w-4 h-4" />
                  Digital Signature Verification
                </span>
                <span
                  className={`font-semibold inline-flex items-center gap-1 ${
                    sigDetail?.valid || result.signatureValid
                      ? 'text-[#3B573E] dark:text-[#8DC092]'
                      : 'text-[#7A1F2B] dark:text-[#E26D7B]'
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {sigDetail?.valid || result.signatureValid
                    ? 'RSA-SHA256 Signature Verified'
                    : 'Not Digitally Signed'}
                </span>
              </div>

              {sigDetail?.signed && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div>
                    <span className="text-[#4B5568] dark:text-[#C7B99E] block">Signing Key ID</span>
                    <span className="font-stamp">{sigDetail.keyId || 'signet-rsa'}</span>
                  </div>
                  <div>
                    <span className="text-[#4B5568] dark:text-[#C7B99E] block">Algorithm</span>
                    <span className="font-stamp">{sigDetail.algorithm || 'RSA-SHA256'}</span>
                  </div>
                  <div className="sm:col-span-2">
                    <span className="text-[#4B5568] dark:text-[#C7B99E] block">
                      Canonical Payload SHA-256
                    </span>
                    <span className="font-stamp break-all text-[11px]">
                      {sigDetail.payloadHash}
                    </span>
                  </div>
                </div>
              )}

              <div className="pt-2 border-t border-[#B8913F]/25 flex flex-wrap items-center justify-between gap-3">
                <div>
                  {result.ledgerAnchored ? (
                    <span>
                      Anchored at{' '}
                      <Link
                        to={`/ledger?highlight=${encodeURIComponent(result.offerId)}`}
                        className="font-stamp text-[#7A1F2B] dark:text-[#D4AF63] hover:underline"
                      >
                        Ledger Block #{result.ledgerBlockIndex}
                      </Link>
                      {chainStatus && (
                        <span className="text-[#4B5568] dark:text-[#C7B99E]">
                          {' '}
                          · Chain {chainStatus.valid ? 'Intact' : 'Warning'} ({chainStatus.totalBlocks} blocks)
                        </span>
                      )}
                    </span>
                  ) : (
                    <span className="text-[#4B5568] dark:text-[#C7B99E]">
                      Not yet anchored on the public ledger.
                    </span>
                  )}
                </div>

                {sigDetail?.publicKey && (
                  <button
                    type="button"
                    onClick={() => setShowPublicKey((v) => !v)}
                    className="inline-flex items-center gap-1 font-medium text-[#7A1F2B] dark:text-[#D4AF63] hover:underline cursor-pointer"
                  >
                    <span>{showPublicKey ? 'Hide RSA Public Key' : 'Inspect RSA Public Key'}</span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 transition-transform ${
                        showPublicKey ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                )}
              </div>

              {showPublicKey && sigDetail?.publicKey && (
                <pre className="p-3 rounded border border-[#B8913F]/30 bg-[#F5EFE0] dark:bg-[#15100C] text-[10px] font-mono overflow-x-auto">
                  {sigDetail.publicKey}
                </pre>
              )}
            </div>

            <p className="text-[11px] text-center text-[#4B5568] dark:text-[#C7B99E] italic">
              Privacy Guarantee: Public verification excludes compensation, contact email, and private candidate records.
            </p>
          </motion.div>
        )}
      </main>
    </div>
  );
}
