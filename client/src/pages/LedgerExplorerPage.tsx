import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowDown,
  ArrowLeft,
  CheckCircle2,
  Flame,
  Link2,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sun,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { Link, useSearchParams } from 'react-router-dom';
import { CornerFlourishes, SignetWaxSeal } from '../components/SignetLogo.tsx';
import { DashboardSkeleton } from '../components/Skeleton.tsx';
import { useTheme } from '../context/ThemeContext.tsx';
import { api } from '../services/api.ts';
import { LedgerBlockItem } from '../types/index.ts';
import { formatDateTime } from '../utils/format.ts';

export function LedgerExplorerPage() {
  const { isDark, toggleTheme } = useTheme();
  const [searchParams] = useSearchParams();
  const initialHighlight = searchParams.get('highlight') || '';

  const [blocks, setBlocks] = useState<LedgerBlockItem[]>([]);
  const [integrity, setIntegrity] = useState<{
    valid: boolean;
    totalBlocks: number;
    brokenAtIndex?: number;
    reason?: string;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [verifying, setVerifying] = useState(false);
  const [search, setSearch] = useState(initialHighlight);
  const [selectedBlock, setSelectedBlock] = useState<LedgerBlockItem | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const loadLedger = useCallback(async () => {
    setLoading(true);
    try {
      const [blocksRes, integrityRes] = await Promise.all([
        api.publicLedger(),
        api.verifyLedgerChain(),
      ]);
      const list: LedgerBlockItem[] = blocksRes.blocks || [];
      setBlocks([...list].sort((a, b) => b.index - a.index));
      setIntegrity(integrityRes.integrity || null);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load Signet ledger');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadLedger();
  }, [loadLedger]);

  const handleReverify = async () => {
    setVerifying(true);
    try {
      const res = await api.verifyLedgerChain();
      setIntegrity(res.integrity);
      toast.success(
        res.integrity?.valid
          ? `All ${res.integrity.totalBlocks} ledger blocks verified intact`
          : 'Ledger chain integrity warning detected'
      );
    } catch (err: any) {
      toast.error(err?.message || 'Chain verification failed');
    } finally {
      setVerifying(false);
    }
  };

  const inspectBlock = async (index: number) => {
    setDetailLoading(true);
    try {
      const res = await api.getLedgerBlockDetail(index);
      setSelectedBlock(res.block);
    } catch (err: any) {
      toast.error(err?.message || 'Could not load block details');
    } finally {
      setDetailLoading(false);
    }
  };

  const filteredBlocks = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return blocks;
    return blocks.filter((b) =>
      `${b.index} ${b.offerId} ${b.companyName} ${b.role} ${b.hash} ${b.prevHash}`
        .toLowerCase()
        .includes(q)
    );
  }, [blocks, search]);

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
            to="/verify"
            className="hidden sm:inline-flex items-center gap-1.5 text-sm font-medium text-[#4B5568] dark:text-[#C7B99E] hover:text-[#7A1F2B] dark:hover:text-[#D4AF63]"
          >
            <ShieldCheck className="w-4 h-4" />
            Verify Offer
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

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-10 space-y-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-2">
            <div className="flex items-center gap-2.5">
              <SignetWaxSeal size={36} />
              <p className="font-stamp text-xs uppercase tracking-[0.22em] text-[#7A1F2B] dark:text-[#D4AF63]">
                Public Immutable Registry · No Login Required
              </p>
            </div>
            <h1 className="font-display text-3xl sm:text-4xl font-bold">
              OfferTrust Ledger Explorer
            </h1>
            <p className="text-sm text-[#4B5568] dark:text-[#C7B99E]">
              Every verified offer is cryptographically linked by SHA-256 block hashes and prevHash pointers.
            </p>
          </div>

          <button
            type="button"
            disabled={verifying}
            onClick={handleReverify}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded bg-[#1B2A41] dark:bg-[#D4AF63] dark:text-[#15100C] text-[#F5EFE0] text-xs font-medium cursor-pointer disabled:opacity-60 self-start md:self-auto"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${verifying ? 'animate-spin' : ''}`} />
            {verifying ? 'Auditing Chain...' : 'Re-Verify Chain Integrity'}
          </button>
        </div>

        {/* Chain Validity Banner */}
        {integrity && (
          <div
            className={`notary-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
              integrity.valid
                ? 'border-[#4F6F52]/55 bg-[#4F6F52]/8'
                : 'border-[#7A1F2B]/65 bg-[#7A1F2B]/10'
            }`}
          >
            <div className="flex items-start gap-3">
              {integrity.valid ? (
                <CheckCircle2 className="w-5 h-5 text-[#4F6F52] dark:text-[#8DC092] shrink-0 mt-0.5" />
              ) : (
                <ShieldAlert className="w-5 h-5 text-[#7A1F2B] dark:text-[#E26D7B] shrink-0 mt-0.5" />
              )}
              <div>
                <p className="font-display text-base font-bold">
                  {integrity.valid
                    ? 'Chain Integrity Valid — Zero Tampering Detected'
                    : `Chain Integrity Broken at Block #${integrity.brokenAtIndex}`}
                </p>
                <p className="text-xs text-[#4B5568] dark:text-[#C7B99E]">
                  {integrity.valid
                    ? `Verified ${integrity.totalBlocks} linked SHA-256 blocks from Genesis to Head.`
                    : integrity.reason}
                </p>
              </div>
            </div>
            <span className="font-stamp text-xs uppercase tracking-wider px-3 py-1 border border-current rounded-full self-start sm:self-center">
              {integrity.totalBlocks} Blocks
            </span>
          </div>
        )}

        {/* Filter Bar */}
        <div className="notary-card p-4 flex items-center gap-3">
          <Search className="w-4 h-4 text-[#8E6C27] dark:text-[#D4AF63] shrink-0" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by Block #, Offer ID, Company, Role, or Hash..."
            aria-label="Filter ledger blocks"
            className="w-full bg-transparent text-sm focus:outline-none"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              className="text-xs text-[#7A1F2B] dark:text-[#D4AF63] hover:underline cursor-pointer"
            >
              Clear
            </button>
          )}
        </div>

        {/* Chain List */}
        {loading ? (
          <DashboardSkeleton />
        ) : (
          <div className="space-y-2">
            {filteredBlocks.map((block, idx) => (
              <React.Fragment key={block.index}>
                <motion.div
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={`relative notary-card p-5 space-y-3 ${
                    initialHighlight &&
                    block.offerId.toUpperCase() === initialHighlight.toUpperCase()
                      ? 'ring-2 ring-[#7A1F2B] dark:ring-[#D4AF63]'
                      : ''
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2.5 text-xs">
                        <span className="font-stamp font-bold px-2 py-0.5 rounded bg-[#7A1F2B] text-[#F5EFE0]">
                          BLOCK #{block.index}
                        </span>
                        <Link
                          to={`/verify/${encodeURIComponent(block.offerId)}`}
                          className="font-stamp text-[#7A1F2B] dark:text-[#D4AF63] hover:underline"
                        >
                          {block.offerId}
                        </Link>
                        <span className="text-[#4B5568] dark:text-[#C7B99E]">
                          · {formatDateTime(block.timestamp)}
                        </span>
                      </div>
                      <h2 className="font-display text-lg font-bold">
                        {block.companyName} — {block.role}
                      </h2>
                    </div>

                    <button
                      type="button"
                      onClick={() => inspectBlock(block.index)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-[#B8913F]/50 text-xs font-medium hover:bg-[#ECE3CE] dark:hover:bg-[#292019] cursor-pointer"
                    >
                      <Link2 className="w-3.5 h-3.5 text-[#8E6C27] dark:text-[#D4AF63]" />
                      Inspect Block Proof
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-[#B8913F]/25 text-[11px] font-mono">
                    <div className="p-2.5 rounded bg-[#F5EFE0] dark:bg-[#15100C] border border-[#B8913F]/25">
                      <span className="font-stamp uppercase text-[10px] text-[#8E6C27] dark:text-[#D4AF63] block">
                        Previous Block Hash (prevHash)
                      </span>
                      <span className="break-all text-[#4B5568] dark:text-[#C7B99E]">
                        {block.prevHash}
                      </span>
                    </div>
                    <div className="p-2.5 rounded bg-[#F5EFE0] dark:bg-[#15100C] border border-[#B8913F]/25">
                      <span className="font-stamp uppercase text-[10px] text-[#4F6F52] dark:text-[#8DC092] block">
                        Block SHA-256 Hash
                      </span>
                      <span className="break-all">{block.hash}</span>
                    </div>
                  </div>
                </motion.div>

                {idx < filteredBlocks.length - 1 && (
                  <div className="flex justify-center py-0.5 text-[#B8913F] dark:text-[#D4AF63]" aria-hidden="true">
                    <ArrowDown className="w-4 h-4" />
                  </div>
                )}
              </React.Fragment>
            ))}
          </div>
        )}
      </main>

      {/* Block Proof Modal */}
      {(selectedBlock || detailLoading) && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#15100C]/65 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="relative notary-card w-full max-w-2xl p-6 sm:p-8 space-y-4 max-h-[85vh] overflow-y-auto">
            <CornerFlourishes />
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="font-stamp text-xs text-[#8E6C27] dark:text-[#D4AF63]">
                  CRYPTOGRAPHIC BLOCK PROOF
                </p>
                <h3 className="font-display text-2xl font-bold">
                  {selectedBlock ? `Block #${selectedBlock.index} · ${selectedBlock.offerId}` : 'Loading Block...'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedBlock(null)}
                aria-label="Close block proof"
                className="p-1.5 rounded border border-[#B8913F]/40 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {selectedBlock && (
              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="p-3 rounded border border-[#B8913F]/30 bg-[#F5EFE0] dark:bg-[#15100C]">
                    <span className="text-[#4B5568] dark:text-[#C7B99E] block">Company & Role</span>
                    <span className="font-semibold">
                      {selectedBlock.companyName} — {selectedBlock.role}
                    </span>
                  </div>
                  <div className="p-3 rounded border border-[#B8913F]/30 bg-[#F5EFE0] dark:bg-[#15100C]">
                    <span className="text-[#4B5568] dark:text-[#C7B99E] block">Signing Key ID</span>
                    <span className="font-stamp">{selectedBlock.keyId}</span>
                  </div>
                </div>

                {[
                  { label: 'Document SHA-256 Hash', value: selectedBlock.documentHash },
                  { label: 'Previous Block Hash', value: selectedBlock.prevHash },
                  { label: 'Current Block Hash', value: selectedBlock.hash },
                  {
                    label: 'RSA-2048 Digital Signature',
                    value: selectedBlock.digitalSignature || '—',
                  },
                ].map((item) => (
                  <div
                    key={item.label}
                    className="p-3 rounded border border-[#B8913F]/30 bg-[#F5EFE0] dark:bg-[#15100C] space-y-1"
                  >
                    <span className="font-stamp uppercase text-[10px] text-[#8E6C27] dark:text-[#D4AF63] block">
                      {item.label}
                    </span>
                    <p className="font-mono text-[11px] break-all">{item.value}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
