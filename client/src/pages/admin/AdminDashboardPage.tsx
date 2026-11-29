import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertOctagon,
  ArrowRight,
  Building2,
  Clock,
  Download,
  FileText,
  Filter,
  Flag,
  Gavel,
  ShieldCheck,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { Link } from 'react-router-dom';
import { DashboardLayout } from '../../components/DashboardLayout.tsx';
import { DashboardSkeleton } from '../../components/Skeleton.tsx';
import { useAuth } from '../../context/AuthContext.tsx';
import { useDebounce } from '../../hooks/useDebounce.ts';
import { api } from '../../services/api.ts';
import { AdminSummary, CompanySummary } from '../../types/index.ts';
import { formatCurrency, getErrorMessage } from '../../utils/format.ts';

export function AdminDashboardPage() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState<AdminSummary | null>(null);
  const [companies, setCompanies] = useState<CompanySummary[]>([]);

  const [companyId, setCompanyId] = useState('');
  const [role, setRole] = useState('');
  const debouncedRole = useDebounce(role, 300);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [exporting, setExporting] = useState<'csv' | 'pdf' | null>(null);
  const [expiring, setExpiring] = useState(false);

  const filterParams = useMemo(
    () => ({
      companyId: companyId || undefined,
      role: debouncedRole.trim() || undefined,
      startDate: startDate || undefined,
      endDate: endDate || undefined,
    }),
    [companyId, debouncedRole, startDate, endDate]
  );

  useEffect(() => {
    let active = true;
    api
      .listCompanies()
      .then((compRes) => {
        if (active) setCompanies(compRes.companies || []);
      })
      .catch(() => {
        // Summary handler surfaces load issues
      });
    return () => {
      active = false;
    };
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const sumRes = await api.getAdminSummary(filterParams);
      setSummary(sumRes.summary);
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Could not load admin dashboard'));
    } finally {
      setLoading(false);
    }
  }, [filterParams]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleExport = async (format: 'csv' | 'pdf') => {
    setExporting(format);
    try {
      await api.exportAdminAnalytics(format, {
        ...filterParams,
        role: role.trim() || undefined,
      });
      toast.success(`Exported analytics summary (${format.toUpperCase()})`);
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Export failed'));
    } finally {
      setExporting(null);
    }
  };

  const handleRunExpiration = async () => {
    setExpiring(true);
    try {
      const res = await api.triggerExpireOffers();
      toast.success(`Auto-expiration check complete (${res.expiredCount} offer(s) expired)`);
      await loadData();
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Expiration job failed'));
    } finally {
      setExpiring(false);
    }
  };

  return (
    <DashboardLayout
      pageTitle="Placement Coordinator & Platform Admin"
      pageSubtitle={`Signed in as ${user?.name || 'Admin'} · Ecosystem oversight, fraud governance, and compliance exports`}
    >
      <div className="space-y-6">
        {/* Filter & Export Bar */}
        <div className="notary-card p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="font-stamp text-xs uppercase tracking-wider text-[#8E6C27] dark:text-[#D4AF63] inline-flex items-center gap-1.5">
              <Filter className="w-3.5 h-3.5" />
              Analytics & Recruiter Filters
            </span>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={expiring}
                onClick={handleRunExpiration}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-[#B8913F]/50 text-xs font-medium hover:bg-[#ECE3CE] dark:hover:bg-[#292019] cursor-pointer disabled:opacity-50"
              >
                <Clock className="w-3.5 h-3.5" />
                {expiring ? 'Running...' : 'Run Offer Expiration'}
              </button>
              <button
                type="button"
                disabled={Boolean(exporting)}
                onClick={() => handleExport('csv')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#1B2A41] dark:bg-[#D4AF63] dark:text-[#15100C] text-[#F5EFE0] text-xs font-medium cursor-pointer disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5" />
                {exporting === 'csv' ? 'Exporting...' : 'Export CSV'}
              </button>
              <button
                type="button"
                disabled={Boolean(exporting)}
                onClick={() => handleExport('pdf')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#7A1F2B] hover:bg-[#621822] text-[#F5EFE0] text-xs font-medium cursor-pointer disabled:opacity-50"
              >
                <FileText className="w-3.5 h-3.5" />
                {exporting === 'pdf' ? 'Generating...' : 'Export PDF'}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <select
              value={companyId}
              onChange={(e) => setCompanyId(e.target.value)}
              aria-label="Filter by company"
              className="px-3 py-2 rounded border border-[#B8913F]/45 bg-[#F5EFE0] dark:bg-[#15100C] text-xs"
            >
              <option value="">All Companies</option>
              {companies.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.name}
                </option>
              ))}
            </select>

            <input
              type="text"
              value={role}
              onChange={(e) => setRole(e.target.value)}
              placeholder="Filter by role (e.g. Engineer)"
              aria-label="Filter by role"
              className="px-3 py-2 rounded border border-[#B8913F]/45 bg-[#F5EFE0] dark:bg-[#15100C] text-xs"
            />

            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              aria-label="Filter start date"
              className="px-3 py-2 rounded border border-[#B8913F]/45 bg-[#F5EFE0] dark:bg-[#15100C] text-xs"
            />

            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              aria-label="Filter end date"
              className="px-3 py-2 rounded border border-[#B8913F]/45 bg-[#F5EFE0] dark:bg-[#15100C] text-xs"
            />
          </div>
        </div>

        {loading || !summary ? (
          <DashboardSkeleton />
        ) : (
          <>
            {/* KPI Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
              <div className="notary-card p-5 space-y-1">
                <p className="font-stamp text-[11px] uppercase tracking-wider text-[#8E6C27] dark:text-[#D4AF63]">
                  Total Offers
                </p>
                <p className="font-display text-3xl font-bold tabular-nums">{summary.totalOffers}</p>
                <p className="text-xs text-[#4B5568] dark:text-[#C7B99E]">Matching current filter</p>
              </div>

              <div className="notary-card p-5 space-y-1">
                <p className="font-stamp text-[11px] uppercase tracking-wider text-[#4F6F52] dark:text-[#8DC092]">
                  Verified Rate
                </p>
                <p className="font-display text-3xl font-bold tabular-nums">{summary.verifiedRate}%</p>
                <p className="text-xs text-[#4B5568] dark:text-[#C7B99E]">
                  {summary.verifiedOffers} verified offers
                </p>
              </div>

              <div className="notary-card p-5 space-y-1">
                <p className="font-stamp text-[11px] uppercase tracking-wider text-[#7A1F2B] dark:text-[#E26D7B]">
                  Fraud Reports
                </p>
                <p className="font-display text-3xl font-bold tabular-nums">
                  {summary.fraudReportsCount}
                </p>
                <p className="text-xs text-[#4B5568] dark:text-[#C7B99E]">Total filed cases</p>
              </div>

              <div className="notary-card p-5 space-y-1">
                <p className="font-stamp text-[11px] uppercase tracking-wider text-[#7A1F2B] dark:text-[#E26D7B]">
                  Blacklisted Active
                </p>
                <p className="font-display text-3xl font-bold tabular-nums">
                  {summary.blacklistedCount}
                </p>
                <p className="text-xs text-[#4B5568] dark:text-[#C7B99E]">Active sanctions</p>
              </div>

              <div className="notary-card p-5 space-y-1">
                <p className="font-stamp text-[11px] uppercase tracking-wider text-[#8E6C27] dark:text-[#D4AF63]">
                  Pending Reviews
                </p>
                <p className="font-display text-3xl font-bold tabular-nums">
                  {summary.pendingReviews}
                </p>
                <p className="text-xs text-[#4B5568] dark:text-[#C7B99E]">
                  Acceptance rate {summary.acceptanceRate}%
                </p>
              </div>
            </div>

            {/* Quick Navigation Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                {
                  to: '/admin/fraud',
                  icon: Flag,
                  tag: `${summary.fraudReportsCount} Cases`,
                  title: 'Fraud Investigation',
                  desc: 'Case view with offer, evidence & audit trail',
                },
                {
                  to: '/admin/blacklist',
                  icon: AlertOctagon,
                  tag: `${summary.blacklistedCount} Active`,
                  title: 'Blacklist & Appeals',
                  desc: 'Sanctions & appeal uphold / reversal',
                },
                {
                  to: '/admin/governance',
                  icon: Building2,
                  tag: 'Integrity Checks',
                  title: 'Approvals & Audit',
                  desc: 'Verify companies, HR, audit & ledger chains',
                },
                {
                  to: '/admin/decisions',
                  icon: Gavel,
                  tag: 'Immutable Log',
                  title: 'Decisions Log',
                  desc: 'All governance decisions with reasons',
                },
              ].map((card) => {
                const Icon = card.icon;
                return (
                  <Link
                    key={card.to}
                    to={card.to}
                    className="notary-card p-5 hover:border-[#7A1F2B] dark:hover:border-[#D4AF63] transition-colors flex flex-col justify-between gap-3 group"
                  >
                    <div className="space-y-1">
                      <span className="inline-flex items-center gap-1.5 font-stamp text-[11px] uppercase text-[#7A1F2B] dark:text-[#D4AF63]">
                        <Icon className="w-4 h-4" />
                        {card.tag}
                      </span>
                      <h2 className="font-display text-lg font-bold">{card.title}</h2>
                      <p className="text-xs text-[#4B5568] dark:text-[#C7B99E]">{card.desc}</p>
                    </div>
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#8E6C27] dark:text-[#D4AF63]">
                      Open Console
                      <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
                    </span>
                  </Link>
                );
              })}
            </div>

            {/* Top Recruiters Table */}
            <div className="notary-card p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-xl font-bold flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-[#4F6F52] dark:text-[#8DC092]" />
                  Top Verified Recruiters
                </h2>
                <Link
                  to="/transparency"
                  className="text-xs font-medium text-[#7A1F2B] dark:text-[#D4AF63] hover:underline"
                >
                  Open Full Transparency Charts →
                </Link>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-[#B8913F]/30 text-xs font-stamp uppercase text-[#8E6C27] dark:text-[#D4AF63]">
                    <tr>
                      <th className="py-2.5 px-3">Company</th>
                      <th className="py-2.5 px-3">Verified Offers</th>
                      <th className="py-2.5 px-3">Average CTC</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#B8913F]/20 tabular-nums">
                    {summary.topRecruiters.map((r) => (
                      <tr key={r.companyName}>
                        <td className="py-2.5 px-3 font-semibold">{r.companyName}</td>
                        <td className="py-2.5 px-3">{r.verifiedCount}</td>
                        <td className="py-2.5 px-3">{formatCurrency(r.avgCtc, 'INR')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
      </div>
    </DashboardLayout>
  );
}
