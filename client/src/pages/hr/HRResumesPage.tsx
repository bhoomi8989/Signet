import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Download,
  FileText,
  Filter,
  GraduationCap,
  Mail,
  Phone,
  Search,
  ShieldCheck,
  Sparkles,
  User,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { DashboardLayout } from '../../components/DashboardLayout.tsx';
import { api } from '../../services/api.ts';

export function HRResumesPage() {
  const [resumes, setResumes] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [skillFilter, setSkillFilter] = useState('');
  const [minScore, setMinScore] = useState(70);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  const fetchResumes = async (p = 1, skill = '', score = 70) => {
    setLoading(true);
    try {
      const res = await api.listHrReadyResumes({
        page: p,
        limit: 10,
        skill: skill.trim() || undefined,
        minScore: score,
      });
      setResumes(res.resumes || []);
      setTotalPages(res.totalPages || 1);
      setTotalCount(res.total || 0);
      setPage(res.page || 1);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load candidate talent pool.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchResumes(1, skillFilter, minScore);
  }, [minScore]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    fetchResumes(1, skillFilter, minScore);
  };

  const handleDownload = async (resumeId: string, filename: string) => {
    try {
      await api.downloadCandidateResume(resumeId, filename);
      toast.success('Resume downloaded and audit logged.');
    } catch (err: any) {
      toast.error(err?.message || 'Failed to download resume.');
    }
  };

  return (
    <DashboardLayout
      pageTitle="Candidate ATS Talent Pool"
      pageSubtitle="Browse ATS-ready candidate resumes with verified consent and skill matching"
    >
      <div className="space-y-6 max-w-7xl mx-auto">
        {/* Search & Filter Bar */}
        <div className="notary-card p-4 flex flex-col md:flex-row items-center justify-between gap-4">
          <form onSubmit={handleSearch} className="flex items-center gap-3 w-full md:w-auto flex-1">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3 top-2.5 w-4 h-4 text-[#4B5568] dark:text-[#C7B99E]" />
              <input
                type="text"
                value={skillFilter}
                onChange={(e) => setSkillFilter(e.target.value)}
                placeholder="Search by skill (e.g. React, Python, Go)..."
                className="w-full pl-9 pr-4 py-2 rounded border border-[#B8913F]/40 bg-[#F5EFE0] dark:bg-[#15100C] text-xs text-[#1B2A41] dark:text-[#F5EFE0] focus:outline-none focus:ring-1 focus:ring-[#B8913F]"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2 rounded bg-[#7A1F2B] hover:bg-[#621822] text-[#F5EFE0] font-medium text-xs transition-colors cursor-pointer shrink-0"
            >
              Filter Candidates
            </button>
          </form>

          <div className="flex items-center gap-3 shrink-0">
            <span className="text-xs font-stamp uppercase tracking-wider text-[#8E6C27] dark:text-[#D4AF63]">
              Min Score:
            </span>
            <select
              value={minScore}
              onChange={(e) => setMinScore(Number(e.target.value))}
              className="px-3 py-1.5 rounded border border-[#B8913F]/40 bg-[#F5EFE0] dark:bg-[#15100C] text-xs text-[#1B2A41] dark:text-[#F5EFE0] focus:outline-none"
            >
              <option value={70}>70+ (ATS Ready)</option>
              <option value={80}>80+ (High Match)</option>
              <option value={90}>90+ (Elite)</option>
            </select>
          </div>
        </div>

        {/* Resumes List Table */}
        <div className="notary-card overflow-hidden">
          <div className="px-6 py-4 border-b border-[#B8913F]/25 flex items-center justify-between">
            <h3 className="font-display text-sm font-bold text-[#1B2A41] dark:text-[#F5EFE0] flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#4F6F52] dark:text-[#8DC092]" />
              Verified Consented Candidates ({totalCount})
            </h3>
            <span className="font-stamp text-[10px] uppercase tracking-wider text-[#8E6C27] dark:text-[#D4AF63]">
              Strict Backend Enforcement: ATS Ready & Consented Only
            </span>
          </div>

          {loading ? (
            <p className="p-8 text-center text-xs text-[#4B5568] dark:text-[#C7B99E]">
              Loading candidate resumes...
            </p>
          ) : resumes.length === 0 ? (
            <div className="p-12 text-center space-y-3">
              <FileText className="w-10 h-10 text-[#4B5568] dark:text-[#C7B99E] mx-auto opacity-50" />
              <p className="text-sm font-medium text-[#1B2A41] dark:text-[#F5EFE0]">
                No matching consented candidates found.
              </p>
              <p className="text-xs text-[#4B5568] dark:text-[#C7B99E]">
                Candidates must achieve ATS Ready status (70+) and explicitly grant sharing consent to appear here.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#B8913F]/20">
              {resumes.map((item) => (
                <div
                  key={item._id}
                  className="p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 hover:bg-[#ECE3CE]/30 dark:hover:bg-[#292019]/35 transition-colors"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2.5">
                      <h4 className="font-display font-bold text-sm text-[#1B2A41] dark:text-[#F5EFE0] truncate">
                        {item.candidate?.name}
                      </h4>
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-[#4F6F52]/15 text-[#3F5A42] dark:text-[#8DC092] border border-[#4F6F52]/30">
                        Score {item.atsScore}/100
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#4B5568] dark:text-[#C7B99E]">
                      <span className="flex items-center gap-1">
                        <GraduationCap className="w-3.5 h-3.5 text-[#B8913F]" />
                        {item.candidate?.college} ({item.candidate?.branch})
                      </span>
                      <span className="flex items-center gap-1">
                        <Mail className="w-3.5 h-3.5 text-[#B8913F]" />
                        {item.candidate?.email}
                      </span>
                      <span className="flex items-center gap-1">
                        <Phone className="w-3.5 h-3.5 text-[#B8913F]" />
                        {item.candidate?.phone}
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-1 pt-1">
                      {item.candidate?.skills?.map((skill: string, sIdx: number) => (
                        <span
                          key={sIdx}
                          className="px-2 py-0.5 rounded text-[10px] border border-[#B8913F]/30 bg-[#F5EFE0] dark:bg-[#15100C] text-[#1B2A41] dark:text-[#F5EFE0]"
                        >
                          {skill}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleDownload(item._id, item.originalName)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded bg-[#7A1F2B] hover:bg-[#621822] text-[#F5EFE0] text-xs font-medium transition-colors cursor-pointer shadow-xs"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download PDF
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="px-6 py-3 border-t border-[#B8913F]/25 flex items-center justify-between bg-[#ECE3CE]/40 dark:bg-[#15100C]/40 text-xs text-[#4B5568] dark:text-[#C7B99E]">
              <span>
                Page {page} of {totalPages}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => fetchResumes(page - 1, skillFilter, minScore)}
                  className="px-3 py-1 rounded border border-[#B8913F]/40 disabled:opacity-40 cursor-pointer"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => fetchResumes(page + 1, skillFilter, minScore)}
                  className="px-3 py-1 rounded border border-[#B8913F]/40 disabled:opacity-40 cursor-pointer"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}
