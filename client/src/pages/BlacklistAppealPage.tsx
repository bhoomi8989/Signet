import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowLeft, CheckCircle2, Flame, Scale, Send, Sun, UploadCloud } from 'lucide-react';
import toast from 'react-hot-toast';
import { Link, useSearchParams } from 'react-router-dom';
import { CornerFlourishes, SignetWaxSeal } from '../components/SignetLogo.tsx';
import { useTheme } from '../context/ThemeContext.tsx';
import { api } from '../services/api.ts';
import { getErrorMessage } from '../utils/format.ts';

export function BlacklistAppealPage() {
  const [searchParams] = useSearchParams();
  const { isDark, toggleTheme } = useTheme();

  const [email, setEmail] = useState(searchParams.get('email') || '');
  const [blacklistEntryId, setBlacklistEntryId] = useState(searchParams.get('entry') || '');
  const [reason, setReason] = useState('');
  const [supportingDetails, setSupportingDetails] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [submittedAppealId, setSubmittedAppealId] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      toast.error('Please enter the blacklisted account email address.');
      return;
    }
    if (reason.trim().length < 5) {
      toast.error('Please enter an appeal explanation (at least 5 characters).');
      return;
    }

    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append('email', email.trim().toLowerCase());
      if (blacklistEntryId.trim()) fd.append('blacklistEntryId', blacklistEntryId.trim());
      fd.append('reason', reason.trim());
      if (supportingDetails.trim()) fd.append('supportingDetails', supportingDetails.trim());
      files.slice(0, 3).forEach((f) => fd.append('evidenceFiles', f));

      const res = await api.submitAppealWithFiles(fd);
      setSubmittedAppealId(res.appeal?._id || 'SUBMITTED');
      toast.success('Formal blacklist appeal submitted for Placement Coordinator review');
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Could not submit blacklist appeal'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen parchment-surface text-[#1B2A41] dark:text-[#F5EFE0] flex flex-col">
      <header className="h-16 border-b border-[#B8913F]/30 bg-[#FBF7EC]/95 dark:bg-[#1E1712]/95 px-4 sm:px-6 flex items-center justify-between">
        <Link
          to="/login"
          className="inline-flex items-center gap-2 text-sm font-medium hover:text-[#7A1F2B] dark:hover:text-[#D4AF63]"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Sign In
        </Link>
        <button
          type="button"
          onClick={toggleTheme}
          aria-label="Toggle theme"
          className="p-2 rounded border border-[#B8913F]/40 cursor-pointer"
        >
          {isDark ? <Sun className="w-4 h-4 text-[#D4AF63]" /> : <Flame className="w-4 h-4 text-[#B8913F]" />}
        </button>
      </header>

      <main className="flex-1 flex items-center justify-center p-4 sm:p-6">
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="relative notary-card w-full max-w-lg p-6 sm:p-8 space-y-5"
        >
          <CornerFlourishes />
          <div className="text-center space-y-2">
            <div className="flex justify-center">
              <SignetWaxSeal size={46} />
            </div>
            <p className="font-stamp text-xs uppercase tracking-[0.2em] text-[#7A1F2B] dark:text-[#D4AF63] inline-flex items-center gap-1.5">
              <Scale className="w-3.5 h-3.5" />
              Due-Process Appeal Desk
            </p>
            <h1 className="font-display text-2xl font-bold">Submit Blacklist Appeal</h1>
            <p className="text-xs text-[#4B5568] dark:text-[#C7B99E]">
              Provide your explanation and counter-evidence. Platform Administration reviews every appeal on the audit log.
            </p>
          </div>

          {submittedAppealId ? (
            <div className="p-5 rounded border border-[#4F6F52]/55 bg-[#4F6F52]/10 space-y-3 text-center">
              <CheckCircle2 className="w-8 h-8 text-[#4F6F52] dark:text-[#8DC092] mx-auto" />
              <h2 className="font-display text-xl font-bold">Appeal Logged</h2>
              <p className="text-xs text-[#4B5568] dark:text-[#C7B99E]">
                Reference ID: <span className="font-stamp">{submittedAppealId}</span>. If approved, your account restriction will be lifted immediately.
              </p>
              <Link
                to="/login"
                className="inline-block px-4 py-2 rounded bg-[#7A1F2B] text-[#F5EFE0] text-xs font-medium"
              >
                Return to Sign In
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label htmlFor="ap-email" className="block text-xs font-semibold uppercase tracking-wider text-[#4B5568] dark:text-[#C7B99E]">
                    Account Email
                  </label>
                  <input
                    id="ap-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="user@domain.com"
                    className="w-full px-3 py-2 rounded border border-[#B8913F]/50 bg-[#F5EFE0] dark:bg-[#15100C] text-sm"
                    required
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="ap-entry" className="block text-xs font-semibold uppercase tracking-wider text-[#4B5568] dark:text-[#C7B99E]">
                    Blacklist Reference ID
                  </label>
                  <input
                    id="ap-entry"
                    type="text"
                    value={blacklistEntryId}
                    onChange={(e) => setBlacklistEntryId(e.target.value)}
                    placeholder="Optional (auto-matched by email)"
                    className="w-full px-3 py-2 rounded border border-[#B8913F]/50 bg-[#F5EFE0] dark:bg-[#15100C] font-mono text-xs"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label htmlFor="ap-reason" className="block text-xs font-semibold uppercase tracking-wider text-[#4B5568] dark:text-[#C7B99E]">
                  Explanation & Rebuttal
                </label>
                <textarea
                  id="ap-reason"
                  rows={3}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Explain why the blacklist sanction should be reversed..."
                  className="w-full p-3 rounded border border-[#B8913F]/50 bg-[#F5EFE0] dark:bg-[#15100C] text-sm"
                  required
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="ap-details" className="block text-xs font-semibold uppercase tracking-wider text-[#4B5568] dark:text-[#C7B99E]">
                  Supporting Details (optional)
                </label>
                <textarea
                  id="ap-details"
                  rows={2}
                  value={supportingDetails}
                  onChange={(e) => setSupportingDetails(e.target.value)}
                  placeholder="Audit affidavit ID, HR confirmation contact..."
                  className="w-full p-2.5 rounded border border-[#B8913F]/50 bg-[#F5EFE0] dark:bg-[#15100C] text-xs"
                />
              </div>

              <label className="flex flex-col items-center justify-center gap-1.5 p-4 border border-dashed border-[#B8913F]/55 rounded bg-[#F5EFE0] dark:bg-[#15100C] cursor-pointer text-center">
                <UploadCloud className="w-5 h-5 text-[#7A1F2B] dark:text-[#D4AF63]" />
                <span className="text-xs font-medium">
                  {files.length > 0
                    ? `${files.length} file(s): ${files.map((f) => f.name).join(', ')}`
                    : 'Upload Supporting Evidence (PDF / PNG / JPG)'}
                </span>
                <input
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg"
                  multiple
                  onChange={(e) => setFiles(Array.from(e.target.files || []).slice(0, 3))}
                  className="sr-only"
                />
              </label>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 px-4 rounded bg-[#7A1F2B] hover:bg-[#621822] text-[#F5EFE0] text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                <Send className="w-4 h-4" />
                {submitting ? 'Submitting Appeal...' : 'Submit Formal Appeal'}
              </button>
            </form>
          )}
        </motion.div>
      </main>
    </div>
  );
}
