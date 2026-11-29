import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Clock, XCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import { ConfirmModal } from '../../components/ConfirmModal.tsx';
import { DashboardLayout } from '../../components/DashboardLayout.tsx';
import { EmptyState } from '../../components/EmptyState.tsx';
import { DashboardSkeleton } from '../../components/Skeleton.tsx';
import { api } from '../../services/api.ts';
import { HRMemberItem, HRVerificationStatus } from '../../types/index.ts';
import { formatDate, getErrorMessage } from '../../utils/format.ts';

export function CompanyHRTeamPage() {
  const [members, setMembers] = useState<HRMemberItem[]>([]);
  const [filterStatus, setFilterStatus] = useState<'all' | HRVerificationStatus>('all');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [rejectTarget, setRejectTarget] = useState<HRMemberItem | null>(null);

  const loadMembers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.listHRMembers(
        filterStatus === 'all' ? undefined : filterStatus
      );
      setMembers(res.users || []);
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Failed to load HR team roster'));
    } finally {
      setLoading(false);
    }
  }, [filterStatus]);

  useEffect(() => {
    loadMembers();
  }, [loadMembers]);

  const handleVerify = async (member: HRMemberItem, status: 'approved' | 'rejected') => {
    setBusyId(member._id);
    try {
      await api.verifyHRMember(member._id, status);
      toast.success(
        status === 'approved'
          ? `${member.name} approved as Verified HR`
          : `${member.name} HR verification rejected`
      );
      setRejectTarget(null);
      await loadMembers();
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Could not update HR status'));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <DashboardLayout
      pageTitle="HR Team Management"
      pageSubtitle="Approve or reject HR recruiters registered under your corporate domain"
    >
      <div className="space-y-5">
        <div className="inline-flex rounded border border-[#B8913F]/45 bg-[#FBF7EC] dark:bg-[#1E1712] p-1 gap-1">
          {(['all', 'pending', 'approved', 'rejected'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilterStatus(tab)}
              className={`px-3.5 py-1.5 rounded text-xs font-medium capitalize transition-colors cursor-pointer ${
                filterStatus === tab
                  ? 'bg-[#7A1F2B] text-[#F5EFE0]'
                  : 'text-[#4B5568] dark:text-[#C7B99E]'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        {loading ? (
          <DashboardSkeleton />
        ) : members.length === 0 ? (
          <EmptyState
            title="No HR members in this view"
            description="When HR recruiters register and select your company, they appear here in Pending status for your approval."
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {members.map((m) => (
              <div key={m._id} className="notary-card p-5 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-display text-lg font-bold">{m.name}</p>
                    <p className="text-xs text-[#4B5568] dark:text-[#C7B99E]">{m.email}</p>
                    <p className="text-[11px] text-[#8E6C27] dark:text-[#D4AF63] mt-1">
                      {m.designation || 'HR Recruiter'} · Joined {formatDate(m.createdAt)}
                    </p>
                  </div>

                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded border font-stamp text-[11px] uppercase ${
                      m.hrVerificationStatus === 'approved'
                        ? 'border-[#4F6F52] text-[#3B573E] dark:text-[#8DC092] bg-[#4F6F52]/10'
                        : m.hrVerificationStatus === 'rejected'
                        ? 'border-[#7A1F2B] text-[#7A1F2B] dark:text-[#E26D7B] bg-[#7A1F2B]/10'
                        : 'border-[#B8913F] text-[#8E6C27] dark:text-[#D4AF63] bg-[#B8913F]/10'
                    }`}
                  >
                    {m.hrVerificationStatus === 'approved' ? (
                      <CheckCircle2 className="w-3 h-3" />
                    ) : m.hrVerificationStatus === 'rejected' ? (
                      <XCircle className="w-3 h-3" />
                    ) : (
                      <Clock className="w-3 h-3" />
                    )}
                    {m.hrVerificationStatus}
                  </span>
                </div>

                <div className="flex items-center gap-2 pt-2 border-t border-[#B8913F]/25">
                  {m.hrVerificationStatus !== 'approved' && (
                    <button
                      type="button"
                      disabled={busyId === m._id}
                      onClick={() => handleVerify(m, 'approved')}
                      className="px-3.5 py-1.5 rounded bg-[#4F6F52] hover:bg-[#3F5A42] text-[#F5EFE0] text-xs font-medium cursor-pointer disabled:opacity-50"
                    >
                      Approve HR
                    </button>
                  )}
                  {m.hrVerificationStatus !== 'rejected' && (
                    <button
                      type="button"
                      disabled={busyId === m._id}
                      onClick={() => setRejectTarget(m)}
                      className="px-3.5 py-1.5 rounded border border-[#7A1F2B]/55 text-[#7A1F2B] dark:text-[#E26D7B] hover:bg-[#7A1F2B]/10 text-xs font-medium cursor-pointer disabled:opacity-50"
                    >
                      Reject
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <ConfirmModal
        open={Boolean(rejectTarget)}
        title={`Reject HR verification for ${rejectTarget?.name || ''}?`}
        description="Rejected HR accounts cannot issue offers or request candidate compensation consent."
        confirmLabel="Reject HR"
        destructive
        loading={Boolean(busyId)}
        onCancel={() => setRejectTarget(null)}
        onConfirm={() => {
          if (rejectTarget) return handleVerify(rejectTarget, 'rejected');
          return undefined;
        }}
      />
    </DashboardLayout>
  );
}
