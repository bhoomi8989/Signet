import React from 'react';
import { Link } from 'react-router-dom';
import { SignetWaxSeal } from './SignetLogo.tsx';

export function EmptyState({
  title,
  description,
  actionLabel,
  actionTo,
  onAction,
}: {
  title: string;
  description: string;
  actionLabel?: string;
  actionTo?: string;
  onAction?: () => void;
}) {
  return (
    <div className="notary-card p-10 text-center max-w-lg mx-auto space-y-4">
      <div className="flex justify-center opacity-85">
        <SignetWaxSeal size={52} />
      </div>
      <h3 className="font-display text-xl font-bold text-[#1B2A41] dark:text-[#F5EFE0]">
        {title}
      </h3>
      <p className="text-sm text-[#4B5568] dark:text-[#C7B99E] leading-relaxed">
        {description}
      </p>
      {actionLabel && actionTo && (
        <div className="pt-2">
          <Link
            to={actionTo}
            className="inline-flex items-center px-5 py-2.5 bg-[#7A1F2B] hover:bg-[#621822] text-[#F5EFE0] text-sm font-medium rounded transition-colors"
          >
            {actionLabel}
          </Link>
        </div>
      )}
      {actionLabel && onAction && !actionTo && (
        <div className="pt-2">
          <button
            type="button"
            onClick={onAction}
            className="inline-flex items-center px-5 py-2.5 bg-[#7A1F2B] hover:bg-[#621822] text-[#F5EFE0] text-sm font-medium rounded transition-colors cursor-pointer"
          >
            {actionLabel}
          </button>
        </div>
      )}
    </div>
  );
}
