import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowLeft, Clock, Flame, Sun } from 'lucide-react';
import toast from 'react-hot-toast';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { getHomePathForRole } from '../components/ProtectedRoute.tsx';
import { CornerFlourishes, SignetWaxSeal } from '../components/SignetLogo.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { useTheme } from '../context/ThemeContext.tsx';
import { api } from '../services/api.ts';
import { CompanySummary, UserRole } from '../types/index.ts';
import { getErrorMessage } from '../utils/format.ts';

export function RegisterPage() {
  const { register } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const initialRole = (searchParams.get('role') as UserRole) || 'candidate';
  const [role, setRole] = useState<UserRole>(
    ['candidate', 'hr', 'company_admin', 'platform_admin'].includes(initialRole)
      ? initialRole
      : 'candidate'
  );
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [college, setCollege] = useState('');
  const [companyId, setCompanyId] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [companyDomain, setCompanyDomain] = useState('');
  const [companies, setCompanies] = useState<CompanySummary[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [pendingHrMessage, setPendingHrMessage] = useState<string | null>(null);

  useEffect(() => {
    api
      .listCompanies()
      .then((res) => {
        const list = (res.companies || []).filter((c: CompanySummary) => !c.isBlacklisted);
        setCompanies(list);
      })
      .catch(() => {
        // Silent fallback
      });
  }, []);

  const validate = () => {
    const next: Record<string, string> = {};
    if (name.trim().length < 2) next.name = 'Full name must be at least 2 characters.';
    if (!email.trim() || !/^\S+@\S+\.\S+$/.test(email.trim())) {
      next.email = 'Enter a valid email address.';
    }
    if (password.length < 6) next.password = 'Password must be at least 6 characters.';
    if (role === 'hr' && !companyId) {
      next.companyId = 'Please select your employing company.';
    }
    if (role === 'company_admin' && !companyId) {
      if (companyName.trim().length < 2) next.companyName = 'Company name is required.';
      if (companyDomain.trim().length < 3) next.companyDomain = 'Company domain (e.g. acme.com) is required.';
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    setSubmitting(true);
    try {
      const payload: Record<string, unknown> = {
        name: name.trim(),
        email: email.trim(),
        password,
        role,
      };
      if (role === 'candidate' && college.trim()) {
        payload.university = college.trim();
      }
      if (role === 'hr') {
        payload.companyId = companyId;
      }
      if (role === 'company_admin') {
        if (companyId) payload.companyId = companyId;
        else {
          payload.companyName = companyName.trim();
          payload.companyDomain = companyDomain.trim().toLowerCase();
        }
      }

      const res = await register(payload);
      if (res.user.role === 'hr' && res.user.hrVerificationStatus === 'pending') {
        setPendingHrMessage(res.message);
        toast.success('HR account registered — pending verification');
      } else {
        toast.success('Account created successfully');
        navigate(getHomePathForRole(res.user.role), { replace: true });
      }
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Registration failed'));
    } finally {
      setSubmitting(false);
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
          className="relative notary-card w-full max-w-lg p-6 sm:p-8 space-y-6"
        >
          <CornerFlourishes />

          <div className="text-center space-y-2">
            <div className="flex justify-center">
              <SignetWaxSeal size={44} />
            </div>
            <h1 className="font-display text-2xl font-bold">Register on Signet</h1>
            <p className="text-xs text-[#4B5568] dark:text-[#C7B99E]">
              Enroll as a candidate, recruiter, company administrator, or coordinator
            </p>
          </div>

          {pendingHrMessage ? (
            <div className="p-6 rounded border border-[#B8913F]/50 bg-[#F5EFE0] dark:bg-[#15100C] text-center space-y-4">
              <div className="inline-flex items-center gap-2 px-3 py-1 border border-dashed border-[#B8913F] font-stamp text-xs uppercase tracking-wider text-[#8E6C27] dark:text-[#D4AF63]">
                <Clock className="w-4 h-4" />
                Pending HR Verification
              </div>
              <h2 className="font-display text-xl font-bold">
                Your HR Credentials Are Awaiting Approval
              </h2>
              <p className="text-sm text-[#4B5568] dark:text-[#C7B99E] leading-relaxed">
                {pendingHrMessage}
              </p>
              <div className="flex items-center justify-center gap-3 pt-2">
                <Link
                  to="/hr"
                  className="px-4 py-2 rounded bg-[#7A1F2B] hover:bg-[#621822] text-[#F5EFE0] text-sm font-medium"
                >
                  Open HR Portal Status
                </Link>
                <Link
                  to="/"
                  className="px-4 py-2 rounded border border-[#B8913F]/50 text-sm font-medium"
                >
                  Return Home
                </Link>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              {/* Role Tabs */}
              <div className="space-y-1.5">
                <span className="block text-xs font-semibold uppercase tracking-wider text-[#4B5568] dark:text-[#C7B99E]">
                  Account Role
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {[
                    { value: 'candidate', label: 'Candidate' },
                    { value: 'hr', label: 'HR Recruiter' },
                    { value: 'company_admin', label: 'Company Admin' },
                    { value: 'platform_admin', label: 'Platform Admin' },
                  ].map((r) => (
                    <button
                      key={r.value}
                      type="button"
                      onClick={() => setRole(r.value as UserRole)}
                      className={`py-2 px-2 rounded text-xs font-medium border transition-colors cursor-pointer ${
                        role === r.value
                          ? 'bg-[#7A1F2B] border-[#7A1F2B] text-[#F5EFE0]'
                          : 'border-[#B8913F]/45 hover:bg-[#ECE3CE] dark:hover:bg-[#292019]'
                      }`}
                    >
                      {r.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label htmlFor="reg-name" className="block text-xs font-semibold uppercase tracking-wider text-[#4B5568] dark:text-[#C7B99E]">
                    Full Name
                  </label>
                  <input
                    id="reg-name"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Priya Sharma"
                    className="w-full px-3.5 py-2 rounded border border-[#B8913F]/50 bg-[#F5EFE0] dark:bg-[#15100C] text-sm"
                  />
                  {errors.name && (
                    <p className="text-xs text-[#7A1F2B] dark:text-[#E26D7B]">{errors.name}</p>
                  )}
                </div>

                <div className="space-y-1">
                  <label htmlFor="reg-email" className="block text-xs font-semibold uppercase tracking-wider text-[#4B5568] dark:text-[#C7B99E]">
                    Email Address
                  </label>
                  <input
                    id="reg-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="priya@campus.edu"
                    className="w-full px-3.5 py-2 rounded border border-[#B8913F]/50 bg-[#F5EFE0] dark:bg-[#15100C] text-sm"
                  />
                  {errors.email && (
                    <p className="text-xs text-[#7A1F2B] dark:text-[#E26D7B]">{errors.email}</p>
                  )}
                </div>
              </div>

              <div className="space-y-1">
                <label htmlFor="reg-password" className="block text-xs font-semibold uppercase tracking-wider text-[#4B5568] dark:text-[#C7B99E]">
                  Password
                </label>
                <input
                  id="reg-password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className="w-full px-3.5 py-2 rounded border border-[#B8913F]/50 bg-[#F5EFE0] dark:bg-[#15100C] text-sm"
                />
                {errors.password && (
                  <p className="text-xs text-[#7A1F2B] dark:text-[#E26D7B]">{errors.password}</p>
                )}
              </div>

              {role === 'candidate' && (
                <div className="space-y-1">
                  <label htmlFor="reg-college" className="block text-xs font-semibold uppercase tracking-wider text-[#4B5568] dark:text-[#C7B99E]">
                    College / University (Optional)
                  </label>
                  <input
                    id="reg-college"
                    type="text"
                    value={college}
                    onChange={(e) => setCollege(e.target.value)}
                    placeholder="IIT Bombay"
                    className="w-full px-3.5 py-2 rounded border border-[#B8913F]/50 bg-[#F5EFE0] dark:bg-[#15100C] text-sm"
                  />
                </div>
              )}

              {role === 'hr' && (
                <div className="space-y-2">
                  <label htmlFor="reg-company" className="block text-xs font-semibold uppercase tracking-wider text-[#4B5568] dark:text-[#C7B99E]">
                    Select Employing Company
                  </label>
                  <select
                    id="reg-company"
                    value={companyId}
                    onChange={(e) => setCompanyId(e.target.value)}
                    className="w-full px-3.5 py-2 rounded border border-[#B8913F]/50 bg-[#F5EFE0] dark:bg-[#15100C] text-sm"
                  >
                    <option value="">— Choose registered company —</option>
                    {companies.map((c) => (
                      <option key={c._id} value={c._id}>
                        {c.name} ({c.domain}) {c.isVerified ? '· Verified' : '· Pending'}
                      </option>
                    ))}
                  </select>
                  {errors.companyId && (
                    <p className="text-xs text-[#7A1F2B] dark:text-[#E26D7B]">{errors.companyId}</p>
                  )}
                  <p className="text-[11px] text-[#4B5568] dark:text-[#C7B99E]">
                    New HR accounts start in <span className="font-stamp">Pending HR Verification</span> until approved by a Company Admin or Platform Admin.
                  </p>
                </div>
              )}

              {role === 'company_admin' && (
                <div className="space-y-3 p-3.5 rounded border border-[#B8913F]/35 bg-[#F5EFE0]/60 dark:bg-[#15100C]/60">
                  <div className="space-y-1">
                    <label htmlFor="reg-admin-company" className="block text-xs font-semibold uppercase tracking-wider text-[#4B5568] dark:text-[#C7B99E]">
                      Existing Company (Optional)
                    </label>
                    <select
                      id="reg-admin-company"
                      value={companyId}
                      onChange={(e) => setCompanyId(e.target.value)}
                      className="w-full px-3 py-2 rounded border border-[#B8913F]/50 bg-[#FBF7EC] dark:bg-[#1E1712] text-sm"
                    >
                      <option value="">Register a new company below</option>
                      {companies.map((c) => (
                        <option key={c._id} value={c._id}>
                          {c.name} ({c.domain})
                        </option>
                      ))}
                    </select>
                  </div>

                  {!companyId && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label htmlFor="reg-cname" className="block text-xs font-semibold text-[#4B5568] dark:text-[#C7B99E]">
                          New Company Name
                        </label>
                        <input
                          id="reg-cname"
                          type="text"
                          value={companyName}
                          onChange={(e) => setCompanyName(e.target.value)}
                          placeholder="Meridian Labs"
                          className="w-full px-3 py-2 rounded border border-[#B8913F]/50 bg-[#FBF7EC] dark:bg-[#1E1712] text-sm"
                        />
                        {errors.companyName && (
                          <p className="text-xs text-[#7A1F2B] dark:text-[#E26D7B]">{errors.companyName}</p>
                        )}
                      </div>
                      <div className="space-y-1">
                        <label htmlFor="reg-cdomain" className="block text-xs font-semibold text-[#4B5568] dark:text-[#C7B99E]">
                          Official Domain
                        </label>
                        <input
                          id="reg-cdomain"
                          type="text"
                          value={companyDomain}
                          onChange={(e) => setCompanyDomain(e.target.value)}
                          placeholder="meridianlabs.io"
                          className="w-full px-3 py-2 rounded border border-[#B8913F]/50 bg-[#FBF7EC] dark:bg-[#1E1712] text-sm"
                        />
                        {errors.companyDomain && (
                          <p className="text-xs text-[#7A1F2B] dark:text-[#E26D7B]">{errors.companyDomain}</p>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 px-4 rounded bg-[#7A1F2B] hover:bg-[#621822] text-[#F5EFE0] text-sm font-medium transition-colors cursor-pointer disabled:opacity-60"
              >
                {submitting ? 'Creating Notary Account...' : 'Create Account'}
              </button>
            </form>
          )}

          <p className="text-center text-xs text-[#4B5568] dark:text-[#C7B99E]">
            Already registered?{' '}
            <Link to="/login" className="font-semibold text-[#7A1F2B] dark:text-[#D4AF63] hover:underline">
              Sign in here
            </Link>
          </p>
        </motion.div>
      </main>
    </div>
  );
}
