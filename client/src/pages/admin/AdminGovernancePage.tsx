import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Link2,
  RefreshCw,
  Search,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { DashboardLayout } from '../../components/DashboardLayout.tsx';
import { DashboardSkeleton } from '../../components/Skeleton.tsx';
import { useDebounce } from '../../hooks/useDebounce.ts';
import { api } from '../../services/api.ts';
import { AuditLogItem, CompanySummary, HRMemberItem } from '../../types/index.ts';
import { formatDateTime, getErrorMessage } from '../../utils/format.ts';

const AuditLogRow = React.memo(function AuditLogRow({ log }: { log: AuditLogItem }) {
  return (
    <tr>
      <td className="py-2.5 px-3 font-stamp tabular-nums">#{log.sequence}</td>
      <td className="py-2.5 px-3 font-stamp text-[#7A1F2B] dark:text-[#D4AF63]">
        {log.action}
      </td>
      <td className="py-2.5 px-3">
        <span className="font-medium">{log.actorEmail}</span>
        <span className="block text-[10px] text-[#4B5568] dark:text-[#C7B99E]">
          {log.actorRole}
        </span>
      </td>
      <td className="py-2.5 px-3">
        {log.targetType}: <span className="font-mono">{log.targetId}</span>
      </td>
      <td className="py-2.5 px-3 font-mono text-[10px] text-[#4B5568] dark:text-[#C7B99E]">
        {log.hash.slice(0, 14)}…
      </td>
      <td className="py-2.5 px-3 whitespace-nowrap">
        {formatDateTime(log.createdAt)}
      </td>
    </tr>
  );
});

