import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { Gavel, Search } from 'lucide-react';
import toast from 'react-hot-toast';
import { DashboardLayout } from '../../components/DashboardLayout.tsx';
import { EmptyState } from '../../components/EmptyState.tsx';
import { DashboardSkeleton } from '../../components/Skeleton.tsx';
import { useDebounce } from '../../hooks/useDebounce.ts';
import { api } from '../../services/api.ts';
import { AuditLogItem } from '../../types/index.ts';
import { formatDateTime } from '../../utils/format.ts';

function extractReason(log: AuditLogItem): string {
  const nv = (log.newValue || {}) as Record<string, unknown>;
  const candidate =
    nv.reason ??
    nv.liftReason ??
    nv.reviewNotes ??
    nv.resolutionNotes ??
    nv.rejectionReason ??
    nv.verificationNotes ??
    log.details;

  if (typeof candidate === 'string' && candidate.length > 0) {
    return candidate;
  }
  return JSON.stringify(nv);
}

const DecisionCard = memo(function DecisionCard({ dec }: { dec: AuditLogItem }) {
  return (
    <div className="notary-card p-5 space-y-2">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <span className="font-stamp text-xs text-[#7A1F2B] dark:text-[#D4AF63] inline-flex items-center gap-1.5">
            <Gavel className="w-3.5 h-3.5" />
            #{dec.sequence} · {dec.action}
          </span>
          <h2 className="font-display text-lg font-bold mt-0.5">
            {dec.targetType}: {dec.targetId}
          </h2>
        </div>
        <span className="text-xs text-[#4B5568] dark:text-[#C7B99E]">
          {formatDateTime(dec.createdAt)}
        </span>
      </div>

      <p className="text-sm text-[#1B2A41] dark:text-[#F5EFE0] bg-[#F5EFE0] dark:bg-[#15100C] p-3 rounded border border-[#B8913F]/25">
        <strong>Reason / Outcome:</strong> {extractReason(dec)}
      </p>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#4B5568] dark:text-[#C7B99E]">
        <span>
          Decided by <strong>{dec.actorEmail}</strong> ({dec.actorRole.replace('_', ' ')})
        </span>
        <span className="font-mono">SHA {dec.hash.slice(0, 16)}…</span>
      </div>
    </div>
  );
});

export function AdminDecisionsLogPage() {
  const [decisions, setDecisions] = useState<AuditLogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);
  const [actionFilter, setActionFilter] = useState('');

  const loadDecisions = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getDecisionsLog();
      setDecisions(res.decisions || []);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Could not load governance decisions log');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDecisions();
  }, [loadDecisions]);

  const filtered = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    return decisions.filter((d) => {
      if (actionFilter && d.action !== actionFilter) return false;
      if (!q) return true;
      return `${d.action} ${d.actorEmail} ${d.targetType} ${d.targetId} ${extractReason(d)}`
        .toLowerCase()
        .includes(q);
    });
  }, [decisions, debouncedSearch, actionFilter]);

  const actions = useMemo(
    () => Array.from(new Set(decisions.map((d) => d.action))).sort(),
    [decisions]
  );

  return (
    <DashboardLayout
      pageTitle="Governance Decisions Log"
      pageSubtitle="Chronological ledger of all company approvals, fraud rulings, blacklists, lifts, and appeal outcomes"
    >
      <div className="space-y-5">
        <div className="notary-card p-4 flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#8E6C27] dark:text-[#D4AF63] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search decision target, actor, or reason..."
              aria-label="Search decisions log"
              className="w-full pl-9 pr-3 py-2 rounded border border-[#B8913F]/45 bg-[#F5EFE0] dark:bg-[#15100C] text-sm"
            />
          </div>
          <select
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            aria-label="Filter decision type"
            className="px-3 py-2 rounded border border-[#B8913F]/45 bg-[#F5EFE0] dark:bg-[#15100C] text-sm"
          >
            <option value="">All Decision Types</option>
            {actions.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
        </div>

        {loading ? (
          <DashboardSkeleton />
        ) : filtered.length === 0 ? (
          <EmptyState
            title="No matching governance decisions"
            description="Administrative rulings across companies, fraud cases, blacklists, and appeals are logged automatically."
          />
        ) : (
          <div className="space-y-3">
            {filtered.map((dec) => (
              <DecisionCard key={dec._id} dec={dec} />
            ))}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
