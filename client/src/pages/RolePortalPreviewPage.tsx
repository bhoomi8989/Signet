import React from 'react';
import { Clock, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { DashboardLayout } from '../components/DashboardLayout.tsx';
import { CornerFlourishes } from '../components/SignetLogo.tsx';
import { useAuth } from '../context/AuthContext.tsx';

export function RolePortalPreviewPage({ portalTitle }: { portalTitle: string }) {
  const { user } = useAuth();

  return (
    <DashboardLayout
      pageTitle={portalTitle}
      pageSubtitle={`Signed in as ${user?.name} (${user?.role.replace('_', ' ')})`}
    >
      <div className="relative notary-card p-7 sm:p-10 max-w-2xl space-y-5">
        <CornerFlourishes />
        <div className="flex items-center gap-2.5 text-[#7A1F2B] dark:text-[#D4AF63]">
          {user?.role === 'hr' && user.hrVerificationStatus === 'pending' ? (
            <Clock className="w-5 h-5" />
          ) : (
            <ShieldCheck className="w-5 h-5" />
          )}
          <span className="font-stamp text-xs uppercase tracking-wider">
            {user?.role === 'hr'
              ? `HR Status: ${user.hrVerificationStatus}`
              : 'Authenticated Session Active'}
          </span>
        </div>

        <h2 className="font-display text-2xl font-bold">
          Welcome, {user?.name}
        </h2>
        <p className="text-sm text-[#4B5568] dark:text-[#C7B99E] leading-relaxed">
          Your role credentials ({user?.role.replace('_', ' ')}) are verified on the backend. The full interactive {portalTitle} console is scheduled for the upcoming phase. Meanwhile, you can test public certificate lookups below.
        </p>

        <div className="flex flex-wrap gap-3 pt-2">
          <Link
            to="/verify/SG-2026-0003E8"
            className="px-4 py-2 rounded bg-[#7A1F2B] hover:bg-[#621822] text-[#F5EFE0] text-sm font-medium"
          >
            Inspect Sample Verified Certificate
          </Link>
          <Link
            to="/login"
            className="px-4 py-2 rounded border border-[#B8913F]/50 text-sm font-medium hover:bg-[#ECE3CE] dark:hover:bg-[#292019]"
          >
            Switch Demo Role
          </Link>
        </div>
      </div>
    </DashboardLayout>
  );
}
