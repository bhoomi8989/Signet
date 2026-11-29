import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  Save,
  ShieldAlert,
  UserCheck,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { Link } from 'react-router-dom';
import { DashboardLayout } from '../../components/DashboardLayout.tsx';
import { CornerFlourishes } from '../../components/SignetLogo.tsx';
import { DashboardSkeleton } from '../../components/Skeleton.tsx';
import { useAuth } from '../../context/AuthContext.tsx';
import { api } from '../../services/api.ts';
import { CompanySummary } from '../../types/index.ts';
import { getErrorMessage } from '../../utils/format.ts';

export function CompanyAdminProfilePage() {
  const { user } = useAuth();
  const companyId =
    typeof user?.companyId === 'object' ? user.companyId?._id : user?.companyId;

  const [company, setCompany] = useState<CompanySummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [name, setName] = useState('');
  const [domainsInput, setDomainsInput] = useState('');
  const [industry, setIndustry] = useState('');
  const [website, setWebsite] = useState('');
  const [registrationNumber, setRegistrationNumber] = useState('');
  const [gstNumber, setGstNumber] = useState('');
  const [cinNumber, setCinNumber] = useState('');
  const [headquarters, setHeadquarters] = useState('');

  const loadCompany = useCallback(async () => {
    if (!companyId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await api.getCompanyById(companyId);
      const c: CompanySummary = res.company;
      setCompany(c);
      setName(c.name || '');
      setDomainsInput((c.officialEmailDomains || [c.domain]).filter(Boolean).join(', '));
      setIndustry(c.industry || '');
      setWebsite(c.website || '');
      setRegistrationNumber(c.registrationNumber || '');
      setGstNumber(c.gstNumber || '');
      setCinNumber(c.cinNumber || '');
      setHeadquarters(c.headquarters || '');
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Failed to load company profile'));
    } finally {
      setLoading(false);
    }
  }, [companyId]);

  useEffect(() => {
    loadCompany();
  }, [loadCompany]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!companyId) return;
    if (name.trim().length < 2) {
      toast.error('Company name must be at least 2 characters.');
      return;
    }

    setSaving(true);
    try {
      const domains = domainsInput
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean);

      const res = await api.updateCompanyProfile(companyId, {
        name: name.trim(),
        officialEmailDomains: domains,
        industry: industry.trim() || undefined,
        website: website.trim() || undefined,
        registrationNumber: registrationNumber.trim() || undefined,
        gstNumber: gstNumber.trim().toUpperCase() || undefined,
        cinNumber: cinNumber.trim().toUpperCase() || undefined,
        headquarters: headquarters.trim() || undefined,
      });
      setCompany(res.company);
      toast.success('Company verification dossier updated');
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Could not update company profile'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <DashboardLayout
      pageTitle="Company Profile & Verification"
      pageSubtitle="Manage domain email verification, GST/CIN filings, and corporate trust status"
    >
      {loading ? (
        <DashboardSkeleton />
      ) : !company ? (
        <div className="notary-card p-6 text-sm">
          No company record is attached to this account.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form onSubmit={handleSave} className="lg:col-span-8 notary-card p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#B8913F]/25 pb-4">
              <div className="flex items-center gap-3">
                <Building2 className="w-6 h-6 text-[#7A1F2B] dark:text-[#D4AF63]" />
                <div>
                  <h2 className="font-display text-xl font-bold">{company.name}</h2>
                  <p className="text-xs text-[#4B5568] dark:text-[#C7B99E]">
                    Primary Domain: <span className="font-stamp">{company.domain}</span> ·{' '}
                    {company.domainVerified ? 'Domain Email Matched' : 'Domain Check Pending'}
                  </p>
                </div>
              </div>

              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border font-stamp text-xs uppercase tracking-wider ${
                  company.verificationStatus === 'verified'
                    ? 'border-[#4F6F52] text-[#3B573E] dark:text-[#8DC092] bg-[#4F6F52]/10'
                    : company.verificationStatus === 'rejected'
                    ? 'border-[#7A1F2B] text-[#7A1F2B] dark:text-[#E26D7B] bg-[#7A1F2B]/10'
                    : 'border-[#B8913F] text-[#8E6C27] dark:text-[#D4AF63] bg-[#B8913F]/10'
                }`}
              >
                {company.verificationStatus === 'verified' ? (
                  <CheckCircle2 className="w-3.5 h-3.5" />
                ) : company.verificationStatus === 'rejected' ? (
                  <ShieldAlert className="w-3.5 h-3.5" />
                ) : (
                  <Clock className="w-3.5 h-3.5" />
                )}
                {company.verificationStatus}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label htmlFor="comp-name" className="block text-xs font-semibold uppercase tracking-wider text-[#4B5568] dark:text-[#C7B99E]">
                  Registered Company Name
                </label>
                <input
                  id="comp-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3.5 py-2 rounded border border-[#B8913F]/50 bg-[#F5EFE0] dark:bg-[#15100C] text-sm"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="comp-domains" className="block text-xs font-semibold uppercase tracking-wider text-[#4B5568] dark:text-[#C7B99E]">
                  Official Email Domains (comma-separated)
                </label>
                <input
                  id="comp-domains"
                  type="text"
                  value={domainsInput}
                  onChange={(e) => setDomainsInput(e.target.value)}
                  placeholder="apexcloud.io, demo.com"
                  className="w-full px-3.5 py-2 rounded border border-[#B8913F]/50 bg-[#F5EFE0] dark:bg-[#15100C] font-stamp text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="space-y-1">
                <label htmlFor="comp-reg" className="block text-xs font-semibold uppercase tracking-wider text-[#4B5568] dark:text-[#C7B99E]">
                  Registration Number
                </label>
                <input
                  id="comp-reg"
                  type="text"
                  value={registrationNumber}
                  onChange={(e) => setRegistrationNumber(e.target.value)}
                  placeholder="REG-KA-2019-88412"
                  className="w-full px-3.5 py-2 rounded border border-[#B8913F]/50 bg-[#F5EFE0] dark:bg-[#15100C] font-stamp text-sm"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="comp-gst" className="block text-xs font-semibold uppercase tracking-wider text-[#4B5568] dark:text-[#C7B99E]">
                  GST Number
                </label>
                <input
                  id="comp-gst"
                  type="text"
                  value={gstNumber}
                  onChange={(e) => setGstNumber(e.target.value)}
                  placeholder="29AABCA1234F1Z5"
                  className="w-full px-3.5 py-2 rounded border border-[#B8913F]/50 bg-[#F5EFE0] dark:bg-[#15100C] font-stamp text-sm"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="comp-cin" className="block text-xs font-semibold uppercase tracking-wider text-[#4B5568] dark:text-[#C7B99E]">
                  CIN Number
                </label>
                <input
                  id="comp-cin"
                  type="text"
                  value={cinNumber}
                  onChange={(e) => setCinNumber(e.target.value)}
                  placeholder="U72900KA2019PTC124567"
                  className="w-full px-3.5 py-2 rounded border border-[#B8913F]/50 bg-[#F5EFE0] dark:bg-[#15100C] font-stamp text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="space-y-1">
                <label htmlFor="comp-ind" className="block text-xs font-semibold uppercase tracking-wider text-[#4B5568] dark:text-[#C7B99E]">
                  Industry
                </label>
                <input
                  id="comp-ind"
                  type="text"
                  value={industry}
                  onChange={(e) => setIndustry(e.target.value)}
                  className="w-full px-3.5 py-2 rounded border border-[#B8913F]/50 bg-[#F5EFE0] dark:bg-[#15100C] text-sm"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="comp-web" className="block text-xs font-semibold uppercase tracking-wider text-[#4B5568] dark:text-[#C7B99E]">
                  Corporate Website
                </label>
                <input
                  id="comp-web"
                  type="url"
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                  placeholder="https://company.com"
                  className="w-full px-3.5 py-2 rounded border border-[#B8913F]/50 bg-[#F5EFE0] dark:bg-[#15100C] text-sm"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="comp-hq" className="block text-xs font-semibold uppercase tracking-wider text-[#4B5568] dark:text-[#C7B99E]">
                  Headquarters
                </label>
                <input
                  id="comp-hq"
                  type="text"
                  value={headquarters}
                  onChange={(e) => setHeadquarters(e.target.value)}
                  className="w-full px-3.5 py-2 rounded border border-[#B8913F]/50 bg-[#F5EFE0] dark:bg-[#15100C] text-sm"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded bg-[#7A1F2B] hover:bg-[#621822] text-[#F5EFE0] text-sm font-medium cursor-pointer disabled:opacity-60"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Updating Dossier...' : 'Save Verification Profile'}
            </button>
          </form>

          {/* Right Quick Actions */}
          <div className="lg:col-span-4 space-y-4">
            <Link
              to="/company/team"
              className="relative notary-card p-6 block hover:border-[#7A1F2B] dark:hover:border-[#D4AF63] transition-colors space-y-2"
            >
              <CornerFlourishes />
              <span className="inline-flex items-center gap-1.5 font-stamp text-xs uppercase text-[#7A1F2B] dark:text-[#D4AF63]">
                <UserCheck className="w-4 h-4" />
                HR Governance
              </span>
              <h3 className="font-display text-lg font-bold">Manage HR Team Members</h3>
              <p className="text-xs text-[#4B5568] dark:text-[#C7B99E]">
                Approve or reject pending HR recruiters registered under your company.
              </p>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#8E6C27] dark:text-[#D4AF63] pt-1">
                Open Team Roster
                <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </Link>

            <Link
              to="/company/bulk-issue"
              className="relative notary-card p-6 block hover:border-[#7A1F2B] dark:hover:border-[#D4AF63] transition-colors space-y-2"
            >
              <CornerFlourishes />
              <span className="inline-flex items-center gap-1.5 font-stamp text-xs uppercase text-[#4F6F52] dark:text-[#8DC092]">
                <FileSpreadsheet className="w-4 h-4" />
                Batch Issuance
              </span>
              <h3 className="font-display text-lg font-bold">Bulk Issue Offers via CSV</h3>
              <p className="text-xs text-[#4B5568] dark:text-[#C7B99E]">
                Upload campus placement CSV batches with row-level validation & preview.
              </p>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#8E6C27] dark:text-[#D4AF63] pt-1">
                Open Bulk Uploader
                <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </Link>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
