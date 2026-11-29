import { useCallback, useEffect, useState } from 'react';
import { Award, Scale } from 'lucide-react';
import toast from 'react-hot-toast';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { DashboardLayout } from '../../components/DashboardLayout.tsx';
import { EmptyState } from '../../components/EmptyState.tsx';
import { CornerFlourishes } from '../../components/SignetLogo.tsx';
import { DashboardSkeleton } from '../../components/Skeleton.tsx';
import { useTheme } from '../../context/ThemeContext.tsx';
import { api } from '../../services/api.ts';
import { ComparedOfferItem, OfferRecord } from '../../types/index.ts';
import {
  formatCurrency,
  formatDate,
  formatExactCurrency,
  getErrorMessage,
} from '../../utils/format.ts';

export function CandidateComparePage() {
  const { isDark } = useTheme();
  const [verifiedOffers, setVerifiedOffers] = useState<OfferRecord[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [comparison, setComparison] = useState<{
    bestValueOfferId: string;
    offers: ComparedOfferItem[];
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [comparing, setComparing] = useState(false);

  const runCompare = useCallback(async (ids: string[]) => {
    if (ids.length < 2 || ids.length > 4) {
      toast.error('Select between 2 and 4 Verified offers to compare.');
      return;
    }
    setComparing(true);
    try {
      const res = await api.compareOffers(ids);
      setComparison({
        bestValueOfferId: res.bestValueOfferId,
        offers: res.offers || [],
      });
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Comparison failed'));
    } finally {
      setComparing(false);
    }
  }, []);

  useEffect(() => {
    const init = async () => {
      setLoading(true);
      try {
        const res = await api.getMyOffers();
        const verified = (res.offers || []).filter((o: OfferRecord) => o.status === 'Verified');
        setVerifiedOffers(verified);
        if (verified.length >= 2) {
          const initial = verified.slice(0, Math.min(3, verified.length)).map((o: OfferRecord) => o.offerId);
          setSelectedIds(initial);
          await runCompare(initial);
        }
      } catch (err: unknown) {
        toast.error(getErrorMessage(err, 'Failed to load verified offers'));
      } finally {
        setLoading(false);
      }
    };
    init();
  }, [runCompare]);

  const toggleOffer = (offerId: string) => {
    setSelectedIds((prev) => {
      if (prev.includes(offerId)) {
        return prev.filter((id) => id !== offerId);
      }
      if (prev.length >= 4) {
        toast.error('You can compare at most 4 offers at a time.');
        return prev;
      }
      return [...prev, offerId];
    });
  };

  const chartData =
    comparison?.offers.map((o) => ({
      name: `${o.companyName.split(' ')[0]} (${o.offerId.slice(-4)})`,
      'Total CTC': o.ctc,
      'Fixed Pay': o.fixedPay,
      'Est. Annual In-Hand': o.estimatedAnnualInHand,
    })) || [];

  return (
    <DashboardLayout
      pageTitle="Offer Comparison & In-Hand Calculator"
      pageSubtitle="Compare 2 to 4 Verified offers side by side with estimated monthly take-home"
    >
      {loading ? (
        <DashboardSkeleton />
      ) : verifiedOffers.length < 2 ? (
        <EmptyState
          title="At least 2 Verified offers required"
          description="You currently have fewer than two Verified offers in your vault. Once additional letters are verified, you can compare CTC, fixed base, and take-home estimates side by side."
          actionLabel="View My Offers"
          actionTo="/candidate/offers"
        />
      ) : (
        <div className="space-y-6">
          {/* Selector Panel */}
          <div className="notary-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold flex items-center gap-2">
                  <Scale className="w-5 h-5 text-[#7A1F2B] dark:text-[#D4AF63]" />
                  Select Verified Offers ({selectedIds.length}/4)
                </h2>
                <p className="text-xs text-[#4B5568] dark:text-[#C7B99E]">
                  Pick 2 to 4 verified offers and click Compare.
                </p>
              </div>
              <button
                type="button"
                disabled={comparing || selectedIds.length < 2}
                onClick={() => runCompare(selectedIds)}
                className="px-4 py-2 rounded bg-[#7A1F2B] hover:bg-[#621822] text-[#F5EFE0] text-xs font-medium cursor-pointer disabled:opacity-50"
              >
                {comparing ? 'Calculating...' : 'Compare Selected'}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {verifiedOffers.map((o) => {
                const checked = selectedIds.includes(o.offerId);
                return (
                  <label
                    key={o._id}
                    className={`p-3 rounded border cursor-pointer transition-colors ${
                      checked
                        ? 'border-[#7A1F2B] bg-[#7A1F2B]/8 dark:border-[#D4AF63] dark:bg-[#D4AF63]/10'
                        : 'border-[#B8913F]/35 hover:bg-[#ECE3CE]/40 dark:hover:bg-[#292019]/40'
                    }`}
                  >
                    <div className="flex items-start gap-2">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleOffer(o.offerId)}
                        className="mt-1"
                      />
                      <div className="min-w-0 text-xs">
                        <p className="font-stamp text-[#8E6C27] dark:text-[#D4AF63]">{o.offerId}</p>
                        <p className="font-semibold truncate">{o.companyName}</p>
                        <p className="text-[#4B5568] dark:text-[#C7B99E] truncate">{o.role}</p>
                        <p className="font-semibold tabular-nums mt-1">
                          {formatCurrency(o.ctc, o.currency)}
                        </p>
                      </div>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>

          {comparison && comparison.offers.length >= 2 && (
            <>
              {/* Best Value Highlights + Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                {comparison.offers.map((item) => {
                  const isBest = item.offerId === comparison.bestValueOfferId;
                  return (
                    <div
                      key={item.offerId}
                      className={`relative notary-card p-5 space-y-3 ${
                        isBest ? 'ring-2 ring-[#4F6F52] dark:ring-[#8DC092]' : ''
                      }`}
                    >
                      {isBest && <CornerFlourishes />}
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-stamp text-xs text-[#8E6C27] dark:text-[#D4AF63]">
                          {item.offerId}
                        </span>
                        {isBest && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-stamp uppercase text-[#3B573E] dark:text-[#8DC092] font-bold">
                            <Award className="w-3.5 h-3.5" />
                            Best Value
                          </span>
                        )}
                      </div>
                      <div>
                        <h3 className="font-display text-lg font-bold">{item.companyName}</h3>
                        <p className="text-xs text-[#4B5568] dark:text-[#C7B99E]">
                          {item.role} · {item.location}
                        </p>
                      </div>
                      <div className="pt-2 border-t border-[#B8913F]/25 space-y-1 text-xs">
                        <div className="flex justify-between">
                          <span className="text-[#4B5568] dark:text-[#C7B99E]">Monthly In-Hand</span>
                          <span className="font-bold text-sm text-[#4F6F52] dark:text-[#8DC092] tabular-nums">
                            {formatExactCurrency(item.estimatedMonthlyInHand, item.currency)}/mo
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#4B5568] dark:text-[#C7B99E]">Total CTC</span>
                          <span className="font-semibold tabular-nums">
                            {formatCurrency(item.ctc, item.currency)}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Recharts Grouped Bar Comparison */}
              <div className="notary-card p-6 space-y-4">
                <h3 className="font-display text-lg font-bold">
                  Compensation Breakdown Comparison
                </h3>
                <div className="w-full h-72">
                  <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                    <BarChart data={chartData} margin={{ top: 8, right: 16, left: 10, bottom: 8 }}>
                      <CartesianGrid
                        strokeDasharray="3 3"
                        stroke={isDark ? 'rgba(212,175,99,0.16)' : 'rgba(184,145,63,0.22)'}
                      />
                      <XAxis dataKey="name" tick={{ fontSize: 12, fill: isDark ? '#C7B99E' : '#4B5568' }} />
                      <YAxis
                        tickFormatter={(val: number) => `${(val / 100000).toFixed(0)}L`}
                        tick={{ fontSize: 12, fill: isDark ? '#C7B99E' : '#4B5568' }}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: isDark ? '#1E1712' : '#FBF7EC',
                          borderColor: 'rgba(184, 145, 63, 0.6)',
                          color: isDark ? '#F5EFE0' : '#1B2A41',
                          fontSize: '12px',
                        }}
                        formatter={(value) => formatExactCurrency(Number(value ?? 0), 'INR')}
                      />
                      <Legend wrapperStyle={{ fontSize: '12px' }} />
                      <Bar dataKey="Total CTC" fill="#7A1F2B" radius={[3, 3, 0, 0]} />
                      <Bar dataKey="Fixed Pay" fill={isDark ? '#D4AF63' : '#1B2A41'} radius={[3, 3, 0, 0]} />
                      <Bar dataKey="Est. Annual In-Hand" fill="#4F6F52" radius={[3, 3, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Side-by-side Table */}
              <div className="notary-card overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-[#B8913F]/30 text-xs font-stamp uppercase tracking-wider text-[#8E6C27] dark:text-[#D4AF63]">
                    <tr>
                      <th className="py-3 px-4">Offer</th>
                      <th className="py-3 px-4">Total CTC</th>
                      <th className="py-3 px-4">Fixed Pay</th>
                      <th className="py-3 px-4">Variable</th>
                      <th className="py-3 px-4">Joining Bonus</th>
                      <th className="py-3 px-4">Est. Annual In-Hand</th>
                      <th className="py-3 px-4">Joining Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#B8913F]/20 tabular-nums">
                    {comparison.offers.map((item) => (
                      <tr key={item.offerId}>
                        <td className="py-3 px-4">
                          <span className="font-stamp text-xs block text-[#8E6C27] dark:text-[#D4AF63]">
                            {item.offerId}
                          </span>
                          <span className="font-semibold">{item.companyName}</span>
                          <span className="block text-xs text-[#4B5568] dark:text-[#C7B99E]">
                            {item.role}
                          </span>
                        </td>
                        <td className="py-3 px-4 font-semibold">
                          {formatExactCurrency(item.ctc, item.currency)}
                        </td>
                        <td className="py-3 px-4">
                          {formatExactCurrency(item.fixedPay, item.currency)}
                        </td>
                        <td className="py-3 px-4">
                          {formatExactCurrency(item.variablePay, item.currency)}
                        </td>
                        <td className="py-3 px-4">
                          {formatExactCurrency(item.joiningBonus, item.currency)}
                        </td>
                        <td className="py-3 px-4 font-semibold text-[#4F6F52] dark:text-[#8DC092]">
                          {formatExactCurrency(item.estimatedAnnualInHand, item.currency)}
                        </td>
                        <td className="py-3 px-4 text-xs">{formatDate(item.joiningDate)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}
    </DashboardLayout>
  );
}
