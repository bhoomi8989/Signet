import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { AlertOctagon, Search, ShieldCheck } from 'lucide-react';
import toast from 'react-hot-toast';
import { DashboardLayout } from '../components/DashboardLayout.tsx';
import { EmptyState } from '../components/EmptyState.tsx';
import { DashboardSkeleton } from '../components/Skeleton.tsx';
import { useDebounce } from '../hooks/useDebounce.ts';
import { api } from '../services/api.ts';
import { BlacklistRegistryItem } from '../types/index.ts';
import { formatDate } from '../utils/format.ts';

const BlacklistRow = memo(function BlacklistRow({ item }: { item: BlacklistRegistryItem }) {
  return (
    <tr>
      <td className="py-3 px-4 font-semibold flex items-center gap-2">
        <AlertOctagon className="w-4 h-4 text-[#7A1F2B] dark:text-[#E26D7B] shrink-0" />
        {item.entityName}
      </td>
      <td className="py-3 px-4 capitalize text-xs">{item.targetType}</td>
      <td className="py-3 px-4 font-stamp text-xs uppercase">
        {item.reasonCategory.replace('_', ' ')}
      </td>
      <td className="py-3 px-4 capitalize text-xs">{item.durationType}</td>
      <td className="py-3 px-4 text-xs">{formatDate(item.date)}</td>
      <td className="py-3 px-4">
        <span className="px-2 py-0.5 rounded border border-[#7A1F2B] text-[#7A1F2B] dark:text-[#E26D7B] font-stamp text-[10px] uppercase">
          {item.status}
        </span>
      </td>
    </tr>
  );
});

export function BlacklistRegistryPage() {
  const [registry, setRegistry] = useState<BlacklistRegistryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);
  const [typeFilter, setTypeFilter] = useState('');

  const loadRegistry = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getBlacklistRegistry();
      setRegistry(res.registry || []);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Could not load blacklist registry');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRegistry();
  }, [loadRegistry]);

  const filtered = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    return registry.filter((item) => {
      if (typeFilter && item.targetType !== typeFilter) return false;
      if (!q) return true;
      return `${item.entityName} ${item.reasonCategory} ${item.durationType}`
        .toLowerCase()
        .includes(q);
    });
  }, [registry, debouncedSearch, typeFilter]);

  return (
    <DashboardLayout
      pageTitle="Verified Blacklist Registry"
      pageSubtitle="Active Verified-Fraud sanctions visible to verified HR & administrators — zero confidential PII exposed"
    >
      <div className="space-y-5">
        <div className="notary-card p-4 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#8E6C27] dark:text-[#D4AF63] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search blacklisted entity or fraud category..."
              aria-label="Search blacklist registry"
              className="w-full pl-9 pr-3 py-2 rounded border border-[#B8913F]/45 bg-[#F5EFE0] dark:bg-[#15100C] text-sm"
            />
          </div>
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            aria-label="Filter by entity type"
            className="px-3 py-2 rounded border border-[#B8913F]/45 bg-[#F5EFE0] dark:bg-[#15100C] text-sm"
          >
            <option value="">All Entity Types</option>
            <option value="company">Company</option>
            <option value="user">User</option>
          </select>
        </div>

        {loading ? (
          <DashboardSkeleton />
        ) : filtered.length === 0 ? (
          <EmptyState
            title="No active blacklist entries match"
            description="Only sanctions backed by Verified Fraud determinations and evidence are published here."
          />
        ) : (
          <div className="notary-card overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#B8913F]/30 text-xs font-stamp uppercase tracking-wider text-[#8E6C27] dark:text-[#D4AF63]">
                <tr>
                  <th className="py-3 px-4">Sanctioned Entity</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">Fraud Category</th>
                  <th className="py-3 px-4">Duration</th>
                  <th className="py-3 px-4">Decision Date</th>
                  <th className="py-3 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#B8913F]/20">
                {filtered.map((item, idx) => (
                  <BlacklistRow key={`${item.entityName}-${idx}`} item={item} />
                ))}
              </tbody>
            </table>
          </div>
        )}

        <p className="text-xs text-[#4B5568] dark:text-[#C7B99E] inline-flex items-center gap-1.5">
          <ShieldCheck className="w-4 h-4 text-[#4F6F52] dark:text-[#8DC092]" />
          Privacy Safeguard: Public-safe registry omits personal emails, IP logs, and raw evidentiary files.
        </p>
      </div>
    </DashboardLayout>
  );
}
