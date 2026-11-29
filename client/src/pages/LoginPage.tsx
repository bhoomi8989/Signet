import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { AlertOctagon, ArrowLeft, Flame, KeyRound, Send, Sun } from 'lucide-react';
import toast from 'react-hot-toast';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { getHomePathForRole } from '../components/ProtectedRoute.tsx';
import {
  CornerFlourishes,
  OrnamentalDivider,
  SignetWaxSeal,
} from '../components/SignetLogo.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { useTheme } from '../context/ThemeContext.tsx';
import { ApiError, api } from '../services/api.ts';
import { getErrorMessage } from '../utils/format.ts';

const DEMO_ACCOUNTS = [
  { label: 'Candidate', email: 'candidate@demo.com', hint: 'Aarav Mehta' },
  { label: 'HR Recruiter', email: 'hr@demo.com', hint: 'Apex Cloud' },
  { label: 'Company Admin', email: 'company@demo.com', hint: 'Apex Admin' },
  { label: 'Platform Admin', email: 'admin@demo.com', hint: 'Placement Cell' },
];

export function LoginPage() {
  const { login } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectFrom = (location.state as { from?: string } | null)?.from;

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});
  const [submitting, setSubmitting] = useState(false);

  // Blacklisted appeal state
  const [blacklistedInfo, setBlacklistedInfo] = useState<{
    message: string;
    blacklistEntryId?: string;
    email: string;
  } | null>(null);
  const [appealOpen, setAppealOpen] = useState(false);
  const [appealReason, setAppealReason] = useState('');
  const [appealDetails, setAppealDetails] = useState('');
  const [appealSubmitting, setAppealSubmitting] = useState(false);
  const [appealSubmittedId, setAppealSubmittedId] = useState<string | null>(null);

  const performLogin = async (loginEmail: string, loginPassword: string) => {
    setSubmitting(true);
    setBlacklistedInfo(null);
    setAppealSubmittedId(null);
    try {
      const signedIn = await login(loginEmail.trim(), loginPassword);
      toast.success(`Welcome back, ${signedIn.name}`);
      const target =
        redirectFrom && !redirectFrom.startsWith('/login')
          ? redirectFrom
          : getHomePathForRole(signedIn.role);
      navigate(target, { replace: true });
    } catch (err: unknown) {
      if (
        err instanceof ApiError &&
        (err.code === 'BLACKLISTED' || err.code === 'COMPANY_BLACKLISTED')
      ) {
        const details = err.details as { blacklistEntryId?: string } | undefined;
        setBlacklistedInfo({
          message: err.message,
          blacklistEntryId: details?.blacklistEntryId,
          email: loginEmail.trim(),
        });
      } else {
        toast.error(getErrorMessage(err, 'Sign in failed'));
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: { email?: string; password?: string } = {};
    if (!email.trim() || !/^\S+@\S+\.\S+$/.test(email.trim())) {
      errs.email = 'Please enter a valid email address.';
    }
    if (!password || password.length < 6) {
      errs.password = 'Password must be at least 6 characters.';
    }
    setFieldErrors(errs);
    if (Object.keys(errs).length > 0) return;

    await performLogin(email, password);
  };

  const handleAppealSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!blacklistedInfo || appealReason.trim().length < 10) {
      toast.error('Please describe your appeal reason (at least 10 characters).');
      return;
    }
    setAppealSubmitting(true);
    try {
      const res = await api.submitAppeal({
        blacklistEntryId: blacklistedInfo.blacklistEntryId,
        email: blacklistedInfo.email,
        reason: appealReason.trim(),
        supportingDetails: appealDetails.trim() || undefined,
      });
      setAppealSubmittedId(res.appeal?._id || 'SUBMITTED');
      setAppealOpen(false);
      toast.success('Appeal submitted to Platform Administration.');
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Could not submit appeal'));
    } finally {
      setAppealSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen parchment-surface text-[#1B2A41] dark:text-[#F5EFE0] flex flex-col">
      <header className="h-16 border-b border-[#B8913F]/30 bg-[#FBF7EC]/95 dark:bg-[#1E1712]/95 px-4 sm:px-6 flex items-center justify-between">
        <Link to="/" className="inline-flex items-center gap-2 text-sm font-medium hover:text-[#7A1F2B] dark:hover:text-[#D4AF63]">
          <ArrowLeft className="w-4 h-4" />
          Back to Signet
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
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="relative notary-card w-full max-w-md p-6 sm:p-8 space-y-6"
        >
          <CornerFlourishes />

          <div className="text-center space-y-2">
            <div className="flex justify-center">
              <SignetWaxSeal size={46} />
            </div>
            <h1 className="font-display text-2xl font-bold">Sign in to Signet</h1>
            <p className="text-xs text-[#4B5568] dark:text-[#C7B99E]">
              Access your cryptographic offer vault or verification console
            </p>
          </div>

          {blacklistedInfo && (
            <div
              role="alert"
              className="p-4 rounded border border-[#7A1F2B]/60 bg-[#7A1F2B]/10 space-y-3 text-xs"
            >
              <div className="flex items-start gap-2.5 text-[#7A1F2B] dark:text-[#E26D7B]">
                <AlertOctagon className="w-5 h-5 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="font-bold uppercase font-stamp tracking-wider">
                    Account / Entity Blacklisted
                  </p>
                  <p className="leading-relaxed">{blacklistedInfo.message}</p>
                </div>
              </div>
              {appealSubmittedId ? (
                <p className="text-[#4F6F52] dark:text-[#8DC092] font-medium">
                  Appeal recorded ({appealSubmittedId}). A Platform Admin will review your submission.
                </p>
              ) : (
                <div className="flex flex-wrap items-center gap-4">
                  <button
                    type="button"
                    onClick={() => setAppealOpen((v) => !v)}
                    className="text-xs font-semibold text-[#7A1F2B] dark:text-[#D4AF63] underline cursor-pointer"
                  >
                    {appealOpen ? 'Hide Appeal Form' : 'Quick Blacklist Appeal'}
                  </button>
                  <Link
                    to={`/appeal?email=${encodeURIComponent(blacklistedInfo.email)}${
                      blacklistedInfo.blacklistEntryId
                        ? `&entry=${encodeURIComponent(blacklistedInfo.blacklistEntryId)}`
                        : ''
                    }`}
                    className="text-xs font-semibold text-[#1B2A41] dark:text-[#E7DEC8] underline"
                  >
                    Open Appeal & Evidence Desk →
                  </Link>
                </div>
              )}

              {appealOpen && (
                <form onSubmit={handleAppealSubmit} className="space-y-2.5 pt-2 border-t border-[#7A1F2B]/25">
                  <textarea
                    rows={3}
                    value={appealReason}
                    onChange={(e) => setAppealReason(e.target.value)}
                    placeholder="Explain why this restriction should be lifted..."
                    className="w-full p-2.5 rounded border border-[#B8913F]/50 bg-[#FBF7EC] dark:bg-[#15100C] text-xs"
                    required
                  />
                  <input
                    type="text"
                    value={appealDetails}
                    onChange={(e) => setAppealDetails(e.target.value)}
                    placeholder="Optional reference / supporting details"
                    className="w-full p-2 rounded border border-[#B8913F]/50 bg-[#FBF7EC] dark:bg-[#15100C] text-xs"
                  />
                  <button
                    type="submit"
                    disabled={appealSubmitting}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded bg-[#7A1F2B] text-[#F5EFE0] text-xs font-medium cursor-pointer disabled:opacity-60"
                  >
                    <Send className="w-3.5 h-3.5" />
                    {appealSubmitting ? 'Submitting...' : 'Send Formal Appeal'}
                  </button>
                </form>
              )}
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="login-email" className="block text-xs font-semibold uppercase tracking-wider text-[#4B5568] dark:text-[#C7B99E]">
                Email Address
              </label>
              <input
                id="login-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@campus.edu"
                className="w-full px-3.5 py-2.5 rounded border border-[#B8913F]/50 bg-[#F5EFE0] dark:bg-[#15100C] text-sm"
              />
              {fieldErrors.email && (
                <p className="text-xs text-[#7A1F2B] dark:text-[#E26D7B]">{fieldErrors.email}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="login-password" className="block text-xs font-semibold uppercase tracking-wider text-[#4B5568] dark:text-[#C7B99E]">
                Password
              </label>
              <input
                id="login-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="w-full px-3.5 py-2.5 rounded border border-[#B8913F]/50 bg-[#F5EFE0] dark:bg-[#15100C] text-sm"
              />
              {fieldErrors.password && (
                <p className="text-xs text-[#7A1F2B] dark:text-[#E26D7B]">{fieldErrors.password}</p>
              )}
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 rounded bg-[#7A1F2B] hover:bg-[#621822] text-[#F5EFE0] text-sm font-medium transition-colors cursor-pointer disabled:opacity-60"
            >
              {submitting ? 'Verifying Credentials...' : 'Sign In'}
            </button>
          </form>

          <OrnamentalDivider label="Quick Demo Login" />

          <div className="grid grid-cols-2 gap-2.5">
            {DEMO_ACCOUNTS.map((demo) => (
              <button
                key={demo.email}
                type="button"
                disabled={submitting}
                onClick={() => {
                  setEmail(demo.email);
                  setPassword('Demo@123');
                  performLogin(demo.email, 'Demo@123');
                }}
                className="p-2.5 rounded border border-[#B8913F]/45 bg-[#F5EFE0]/70 dark:bg-[#15100C]/60 hover:border-[#7A1F2B] dark:hover:border-[#D4AF63] text-left transition-colors cursor-pointer disabled:opacity-50"
              >
                <div className="flex items-center gap-1.5 text-xs font-semibold">
                  <KeyRound className="w-3.5 h-3.5 text-[#7A1F2B] dark:text-[#D4AF63]" />
                  <span>{demo.label}</span>
                </div>
                <p className="text-[11px] text-[#4B5568] dark:text-[#C7B99E] truncate mt-0.5">
                  {demo.hint}
                </p>
              </button>
            ))}
          </div>

          <p className="text-center text-xs text-[#4B5568] dark:text-[#C7B99E]">
            New to Signet?{' '}
            <Link to="/register" className="font-semibold text-[#7A1F2B] dark:text-[#D4AF63] hover:underline">
              Create an account
            </Link>
          </p>
        </motion.div>
      </main>
    </div>
  );
}
