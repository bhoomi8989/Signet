import React from 'react';
import { motion } from 'framer-motion';
import { Check, Clock, ShieldAlert, X } from 'lucide-react';
import { CandidateOfferStatus, OfferStatus } from '../types/index.ts';

export function VerificationStamp({
  status,
  size = 'sm',
  animate = false,
}: {
  status: OfferStatus;
  size?: 'sm' | 'lg';
  animate?: boolean;
}) {
  const isLg = size === 'lg';

  if (status === 'Verified') {
    const Wrapper = animate ? motion.div : 'div';
    const animProps = animate
      ? {
          initial: { scale: 1.55, opacity: 0, rotate: -14 },
          animate: { scale: 1, opacity: 1, rotate: -4 },
          transition: { type: 'spring' as const, stiffness: 280, damping: 18 },
        }
      : {};

    return (
      <Wrapper
        {...animProps}
        className={`inline-flex items-center justify-center rounded-full border-2 border-[#4F6F52] dark:border-[#6A946E] bg-[#4F6F52]/10 dark:bg-[#6A946E]/15 text-[#3B573E] dark:text-[#8DC092] font-stamp uppercase tracking-wider shadow-[inset_0_0_0_2px_rgba(79,111,82,0.22)] select-none ${
          isLg ? 'w-24 h-24 flex-col text-[11px] gap-1 text-center p-2' : 'px-2.5 py-1 text-[11px] gap-1.5'
        }`}
        title="Cryptographically Verified Offer"
      >
        <Check className={isLg ? 'w-5 h-5 stroke-[2.5]' : 'w-3.5 h-3.5 stroke-[2.5]'} />
        <span>Verified</span>
      </Wrapper>
    );
  }

  if (status === 'Rejected') {
    const Wrapper = animate ? motion.div : 'div';
    const animProps = animate
      ? {
          initial: { scale: 1.4, opacity: 0, rotate: -12 },
          animate: { scale: 1, opacity: 1, rotate: -6 },
          transition: { type: 'spring' as const, stiffness: 260, damping: 18 },
        }
      : {};

    return (
      <Wrapper
        {...animProps}
        className={`inline-flex items-center justify-center border-2 border-dashed border-[#7A1F2B] dark:border-[#E26D7B] bg-[#7A1F2B]/10 text-[#7A1F2B] dark:text-[#E26D7B] font-stamp uppercase tracking-widest -rotate-3 select-none ${
          isLg ? 'px-4 py-2 text-sm gap-2' : 'px-2.5 py-1 text-[11px] gap-1'
        }`}
        title="Offer Verification Rejected"
      >
        <X className="w-3.5 h-3.5 stroke-[2.5]" />
        <span>Rejected</span>
      </Wrapper>
    );
  }

  if (status === 'Pending Verification') {
    return (
      <div
        className={`inline-flex items-center justify-center border border-dashed border-[#B8913F]/75 bg-[#B8913F]/10 text-[#7F5D18] dark:text-[#D4AF63] font-stamp uppercase tracking-wider opacity-90 select-none ${
          isLg ? 'px-4 py-2 text-xs gap-2' : 'px-2.5 py-1 text-[11px] gap-1.5'
        }`}
        title="Awaiting HR or Automated Verification"
      >
        <Clock className="w-3.5 h-3.5" />
        <span>Pending</span>
      </div>
    );
  }

  return (
    <div
      className={`inline-flex items-center justify-center border border-[#64748B]/60 bg-[#64748B]/10 text-[#475569] dark:text-[#94A3B8] font-stamp uppercase tracking-wider select-none ${
        isLg ? 'px-4 py-2 text-xs gap-2' : 'px-2.5 py-1 text-[11px] gap-1.5'
      }`}
      title="Offer Validity Expired"
    >
      <ShieldAlert className="w-3.5 h-3.5" />
      <span>Expired</span>
    </div>
  );
}

export function OfferLifecycleLabel({ status }: { status: CandidateOfferStatus }) {
  const styles: Record<CandidateOfferStatus, string> = {
    Offered: 'text-[#1B2A41] dark:text-[#D4AF63]',
    Accepted: 'text-[#4F6F52] dark:text-[#8DC092] font-semibold',
    Joined: 'text-[#3B573E] dark:text-[#A3D6A8] font-semibold',
    Declined: 'text-[#7A1F2B] dark:text-[#E26D7B]',
    Withdrawn: 'text-[#64748B] dark:text-[#94A3B8]',
  };

  return (
    <span className={`text-xs font-medium tracking-wide ${styles[status] || ''}`}>
      {status}
    </span>
  );
}
