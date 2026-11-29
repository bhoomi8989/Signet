import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertOctagon,
  BarChart3,
  Bell,
  Building2,
  Check,
  CheckCheck,
  ClipboardCheck,
  FilePlus2,
  FileSpreadsheet,
  FileText,
  Flag,
  Flame,
  Gavel,
  LayoutDashboard,
  Link2,
  LogOut,
  Menu,
  Scale,
  ScrollText,
  SearchCheck,
  ShieldAlert,
  ShieldCheck,
  Sun,
  UserCheck,
  UserCircle,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.tsx';
import { useTheme } from '../context/ThemeContext.tsx';
import { api } from '../services/api.ts';
import { ConsentRequestItem, NotificationItem } from '../types/index.ts';
import { formatDateTime, getErrorMessage } from '../utils/format.ts';
import { ChatWidget } from './ChatWidget.tsx';
import { SignetWaxSeal } from './SignetLogo.tsx';

interface NavItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  end?: boolean;
}

const CANDIDATE_NAV: NavItem[] = [
  { to: '/candidate', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/candidate/offers', label: 'My Offers', icon: ScrollText },
  { to: '/candidate/upload', label: 'Upload & Verify', icon: FilePlus2 },
  { to: '/candidate/resume', label: 'My Resume & ATS', icon: FileText },
  { to: '/candidate/compare', label: 'Compare Offers', icon: Scale },
  { to: '/transparency', label: 'Transparency', icon: BarChart3 },
  { to: '/fraud-reports', label: 'Report Fraud', icon: Flag },
  { to: '/candidate/profile', label: 'Candidate Profile', icon: UserCircle },
];

const HR_NAV: NavItem[] = [
  { to: '/hr', label: 'HR Overview', icon: LayoutDashboard, end: true },
  { to: '/hr/queue', label: 'Verification Queue', icon: ClipboardCheck },
  { to: '/hr/issue', label: 'Issue Official Offer', icon: FilePlus2 },
  { to: '/hr/check-candidate', label: 'Check Candidate Offers', icon: SearchCheck },
  { to: '/hr/resumes', label: 'Candidate Resumes', icon: FileText },
  { to: '/hr/records', label: 'Company Records', icon: ScrollText },
  { to: '/transparency', label: 'Transparency', icon: BarChart3 },
  { to: '/blacklist-registry', label: 'Blacklist Registry', icon: AlertOctagon },
  { to: '/fraud-reports', label: 'Report Fraud', icon: Flag },
];

const COMPANY_ADMIN_NAV: NavItem[] = [
  { to: '/company', label: 'Company & Verification', icon: Building2, end: true },
  { to: '/company/team', label: 'HR Team Members', icon: UserCheck },
  { to: '/company/bulk-issue', label: 'Bulk Issue CSV', icon: FileSpreadsheet },
  { to: '/hr/queue', label: 'Verification Queue', icon: ClipboardCheck },
  { to: '/hr/issue', label: 'Issue Official Offer', icon: FilePlus2 },
  { to: '/hr/check-candidate', label: 'Check Candidate Offers', icon: SearchCheck },
  { to: '/hr/resumes', label: 'Candidate Resumes', icon: FileText },
  { to: '/hr/records', label: 'Company Records', icon: ScrollText },
  { to: '/transparency', label: 'Transparency', icon: BarChart3 },
  { to: '/blacklist-registry', label: 'Blacklist Registry', icon: AlertOctagon },
  { to: '/fraud-reports', label: 'Report Fraud', icon: Flag },
];

const ADMIN_NAV: NavItem[] = [
  { to: '/admin', label: 'Admin Overview', icon: LayoutDashboard, end: true },
  { to: '/transparency', label: 'Transparency Charts', icon: BarChart3 },
  { to: '/admin/fraud', label: 'Fraud Investigations', icon: ShieldAlert },
  { to: '/admin/blacklist', label: 'Blacklist & Appeals', icon: AlertOctagon },
  { to: '/admin/governance', label: 'Approvals & Audit', icon: UserCheck },
  { to: '/admin/decisions', label: 'Decisions Log', icon: Gavel },
  { to: '/blacklist-registry', label: 'Public-Safe Registry', icon: Scale },
  { to: '/fraud-reports', label: 'Report Fraud', icon: Flag },
];

const LAYOUT_CACHE_TTL_MS = 15_000;
let layoutFeedCache: {
  userKey: string;
  expiresAt: number;
  notifications: NotificationItem[];
  unreadCount: number;
  consentRequests: ConsentRequestItem[];
} | null = null;

export function DashboardLayout({
  children,
  pageTitle,
  pageSubtitle,
}: {
  children: React.ReactNode;
  pageTitle?: string;
  pageSubtitle?: string;
}) {
  const { user, logout } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [consentRequests, setConsentRequests] = useState<ConsentRequestItem[]>([]);
  const [notifLoading, setNotifLoading] = useState(false);
  const [respondingId, setRespondingId] = useState<string | null>(null);

  const notifRef = useRef<HTMLDivElement | null>(null);

  const fetchNotificationsAndRequests = useCallback(
    async (force = false) => {
      if (!user) return;
      const userKey = user.id || user.email;
      const now = Date.now();
      if (!force && layoutFeedCache && layoutFeedCache.userKey === userKey && layoutFeedCache.expiresAt > now) {
        setNotifications(layoutFeedCache.notifications);
        setUnreadCount(layoutFeedCache.unreadCount);
        setConsentRequests(layoutFeedCache.consentRequests);
        return;
      }

      try {
        const [notifRes, reqRes] = await Promise.all([
          api.listNotifications(),
          user.role === 'candidate'
            ? api.listConsentRequests()
            : Promise.resolve({ success: true, requests: [] }),
        ]);
        const nextNotifications = notifRes.notifications || [];
        const nextUnreadCount = notifRes.unreadCount || 0;
        const nextRequests = (reqRes.requests || []).filter(
          (r: ConsentRequestItem) => r.status === 'pending'
        );
        layoutFeedCache = {
          userKey,
          expiresAt: Date.now() + LAYOUT_CACHE_TTL_MS,
          notifications: nextNotifications,
          unreadCount: nextUnreadCount,
          consentRequests: nextRequests,
        };
        setNotifications(nextNotifications);
        setUnreadCount(nextUnreadCount);
        setConsentRequests(nextRequests);
      } catch {
        // Quietly ignore polling glitches so UI stays calm
      }
    },
    [user]
  );

  useEffect(() => {
    fetchNotificationsAndRequests(false);
  }, [fetchNotificationsAndRequests, location.pathname]);

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!notifOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setNotifOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [notifOpen]);

  const handleMarkRead = async (id: string) => {
    try {
      await api.markNotificationRead(id);
      setNotifications((prev) => {
        const updated = prev.map((n) => (n._id === id ? { ...n, isRead: true } : n));
        if (layoutFeedCache) layoutFeedCache.notifications = updated;
        return updated;
      });
      setUnreadCount((c) => {
        const next = Math.max(0, c - 1);
        if (layoutFeedCache) layoutFeedCache.unreadCount = next;
        return next;
      });
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Could not update notification'));
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await api.markAllNotificationsRead();
      setNotifications((prev) => {
        const updated = prev.map((n) => ({ ...n, isRead: true }));
        if (layoutFeedCache) layoutFeedCache.notifications = updated;
        return updated;
      });
      setUnreadCount(0);
      if (layoutFeedCache) layoutFeedCache.unreadCount = 0;
      toast.success('All notifications marked as read');
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Could not mark notifications read'));
    }
  };

  const handleConsentDecision = async (
    requestId: string,
    decision: 'approved' | 'rejected'
  ) => {
    setRespondingId(requestId);
    try {
      await api.respondConsentRequest(requestId, decision);
      toast.success(
        decision === 'approved'
          ? 'Consent granted to requesting HR'
          : 'Consent request denied'
      );
      await fetchNotificationsAndRequests(true);
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Failed to respond to consent request'));
    } finally {
      setRespondingId(null);
    }
  };

  const handleLogout = () => {
    layoutFeedCache = null;
    logout();
    toast.success('Signed out of Signet');
    navigate('/');
  };

  const navItems: NavItem[] =
    user?.role === 'candidate'
      ? CANDIDATE_NAV
      : user?.role === 'hr'
      ? user.hrVerificationStatus === 'approved'
        ? HR_NAV
        : [HR_NAV[0], HR_NAV[5], HR_NAV[7]]
      : user?.role === 'company_admin'
      ? COMPANY_ADMIN_NAV
      : ADMIN_NAV;

  const pendingBadgeCount = unreadCount + consentRequests.length;

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#FBF7EC] dark:bg-[#1E1712] border-r border-[#B8913F]/30">
      <div className="px-5 py-5 border-b border-[#B8913F]/25 flex items-center justify-between">
        <Link to="/" className="flex items-center gap-3 group">
          <SignetWaxSeal size={36} />
          <div>
            <span className="font-display text-xl font-bold tracking-tight text-[#1B2A41] dark:text-[#F5EFE0] block leading-none">
              Signet
            </span>
            <span className="font-stamp text-[10px] uppercase tracking-[0.18em] text-[#8E6C27] dark:text-[#D4AF63]">
              OfferTrust Ledger
            </span>
          </div>
        </Link>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          aria-label="Close navigation drawer"
          className="lg:hidden p-1.5 text-[#4B5568] dark:text-[#C7B99E] cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 px-3 py-5 space-y-1.5 overflow-y-auto" aria-label="Portal navigation">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3.5 py-2.5 rounded text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-[#7A1F2B] text-[#F5EFE0] shadow-xs'
                    : 'text-[#1B2A41] dark:text-[#E7DEC8] hover:bg-[#ECE3CE] dark:hover:bg-[#292019]'
                }`
              }
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}

        <div className="pt-4 mt-4 border-t border-[#B8913F]/25 space-y-1">
          <Link
            to="/verify"
            className="flex items-center gap-3 px-3.5 py-2.5 rounded text-sm text-[#4B5568] dark:text-[#C7B99E] hover:bg-[#ECE3CE] dark:hover:bg-[#292019] transition-colors"
          >
            <ShieldCheck className="w-4 h-4 shrink-0 text-[#B8913F] dark:text-[#D4AF63]" />
            <span>Public Offer Verifier</span>
          </Link>
          <Link
            to="/ledger"
            className="flex items-center gap-3 px-3.5 py-2.5 rounded text-sm text-[#4B5568] dark:text-[#C7B99E] hover:bg-[#ECE3CE] dark:hover:bg-[#292019] transition-colors"
          >
            <Link2 className="w-4 h-4 shrink-0 text-[#B8913F] dark:text-[#D4AF63]" />
            <span>Ledger Explorer</span>
          </Link>
        </div>
      </nav>

      <div className="p-4 border-t border-[#B8913F]/25 space-y-3">
        <div className="px-2">
          <p className="text-xs font-stamp uppercase tracking-wider text-[#8E6C27] dark:text-[#D4AF63]">
            {user?.role.replace('_', ' ')}
          </p>
          <p className="text-sm font-semibold text-[#1B2A41] dark:text-[#F5EFE0] truncate">
            {user?.name}
          </p>
          <p className="text-xs text-[#4B5568] dark:text-[#C7B99E] truncate">
            {user?.email}
          </p>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="w-full flex items-center justify-center gap-2 px-3.5 py-2 rounded border border-[#B8913F]/40 text-sm font-medium text-[#7A1F2B] dark:text-[#E26D7B] hover:bg-[#7A1F2B]/10 transition-colors cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen parchment-surface flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileOpen(false)}
              className="fixed inset-0 bg-[#15100C]/60"
            />
            <motion.aside
              initial={{ x: -270 }}
              animate={{ x: 0 }}
              exit={{ x: -270 }}
              transition={{ type: 'spring', stiffness: 320, damping: 32 }}
              className="relative z-10 w-68 max-w-[85vw] h-full"
            >
              {sidebarContent}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 h-16 bg-[#FBF7EC]/95 dark:bg-[#1E1712]/95 backdrop-blur-sm border-b border-[#B8913F]/30 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 rounded border border-[#B8913F]/35 text-[#1B2A41] dark:text-[#F5EFE0] cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              {pageTitle && (
                <h1 className="font-display text-lg sm:text-xl font-bold text-[#1B2A41] dark:text-[#F5EFE0] truncate">
                  {pageTitle}
                </h1>
              )}
              {pageSubtitle && (
                <p className="hidden sm:block text-xs text-[#4B5568] dark:text-[#C7B99E] truncate">
                  {pageSubtitle}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? 'Switch to Parchment Light mode' : 'Switch to Candlelit Dark mode'}
              title={isDark ? 'Parchment Light' : 'Candlelit Dark'}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-[#B8913F]/40 text-xs font-medium text-[#1B2A41] dark:text-[#D4AF63] hover:bg-[#ECE3CE] dark:hover:bg-[#292019] transition-colors cursor-pointer"
            >
              {isDark ? <Sun className="w-3.5 h-3.5" /> : <Flame className="w-3.5 h-3.5 text-[#B8913F]" />}
              <span className="hidden sm:inline">{isDark ? 'Parchment' : 'Candlelit'}</span>
            </button>

            {/* Notification Bell + Consent Requests Popover */}
            <div className="relative" ref={notifRef}>
              <button
                type="button"
                onClick={async () => {
                  const next = !notifOpen;
                  setNotifOpen(next);
                  if (next) {
                    setNotifLoading(true);
                    await fetchNotificationsAndRequests(true);
                    setNotifLoading(false);
                  }
                }}
                aria-label="Open notifications and consent requests"
                className="relative p-2 rounded border border-[#B8913F]/40 text-[#1B2A41] dark:text-[#F5EFE0] hover:bg-[#ECE3CE] dark:hover:bg-[#292019] transition-colors cursor-pointer"
              >
                <Bell className="w-4 h-4" />
                {pendingBadgeCount > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#7A1F2B] text-[#F5EFE0] text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {pendingBadgeCount > 9 ? '9+' : pendingBadgeCount}
                  </span>
                )}
              </button>

              <AnimatePresence>
                {notifOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 6, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 6, scale: 0.98 }}
                    transition={{ duration: 0.14 }}
                    className="absolute right-0 mt-2 w-88 sm:w-96 max-w-[calc(100vw-2rem)] notary-card p-4 z-50 max-h-[75vh] overflow-y-auto space-y-4"
                  >
                    <div className="flex items-center justify-between border-b border-[#B8913F]/25 pb-2.5">
                      <div>
                        <h2 className="font-display text-sm font-bold text-[#1B2A41] dark:text-[#F5EFE0]">
                          Notary Dispatch & Requests
                        </h2>
                        <p className="text-[11px] text-[#4B5568] dark:text-[#C7B99E]">
                          {unreadCount} unread · {consentRequests.length} pending consent
                        </p>
                      </div>
                      {unreadCount > 0 && (
                        <button
                          type="button"
                          onClick={handleMarkAllRead}
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#7A1F2B] dark:text-[#D4AF63] hover:underline cursor-pointer"
                        >
                          <CheckCheck className="w-3.5 h-3.5" />
                          Mark all read
                        </button>
                      )}
                    </div>

                    {notifLoading ? (
                      <p className="text-xs text-[#4B5568] dark:text-[#C7B99E] py-4 text-center">
                        Loading dispatches...
                      </p>
                    ) : (
                      <>
                        {consentRequests.length > 0 && (
                          <div className="space-y-2">
                            <p className="font-stamp text-[11px] uppercase tracking-wider text-[#7A1F2B] dark:text-[#D4AF63]">
                              Pending Consent Requests
                            </p>
                            {consentRequests.map((req) => (
                              <div
                                key={req._id}
                                className="p-3 rounded border border-[#B8913F]/40 bg-[#F5EFE0] dark:bg-[#15100C] space-y-2"
                              >
                                <div className="text-xs">
                                  <p className="font-semibold text-[#1B2A41] dark:text-[#F5EFE0]">
                                    {req.requesterId?.name || 'HR Recruiter'} ·{' '}
                                    {req.requesterCompanyId?.name || 'Verified Company'}
                                  </p>
                                  <p className="text-[#4B5568] dark:text-[#C7B99E] mt-0.5">
                                    Offer{' '}
                                    <span className="font-stamp">
                                      {req.offerId?.offerId}
                                    </span>{' '}
                                    ({req.offerId?.companyName})
                                  </p>
                                  <p className="text-[#4B5568] dark:text-[#C7B99E] mt-1 italic">
                                    “{req.reason}”
                                  </p>
                                  <p className="text-[11px] text-[#8E6C27] dark:text-[#D4AF63] mt-1">
                                    Scope: {req.requestedScope.join(', ')}
                                  </p>
                                </div>
                                <div className="flex items-center gap-2 pt-1">
                                  <button
                                    type="button"
                                    disabled={respondingId === req._id}
                                    onClick={() => handleConsentDecision(req._id, 'approved')}
                                    className="flex-1 py-1.5 px-2.5 rounded bg-[#4F6F52] hover:bg-[#3F5A42] text-[#F5EFE0] text-xs font-medium cursor-pointer disabled:opacity-50"
                                  >
                                    Approve
                                  </button>
                                  <button
                                    type="button"
                                    disabled={respondingId === req._id}
                                    onClick={() => handleConsentDecision(req._id, 'rejected')}
                                    className="flex-1 py-1.5 px-2.5 rounded border border-[#7A1F2B]/50 text-[#7A1F2B] dark:text-[#E26D7B] hover:bg-[#7A1F2B]/10 text-xs font-medium cursor-pointer disabled:opacity-50"
                                  >
                                    Deny
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}

                        <div className="space-y-2">
                          <p className="font-stamp text-[11px] uppercase tracking-wider text-[#8E6C27] dark:text-[#D4AF63]">
                            Recent Activity
                          </p>
                          {notifications.length === 0 ? (
                            <p className="text-xs text-[#4B5568] dark:text-[#C7B99E] py-3 text-center">
                              No notifications yet.
                            </p>
                          ) : (
                            notifications.slice(0, 8).map((n) => (
                              <div
                                key={n._id}
                                className={`p-2.5 rounded border text-xs transition-colors ${
                                  n.isRead
                                    ? 'border-[#B8913F]/20 opacity-75'
                                    : 'border-[#B8913F]/50 bg-[#F5EFE0]/70 dark:bg-[#292019]/70'
                                }`}
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <p className="font-semibold text-[#1B2A41] dark:text-[#F5EFE0]">
                                    {n.title}
                                  </p>
                                  {!n.isRead && (
                                    <button
                                      type="button"
                                      onClick={() => handleMarkRead(n._id)}
                                      title="Mark as read"
                                      className="p-1 text-[#4F6F52] dark:text-[#8DC092] hover:bg-[#4F6F52]/10 rounded cursor-pointer shrink-0"
                                    >
                                      <Check className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>
                                <p className="text-[#4B5568] dark:text-[#C7B99E] mt-0.5 leading-relaxed">
                                  {n.message}
                                </p>
                                <p className="text-[10px] text-[#8E6C27] dark:text-[#D4AF63] mt-1">
                                  {formatDateTime(n.createdAt)}
                                </p>
                              </div>
                            ))
                          )}
                        </div>
                      </>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </header>

        {/* Page Body */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2 }}
          >
            {children}
          </motion.div>
        </main>
      </div>

      <ChatWidget />
    </div>
  );
}