export function AdminGovernancePage() {
  const [loading, setLoading] = useState(true);
  const [companies, setCompanies] = useState<CompanySummary[]>([]);
  const [hrMembers, setHrMembers] = useState<HRMemberItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);

  const [actionFilter, setActionFilter] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [auditSearch, setAuditSearch] = useState('');
  const debouncedAuditSearch = useDebounce(auditSearch, 300);

  const [auditStatus, setAuditStatus] = useState<{
    statusText: string;
    valid: boolean;
    totalLogs: number;
  } | null>(null);
  const [ledgerStatus, setLedgerStatus] = useState<{
    valid: boolean;
    totalBlocks: number;
  } | null>(null);
  const [checkingIntegrity, setCheckingIntegrity] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadApprovals = useCallback(async () => {
    const [compRes, hrRes] = await Promise.all([api.listCompanies(), api.listHRMembers()]);
    setCompanies(compRes.companies || []);
    setHrMembers(hrRes.users || []);
  }, []);

  const loadAuditLogs = useCallback(async () => {
    const audRes = await api.listAuditLogs({
      action: actionFilter || undefined,
      actorRole: roleFilter || undefined,
      limit: 150,
    });
    setAuditLogs(audRes.logs || []);
  }, [actionFilter, roleFilter]);

  useEffect(() => {
    let active = true;
    loadApprovals()
      .catch((err: unknown) => {
        if (active) toast.error(getErrorMessage(err, 'Could not load company & HR approvals'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [loadApprovals]);

  useEffect(() => {
    let active = true;
    loadAuditLogs().catch((err: unknown) => {
      if (active) toast.error(getErrorMessage(err, 'Could not load audit trail'));
    });
    return () => {
      active = false;
    };
  }, [loadAuditLogs]);

  const handleVerifyCompany = async (
    comp: CompanySummary,
    status: 'verified' | 'rejected'
  ) => {
    setBusyId(comp._id);
    try {
      await api.verifyCompany(
        comp._id,
        status,
        status === 'verified'
          ? 'Approved via Placement Coordinator verification check'
          : 'Rejected corporate dossier'
      );
      toast.success(`${comp.name} marked as ${status}`);
      await Promise.all([loadApprovals(), loadAuditLogs()]);
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Company verification failed'));
    } finally {
      setBusyId(null);
    }
  };

  const handleVerifyHR = async (hr: HRMemberItem, status: 'approved' | 'rejected') => {
    setBusyId(hr._id);
    try {
      await api.verifyHRMember(hr._id, status);
      toast.success(`${hr.name} HR status updated to ${status}`);
      await Promise.all([loadApprovals(), loadAuditLogs()]);
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'HR verification failed'));
    } finally {
      setBusyId(null);
    }
  };

  const runIntegrityChecks = async () => {
    setCheckingIntegrity(true);
    try {
      const [aud, led] = await Promise.all([
        api.checkAuditIntegrity(),
        api.verifyLedgerChain(),
      ]);
      setAuditStatus({
        statusText: aud.statusText,
        valid: Boolean(aud.integrity?.valid),
        totalLogs: Number(aud.integrity?.totalLogs || 0),
      });
      setLedgerStatus({
        valid: Boolean(led.integrity?.valid),
        totalBlocks: Number(led.integrity?.totalBlocks || 0),
      });
      toast.success(aud.statusText);
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Integrity verification failed'));
    } finally {
      setCheckingIntegrity(false);
    }
  };

  const filteredLogs = useMemo(() => {
    const q = debouncedAuditSearch.trim().toLowerCase();
    if (!q) return auditLogs;
    return auditLogs.filter((l) =>
      `${l.sequence} ${l.action} ${l.actorEmail} ${l.targetType} ${l.targetId} ${l.details || ''}`
        .toLowerCase()
        .includes(q)
    );
  }, [auditLogs, debouncedAuditSearch]);

  const uniqueActions = useMemo(
    () => Array.from(new Set(auditLogs.map((l) => l.action))).sort(),
    [auditLogs]
  );

  return (
    <DashboardLayout
      pageTitle="Approvals, Audit Trail & Integrity"
      pageSubtitle="Approve companies & HR accounts, inspect hash-chained audit logs, and verify ledger integrity"
    >
      <div className="space-y-6">
        {/* Cryptographic Integrity Verification Bar */}
        <div className="notary-card p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-display text-lg font-bold flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-[#4F6F52] dark:text-[#8DC092]" />
              Cryptographic Chain Auditors
            </h2>
            <p className="text-xs text-[#4B5568] dark:text-[#C7B99E]">
              Verify zero tampering across the hash-chained Audit Trail and public Offer Ledger.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {auditStatus && (
              <span
                className={`px-3 py-1.5 rounded border font-stamp text-xs ${
                  auditStatus.valid
                    ? 'border-[#4F6F52] text-[#3B573E] dark:text-[#8DC092] bg-[#4F6F52]/10'
                    : 'border-[#7A1F2B] text-[#7A1F2B] dark:text-[#E26D7B] bg-[#7A1F2B]/10'
                }`}
              >
                {auditStatus.statusText} ({auditStatus.totalLogs} logs)
              </span>
            )}
            {ledgerStatus && (
              <span
                className={`px-3 py-1.5 rounded border font-stamp text-xs ${
                  ledgerStatus.valid
                    ? 'border-[#4F6F52] text-[#3B573E] dark:text-[#8DC092] bg-[#4F6F52]/10'
                    : 'border-[#7A1F2B] text-[#7A1F2B] dark:text-[#E26D7B] bg-[#7A1F2B]/10'
                }`}
              >
                Ledger: {ledgerStatus.valid ? 'OK' : 'COMPROMISED'} ({ledgerStatus.totalBlocks} blocks)
              </span>
            )}
            <button
              type="button"
              disabled={checkingIntegrity}
              onClick={runIntegrityChecks}
              className="inline-flex items-center gap-2 px-4 py-2 rounded bg-[#7A1F2B] hover:bg-[#621822] text-[#F5EFE0] text-xs font-medium cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${checkingIntegrity ? 'animate-spin' : ''}`} />
              Check Audit & Ledger Integrity
            </button>
          </div>
        </div>

        {loading ? (
          <DashboardSkeleton />
        ) : (
          <>
            {/* Company & HR Verification Panels */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Companies */}
              <div className="notary-card p-5 space-y-4">
                <h2 className="font-display text-lg font-bold flex items-center gap-2">
                  <Building2 className="w-5 h-5 text-[#7A1F2B] dark:text-[#D4AF63]" />
                  Company Verifications ({companies.length})
                </h2>
                <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
                  {companies.map((c) => (
                    <div
                      key={c._id}
                      className="p-3.5 rounded border border-[#B8913F]/35 bg-[#F5EFE0] dark:bg-[#15100C] flex flex-wrap items-center justify-between gap-3 text-xs"
                    >
                      <div>
                        <p className="font-semibold text-sm">{c.name}</p>
                        <p className="text-[#4B5568] dark:text-[#C7B99E]">
                          {c.domain} · {c.gstNumber || c.registrationNumber || 'No tax ID'}
                        </p>
                        <span className="font-stamp uppercase text-[10px] text-[#8E6C27] dark:text-[#D4AF63]">
                          Status: {c.verificationStatus}
                          {c.isBlacklisted ? ' · BLACKLISTED' : ''}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        {c.verificationStatus !== 'verified' && (
                          <button
                            type="button"
                            disabled={busyId === c._id}
                            onClick={() => handleVerifyCompany(c, 'verified')}
                            className="px-3 py-1 rounded bg-[#4F6F52] text-[#F5EFE0] font-medium cursor-pointer disabled:opacity-50"
                          >
                            Approve
                          </button>
                        )}
                        {c.verificationStatus !== 'rejected' && (
                          <button
                            type="button"
                            disabled={busyId === c._id}
                            onClick={() => handleVerifyCompany(c, 'rejected')}
                            className="px-3 py-1 rounded border border-[#7A1F2B]/55 text-[#7A1F2B] dark:text-[#E26D7B] cursor-pointer disabled:opacity-50"
                          >
                            Reject
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* HR Accounts */}
              <div className="notary-card p-5 space-y-4">
                <h2 className="font-display text-lg font-bold flex items-center gap-2">
                  <UserCheck className="w-5 h-5 text-[#4F6F52] dark:text-[#8DC092]" />
                  HR Member Approvals ({hrMembers.length})
                </h2>
                <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
                  {hrMembers.map((hr) => (
                    <div
                      key={hr._id}
                      className="p-3.5 rounded border border-[#B8913F]/35 bg-[#F5EFE0] dark:bg-[#15100C] flex flex-wrap items-center justify-between gap-3 text-xs"
                    >
                      <div>
                        <p className="font-semibold text-sm">{hr.name}</p>
                        <p className="text-[#4B5568] dark:text-[#C7B99E]">
                          {hr.email} ·{' '}
                          {typeof hr.companyId === 'object' ? hr.companyId?.name : 'Company'}
                        </p>
                        <span className="font-stamp uppercase text-[10px] text-[#8E6C27] dark:text-[#D4AF63]">
                          Status: {hr.hrVerificationStatus}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        {hr.hrVerificationStatus !== 'approved' && (
                          <button
                            type="button"
                            disabled={busyId === hr._id}
                            onClick={() => handleVerifyHR(hr, 'approved')}
                            className="px-3 py-1 rounded bg-[#4F6F52] text-[#F5EFE0] font-medium cursor-pointer disabled:opacity-50"
                          >
                            Approve
                          </button>
                        )}
                        {hr.hrVerificationStatus !== 'rejected' && (
                          <button
                            type="button"
                            disabled={busyId === hr._id}
                            onClick={() => handleVerifyHR(hr, 'rejected')}
                            className="px-3 py-1 rounded border border-[#7A1F2B]/55 text-[#7A1F2B] dark:text-[#E26D7B] cursor-pointer disabled:opacity-50"
                          >
                            Reject
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Hash-Chained Audit Log Viewer */}
            <div className="notary-card p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-display text-xl font-bold flex items-center gap-2">
                  <Link2 className="w-5 h-5 text-[#7A1F2B] dark:text-[#D4AF63]" />
                  Hash-Chained Audit Trail ({filteredLogs.length})
                </h2>
                <div className="flex flex-wrap gap-2">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-[#8E6C27] absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={auditSearch}
                      onChange={(e) => setAuditSearch(e.target.value)}
                      placeholder="Search actor, target, details..."
                      aria-label="Search audit log"
                      className="pl-8 pr-3 py-1.5 rounded border border-[#B8913F]/45 bg-[#F5EFE0] dark:bg-[#15100C] text-xs"
                    />
                  </div>
                  <select
                    value={actionFilter}
                    onChange={(e) => setActionFilter(e.target.value)}
                    aria-label="Filter by audit action"
                    className="px-2.5 py-1.5 rounded border border-[#B8913F]/45 bg-[#F5EFE0] dark:bg-[#15100C] text-xs"
                  >
                    <option value="">All Actions</option>
                    {uniqueActions.map((act) => (
                      <option key={act} value={act}>
                        {act}
                      </option>
                    ))}
                  </select>
                  <select
                    value={roleFilter}
                    onChange={(e) => setRoleFilter(e.target.value)}
                    aria-label="Filter by actor role"
                    className="px-2.5 py-1.5 rounded border border-[#B8913F]/45 bg-[#F5EFE0] dark:bg-[#15100C] text-xs"
                  >
                    <option value="">All Roles</option>
                    <option value="platform_admin">Platform Admin</option>
                    <option value="company_admin">Company Admin</option>
                    <option value="hr">HR</option>
                    <option value="candidate">Candidate</option>
                    <option value="system">System</option>
                  </select>
                </div>
              </div>

              <div className="overflow-x-auto max-h-[420px]">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#B8913F]/30 font-stamp uppercase text-[#8E6C27] dark:text-[#D4AF63]">
                    <tr>
                      <th className="py-2.5 px-3">Seq</th>
                      <th className="py-2.5 px-3">Action</th>
                      <th className="py-2.5 px-3">Actor</th>
                      <th className="py-2.5 px-3">Target</th>
                      <th className="py-2.5 px-3">Hash</th>
                      <th className="py-2.5 px-3">Timestamp</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#B8913F]/20">
                    {filteredLogs.map((log) => (
                      <AuditLogRow key={log._id} log={log} />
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
