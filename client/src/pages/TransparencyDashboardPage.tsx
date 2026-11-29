import { memo, useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react';
import {
  BarChart3,
  CheckCircle2,
  Lock,
  PieChart as PieChartIcon,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import toast from 'react-hot-toast';
import { DashboardLayout } from '../components/DashboardLayout.tsx';
import { CornerFlourishes } from '../components/SignetLogo.tsx';
import { DashboardSkeleton } from '../components/Skeleton.tsx';
import { useTheme } from '../context/ThemeContext.tsx';
import { useDebounce } from '../hooks/useDebounce.ts';
import { api } from '../services/api.ts';
import {
  AnalyticsOverview,
  MarketBenchmarkItem,
  SuppressedBenchmarkItem,
} from '../types/index.ts';
import { formatCurrency, formatExactCurrency, getErrorMessage } from '../utils/format.ts';

const VINTAGE_COLORS = ['#7A1F2B', '#4F6F52', '#B8913F', '#1B2A41', '#8E6C27', '#5E3A2E'];

const STATUS_COLORS: Record<string, string> = {
  Verified: '#4F6F52',
  'Pending Verification': '#B8913F',
  Rejected: '#7A1F2B',
  Expired: '#6B7280',
};

const TransparencyChartsGrid = memo(function TransparencyChartsGrid({
  overview,
  splitChartData,
  axisColor,
  gridColor,
  tooltipStyle,
}: {
  overview: AnalyticsOverview;
  splitChartData: Array<{ name: string; value: number }>;
  axisColor: string;
  gridColor: string;
  tooltipStyle: CSSProperties;
}) {
  return (
    <>
      {/* Row 1: Verified Offers by Company & Average CTC by Role */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="notary-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-[#7A1F2B] dark:text-[#D4AF63]" />
              Verified Offers by Company
            </h2>
            <span className="font-stamp text-[10px] uppercase text-[#8E6C27] dark:text-[#D4AF63]">
              Count
            </span>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <BarChart data={overview.verifiedByCompany}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                <XAxis dataKey="companyName" tick={{ fill: axisColor, fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fill: axisColor, fontSize: 11 }} />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="count" name="Verified Offers" fill="#7A1F2B" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="notary-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-[#4F6F52] dark:text-[#8DC092]" />
              Average CTC & Count by Role
            </h2>
            <span className="font-stamp text-[10px] uppercase text-[#8E6C27] dark:text-[#D4AF63]">
              INR Mean
            </span>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <BarChart data={overview.verifiedByRole}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                <XAxis dataKey="role" tick={{ fill: axisColor, fontSize: 10 }} />
                <YAxis
                  tickFormatter={(v) => `${Math.round(Number(v) / 100000)}L`}
                  tick={{ fill: axisColor, fontSize: 11 }}
                />
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(val, name) =>
                    name === 'Average CTC'
                      ? [formatCurrency(Number(val ?? 0), 'INR'), String(name)]
                      : [val ?? 0, String(name ?? '')]
                  }
                />
                <Bar dataKey="avgCtc" name="Average CTC" fill="#B8913F" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Row 2: CTC Distribution, Offers by Status, Fixed vs Variable */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="notary-card p-5 space-y-3">
          <h2 className="font-display text-lg font-bold">CTC Distribution Bands</h2>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <BarChart data={overview.ctcDistribution}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                <XAxis dataKey="label" tick={{ fill: axisColor, fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fill: axisColor, fontSize: 11 }} />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="count" name="Offers" fill="#4F6F52" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="notary-card p-5 space-y-3">
          <h2 className="font-display text-lg font-bold flex items-center gap-2">
            <PieChartIcon className="w-4 h-4 text-[#7A1F2B] dark:text-[#D4AF63]" />
            Offers by Status
          </h2>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <PieChart>
                <Pie
                  data={overview.offersByStatus}
                  dataKey="count"
                  nameKey="status"
                  cx="50%"
                  cy="50%"
                  innerRadius={45}
                  outerRadius={76}
                  paddingAngle={3}
                >
                  {overview.offersByStatus.map((entry, idx) => (
                    <Cell
                      key={entry.status}
                      fill={
                        STATUS_COLORS[entry.status] ||
                        VINTAGE_COLORS[idx % VINTAGE_COLORS.length]
                      }
                    />
                  ))}
                </Pie>
                <Tooltip contentStyle={tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="notary-card p-5 space-y-3">
          <h2 className="font-display text-lg font-bold">Fixed vs Variable Pay Split</h2>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <PieChart>
                <Pie
                  data={splitChartData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={45}
                  outerRadius={76}
                  paddingAngle={3}
                >
                  <Cell fill="#1B2A41" />
                  <Cell fill="#B8913F" />
                </Pie>
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(val) => [`${val ?? 0}%`, 'Share']}
                />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Row 3: Monthly Trend + Verified by Role Count */}
      <div className="notary-card p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-bold flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-[#7A1F2B] dark:text-[#D4AF63]" />
            Monthly Offer Volume & Verification Trend
          </h2>
          <span className="font-stamp text-[10px] uppercase text-[#8E6C27] dark:text-[#D4AF63]">
            Chronological
          </span>
        </div>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <AreaChart data={overview.monthlyTrend}>
              <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
              <XAxis dataKey="month" tick={{ fill: axisColor, fontSize: 11 }} />
              <YAxis allowDecimals={false} tick={{ fill: axisColor, fontSize: 11 }} />
              <Tooltip contentStyle={tooltipStyle} />
              <Legend wrapperStyle={{ fontSize: '11px' }} />
              <Area
                type="monotone"
                dataKey="total"
                name="Total Offers"
                stroke="#B8913F"
                fill="#B8913F"
                fillOpacity={0.22}
              />
              <Area
                type="monotone"
                dataKey="verified"
                name="Verified Offers"
                stroke="#4F6F52"
                fill="#4F6F52"
                fillOpacity={0.35}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>
    </>
  );
});

export function TransparencyDashboardPage() {
  const { isDark } = useTheme();
  const [loading, setLoading] = useState(true);
  const [overview, setOverview] = useState<AnalyticsOverview | null>(null);
  const [benchmarks, setBenchmarks] = useState<MarketBenchmarkItem[]>([]);
  const [suppressedRoles, setSuppressedRoles] = useState<SuppressedBenchmarkItem[]>([]);
  const [kMin, setKMin] = useState(3);
  const [roleFilter, setRoleFilter] = useState('');
  const debouncedRoleFilter = useDebounce(roleFilter, 300);

  const axisColor = useMemo(() => (isDark ? '#C7B99E' : '#4B5568'), [isDark]);
  const gridColor = useMemo(
    () => (isDark ? 'rgba(212, 175, 99, 0.16)' : 'rgba(184, 145, 63, 0.25)'),
    [isDark]
  );
  const tooltipStyle = useMemo(
    () => ({
      backgroundColor: isDark ? '#1E1712' : '#FBF7EC',
      borderColor: 'rgba(184, 145, 63, 0.6)',
      color: isDark ? '#F5EFE0' : '#1B2A41',
      fontSize: '12px',
    }),
    [isDark]
  );

  useEffect(() => {
    let active = true;
    api
      .getBenchmarks()
      .then((bmRes) => {
        if (!active) return;
        setBenchmarks(bmRes.benchmarks || []);
        setSuppressedRoles(bmRes.suppressedRoles || []);
        setKMin(bmRes.kAnonymityMinimum || 3);
      })
      .catch(() => {
        // Overview handler reports analytics errors
      });
    return () => {
      active = false;
    };
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const ovRes = await api.getAnalyticsOverview(
        debouncedRoleFilter.trim() ? { role: debouncedRoleFilter.trim() } : undefined
      );
      setOverview(ovRes.overview);
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Could not load transparency analytics'));
    } finally {
      setLoading(false);
    }
  }, [debouncedRoleFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const splitChartData = useMemo(
    () =>
      overview
        ? [
            { name: 'Fixed Pay', value: overview.fixedVsVariableSplit.fixedPercent },
            { name: 'Variable Pay', value: overview.fixedVsVariableSplit.variablePercent },
          ]
        : [],
    [overview]
  );

  return (
    <DashboardLayout
      pageTitle="Recruitment Transparency Dashboard"
      pageSubtitle="Aggregated offer analytics & k-anonymous market benchmarks — zero confidential personal data exposed"
    >
      <div className="space-y-6">
        {/* Filter Bar */}
        <div className="notary-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-[#4B5568] dark:text-[#C7B99E]">
            <ShieldCheck className="w-4 h-4 text-[#4F6F52] dark:text-[#8DC092] shrink-0" />
            <span>
              Privacy-Preserving Aggregates · Benchmarks require {kMin}+ verified offers per role
            </span>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              placeholder="Filter overview by role..."
              aria-label="Filter analytics by role"
              className="px-3 py-1.5 rounded border border-[#B8913F]/45 bg-[#F5EFE0] dark:bg-[#15100C] text-xs"
            />
            {roleFilter && (
              <button
                type="button"
                onClick={() => setRoleFilter('')}
                className="text-xs text-[#7A1F2B] dark:text-[#D4AF63] hover:underline cursor-pointer"
              >
                Reset
              </button>
            )}
          </div>
        </div>

        {loading || !overview ? (
          <DashboardSkeleton />
        ) : (
          <>
            {/* Top Summary Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="notary-card p-5 space-y-1">
                <p className="font-stamp text-[11px] uppercase tracking-wider text-[#8E6C27] dark:text-[#D4AF63]">
                  Total Offers Indexed
                </p>
                <p className="font-display text-3xl font-bold tabular-nums">
                  {overview.totalOffers}
                </p>
                <p className="text-xs text-[#4B5568] dark:text-[#C7B99E]">Scoped ledger dataset</p>
              </div>
              <div className="notary-card p-5 space-y-1">
                <p className="font-stamp text-[11px] uppercase tracking-wider text-[#4F6F52] dark:text-[#8DC092]">
                  Verified & Sealed
                </p>
                <p className="font-display text-3xl font-bold tabular-nums">
                  {overview.verifiedCount}
                </p>
                <p className="text-xs text-[#4B5568] dark:text-[#C7B99E]">
                  {overview.totalOffers > 0
                    ? `${Math.round((overview.verifiedCount / overview.totalOffers) * 100)}% verification ratio`
                    : '0% verification ratio'}
                </p>
              </div>
              <div className="notary-card p-5 space-y-1">
                <p className="font-stamp text-[11px] uppercase tracking-wider text-[#7A1F2B] dark:text-[#E26D7B]">
                  Acceptance Rate
                </p>
                <p className="font-display text-3xl font-bold tabular-nums">
                  {overview.acceptanceRate}%
                </p>
                <p className="text-xs text-[#4B5568] dark:text-[#C7B99E]">
                  Accepted / Joined vs Declined
                </p>
              </div>
              <div className="notary-card p-5 space-y-1">
                <p className="font-stamp text-[11px] uppercase tracking-wider text-[#8E6C27] dark:text-[#D4AF63]">
                  Fixed vs Variable
                </p>
                <p className="font-display text-3xl font-bold tabular-nums">
                  {overview.fixedVsVariableSplit.fixedPercent}% /{' '}
                  {overview.fixedVsVariableSplit.variablePercent}%
                </p>
                <p className="text-xs text-[#4B5568] dark:text-[#C7B99E]">
                  Average verified pay split
                </p>
              </div>
            </div>

            <TransparencyChartsGrid
              overview={overview}
              splitChartData={splitChartData}
              axisColor={axisColor}
              gridColor={gridColor}
              tooltipStyle={tooltipStyle}
            />

            {/* K-Anonymous Market Benchmarks */}
            <div className="relative notary-card p-6 space-y-4">
              <CornerFlourishes />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-stamp text-[11px] uppercase tracking-wider text-[#8E6C27] dark:text-[#D4AF63]">
                    k-Anonymity Privacy Shield (n &ge; {kMin})
                  </p>
                  <h2 className="font-display text-2xl font-bold">
                    Anonymized Market Compensation Benchmarks
                  </h2>
                </div>
                <span className="inline-flex items-center gap-1.5 text-xs text-[#3B573E] dark:text-[#8DC092] font-medium">
                  <CheckCircle2 className="w-4 h-4" />
                  Company & individual identities stripped
                </span>
              </div>

              {benchmarks.length === 0 && suppressedRoles.length === 0 ? (
                <p className="text-sm text-[#4B5568] dark:text-[#C7B99E]">
                  Not enough data to protect privacy.
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                  {benchmarks.map((bm) => (
                    <div
                      key={bm.role}
                      className="p-4 rounded border border-[#B8913F]/40 bg-[#F5EFE0] dark:bg-[#15100C] space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-display font-bold text-base leading-snug">{bm.role}</h3>
                        <span className="font-stamp text-[10px] text-[#4F6F52] dark:text-[#8DC092] shrink-0">
                          n={bm.sampleSize}
                        </span>
                      </div>
                      <div className="space-y-1 text-xs tabular-nums">
                        <div className="flex justify-between">
                          <span className="text-[#4B5568] dark:text-[#C7B99E]">Min CTC</span>
                          <span className="font-medium">{formatExactCurrency(bm.minCtc, 'INR')}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#4B5568] dark:text-[#C7B99E]">Median CTC</span>
                          <span className="font-bold text-[#7A1F2B] dark:text-[#D4AF63]">
                            {formatExactCurrency(bm.medianCtc, 'INR')}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#4B5568] dark:text-[#C7B99E]">Max CTC</span>
                          <span className="font-medium">{formatExactCurrency(bm.maxCtc, 'INR')}</span>
                        </div>
                        <div className="flex justify-between pt-1 border-t border-[#B8913F]/20">
                          <span className="text-[#4B5568] dark:text-[#C7B99E]">Avg Fixed Split</span>
                          <span className="font-semibold">{bm.avgFixedRatioPercent}%</span>
                        </div>
                      </div>
                    </div>
                  ))}

                  {suppressedRoles.map((sr) => (
                    <div
                      key={sr.role}
                      className="p-4 rounded border border-dashed border-[#B8913F]/45 bg-[#ECE3CE]/50 dark:bg-[#15100C]/60 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-display font-bold text-base leading-snug">{sr.role}</h3>
                        <span className="font-stamp text-[10px] text-[#8E6C27] dark:text-[#D4AF63] shrink-0">
                          n={sr.sampleSize}
                        </span>
                      </div>
                      <p className="text-xs text-[#7A1F2B] dark:text-[#E26D7B] inline-flex items-center gap-1.5 leading-relaxed">
                        <Lock className="w-3.5 h-3.5 shrink-0" />
                        {sr.message || 'Not enough data to protect privacy'}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </DashboardLayout>
  );
}
