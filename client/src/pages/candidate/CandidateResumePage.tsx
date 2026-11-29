import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileCheck,
  FileText,
  HelpCircle,
  Lock,
  RefreshCw,
  Search,
  Share2,
  ShieldCheck,
  Sparkles,
  Upload,
  User,
  XCircle,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { DashboardLayout } from '../../components/DashboardLayout.tsx';
import { api } from '../../services/api.ts';

export function CandidateResumePage() {
  const [resume, setResume] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [file, setFile] = useState<File | null>(null);

  const fetchResume = async () => {
    setLoading(true);
    try {
      const res = await api.getMyResume();
      setResume(res.resume || null);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load resume details.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchResume();
  }, []);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const selected = e.target.files[0];
      if (selected.size > 5 * 1024 * 1024) {
        toast.error('File size exceeds 5MB limit.');
        return;
      }
      setFile(selected);
    }
  };

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) {
      toast.error('Please select a PDF or DOCX resume document.');
      return;
    }

    const formData = new FormData();
    formData.append('resume', file);

    setUploading(true);
    try {
      const res = await api.uploadCandidateResume(formData);
      setResume(res.resume);
      setFile(null);
      toast.success(res.message || 'Resume evaluated successfully.');
    } catch (err: any) {
      toast.error(err?.message || 'Resume upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleToggleConsent = async (checked: boolean) => {
    try {
      const res = await api.updateResumeConsent(checked);
      setResume((prev: any) => (prev ? { ...prev, isSharedWithHr: res.isSharedWithHr } : prev));
      toast.success(res.message || 'Consent setting updated.');
    } catch (err: any) {
      toast.error(err?.message || 'Failed to update sharing consent.');
    }
  };

  return (
    <DashboardLayout
      pageTitle="My ATS Resume & Vault"
      pageSubtitle="Upload your resume, inspect ATS score breakdown, and manage recruiter sharing privacy"
    >
      <div className="space-y-6 max-w-5xl mx-auto">
        {/* Top Banner / Status Card */}
        <div className="notary-card p-6 flex flex-col md:flex-row items-center justify-between gap-6 bg-gradient-to-r from-[#FBF7EC] to-[#ECE3CE] dark:from-[#1E1712] dark:to-[#292019]">
          <div className="space-y-2 text-center md:text-left">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-[#B8913F]/40 bg-[#F5EFE0] dark:bg-[#15100C] text-xs font-stamp tracking-wider text-[#8E6C27] dark:text-[#D4AF63]">
              <Sparkles className="w-3.5 h-3.5" />
              ATS Score & Parser Engine
            </div>
            <h2 className="font-display text-2xl font-bold text-[#1B2A41] dark:text-[#F5EFE0]">
              {resume ? resume.originalName : 'No Resume Uploaded Yet'}
            </h2>
            <p className="text-xs text-[#4B5568] dark:text-[#C7B99E] max-w-xl">
              Signet automatically evaluates your resume against Applicant Tracking System (ATS) standards, checking layout headers, contact data, keyword coverage, and bullet structures.
            </p>
          </div>

          {resume && (
            <div className="flex flex-col items-center justify-center p-4 rounded-xl border border-[#B8913F]/50 bg-[#F5EFE0] dark:bg-[#15100C] min-w-[180px] shadow-sm">
              <span className="font-stamp text-[11px] uppercase tracking-wider text-[#8E6C27] dark:text-[#D4AF63] mb-1">
                ATS Score
              </span>
              <div className="text-4xl font-bold font-display text-[#1B2A41] dark:text-[#F5EFE0] tabular-nums">
                {resume.atsScore}
                <span className="text-sm font-normal text-[#4B5568] dark:text-[#C7B99E]">/100</span>
              </div>
              <span
                className={`mt-2 px-2.5 py-0.5 rounded text-[11px] font-bold uppercase tracking-wider ${
                  resume.status === 'ATS Ready'
                    ? 'bg-[#4F6F52]/15 text-[#3F5A42] dark:text-[#8DC092] border border-[#4F6F52]/30'
                    : 'bg-[#7A1F2B]/15 text-[#7A1F2B] dark:text-[#E26D7B] border border-[#7A1F2B]/30'
                }`}
              >
                {resume.status}
              </span>
            </div>
          )}
        </div>

        {/* Upload & Re-upload Section */}
        <div className="notary-card p-6 space-y-4">
          <h3 className="font-display text-lg font-bold text-[#1B2A41] dark:text-[#F5EFE0] flex items-center gap-2">
            <Upload className="w-5 h-5 text-[#B8913F] dark:text-[#D4AF63]" />
            {resume ? 'Upload New Version / Re-evaluate' : 'Upload Resume Document'}
          </h3>

          <form onSubmit={handleUpload} className="space-y-4">
            <div className="border-2 border-dashed border-[#B8913F]/40 hover:border-[#7A1F2B] rounded-xl p-6 text-center bg-[#F5EFE0]/40 dark:bg-[#15100C]/40 transition-colors">
              <input
                type="file"
                accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                onChange={handleFileChange}
                className="hidden"
                id="resume-file-input"
              />
              <label htmlFor="resume-file-input" className="cursor-pointer flex flex-col items-center space-y-2">
                <FileText className="w-10 h-10 text-[#7A1F2B] dark:text-[#D4AF63]" />
                <span className="text-sm font-medium text-[#1B2A41] dark:text-[#F5EFE0]">
                  {file ? file.name : 'Click to select PDF or DOCX (Max 5MB)'}
                </span>
                <span className="text-xs text-[#4B5568] dark:text-[#C7B99E]">
                  Securely stored with AES-256 encryption
                </span>
              </label>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={uploading || !file}
                className="px-6 py-2.5 rounded bg-[#7A1F2B] hover:bg-[#621822] text-[#F5EFE0] font-medium text-xs shadow-sm transition-colors cursor-pointer disabled:opacity-50 flex items-center gap-2"
              >
                {uploading ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    Parsing & Analyzing ATS Score...
                  </>
                ) : (
                  <>
                    <Upload className="w-4 h-4" />
                    Analyze Resume
                  </>
                )}
              </button>
            </div>
          </form>
        </div>

        {/* Evaluation Breakdown & Consent Vault */}
        {resume && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* ATS Checks & Tips (2 Cols) */}
            <div className="md:col-span-2 space-y-6">
              {/* Checks */}
              <div className="notary-card p-6 space-y-4">
                <h3 className="font-display text-base font-bold text-[#1B2A41] dark:text-[#F5EFE0] flex items-center gap-2">
                  <FileCheck className="w-4 h-4 text-[#B8913F] dark:text-[#D4AF63]" />
                  ATS Checklist Inspection
                </h3>
                <div className="space-y-3">
                  {resume.checks?.map((chk: any, idx: number) => (
                    <div
                      key={idx}
                      className={`p-3 rounded-lg border flex items-start gap-3 text-xs ${
                        chk.passed
                          ? 'border-[#4F6F52]/30 bg-[#4F6F52]/10 text-[#1B2A41] dark:text-[#F5EFE0]'
                          : 'border-[#7A1F2B]/30 bg-[#7A1F2B]/10 text-[#1B2A41] dark:text-[#F5EFE0]'
                      }`}
                    >
                      {chk.passed ? (
                        <CheckCircle2 className="w-4 h-4 text-[#4F6F52] dark:text-[#8DC092] shrink-0 mt-0.5" />
                      ) : (
                        <XCircle className="w-4 h-4 text-[#7A1F2B] dark:text-[#E26D7B] shrink-0 mt-0.5" />
                      )}
                      <div>
                        <p className="font-semibold">{chk.label}</p>
                        <p className="text-[#4B5568] dark:text-[#C7B99E] mt-0.5">{chk.message}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Tips */}
              <div className="notary-card p-6 space-y-4">
                <h3 className="font-display text-base font-bold text-[#1B2A41] dark:text-[#F5EFE0] flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#B8913F] dark:text-[#D4AF63]" />
                  Notary Coach & Improvement Tips
                </h3>
                <ul className="space-y-2 text-xs text-[#4B5568] dark:text-[#C7B99E] list-disc pl-4">
                  {resume.tips?.map((tip: string, idx: number) => (
                    <li key={idx} className="leading-relaxed">
                      {tip}
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Consent Vault Card (1 Col) */}
            <div className="space-y-6">
              <div className="notary-card p-6 space-y-4">
                <h3 className="font-display text-base font-bold text-[#1B2A41] dark:text-[#F5EFE0] flex items-center gap-2">
                  <Share2 className="w-4 h-4 text-[#B8913F] dark:text-[#D4AF63]" />
                  Recruiter Sharing Vault
                </h3>
                <p className="text-xs text-[#4B5568] dark:text-[#C7B99E] leading-relaxed">
                  When your resume status is <strong className="text-[#4F6F52] dark:text-[#8DC092]">ATS Ready</strong> (score &gt;= 70), you can opt-in to share your resume with verified HR recruiters in the Signet Talent Pool.
                </p>

                <div className="pt-2 border-t border-[#B8913F]/25 flex items-center justify-between">
                  <div>
                    <p className="text-xs font-semibold text-[#1B2A41] dark:text-[#F5EFE0]">
                      Share with Verified HR
                    </p>
                    <p className="text-[11px] text-[#4B5568] dark:text-[#C7B99E]">
                      {resume.isSharedWithHr ? 'Sharing enabled' : 'Private vault'}
                    </p>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={resume.isSharedWithHr}
                      disabled={resume.status !== 'ATS Ready'}
                      onChange={(e) => handleToggleConsent(e.target.checked)}
                      className="sr-only peer"
                    />
                    <div className="w-11 h-6 bg-[#ECE3CE] dark:bg-[#292019] peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-[#FBF7EC] after:border-[#B8913F] after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#4F6F52]"></div>
                  </label>
                </div>

                {resume.status !== 'ATS Ready' && (
                  <p className="text-[11px] text-[#7A1F2B] dark:text-[#E26D7B] bg-[#7A1F2B]/10 p-2.5 rounded border border-[#7A1F2B]/20">
                    <Lock className="w-3 h-3 inline mr-1" />
                    You must reach an ATS Score of 70+ before enabling recruiter sharing.
                  </p>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
