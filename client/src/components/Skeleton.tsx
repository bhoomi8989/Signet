import React from 'react';

export function SkeletonBox({ className = '' }: { className?: string }) {
  return (
    <div
      className={`animate-pulse rounded bg-[#B8913F]/15 dark:bg-[#D4AF63]/10 ${className}`}
      aria-hidden="true"
    />
  );
}

export function OfferCardSkeleton() {
  return (
    <div className="notary-card p-5 space-y-4">
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-2 flex-1">
          <SkeletonBox className="h-3 w-28" />
          <SkeletonBox className="h-5 w-48" />
          <SkeletonBox className="h-4 w-36" />
        </div>
        <SkeletonBox className="h-7 w-20 rounded-full" />
      </div>
      <div className="grid grid-cols-3 gap-3 pt-2">
        <SkeletonBox className="h-10 w-full" />
        <SkeletonBox className="h-10 w-full" />
        <SkeletonBox className="h-10 w-full" />
      </div>
    </div>
  );
}

export function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="notary-card p-5 space-y-3">
            <SkeletonBox className="h-3 w-24" />
            <SkeletonBox className="h-8 w-16" />
            <SkeletonBox className="h-3 w-32" />
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <OfferCardSkeleton />
        <OfferCardSkeleton />
      </div>
    </div>
  );
}
