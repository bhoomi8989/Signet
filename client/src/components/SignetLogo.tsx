import React from 'react';

export function SignetWaxSeal({
  size = 40,
  className = '',
}: {
  size?: number;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Scalloped wax edge */}
      <path
        d="M32 3C35.8 3 38.2 5.4 41.5 6.4C44.9 7.4 48.2 6.8 50.8 9.2C53.4 11.6 53 15.1 54.4 18.2C55.9 21.4 59 23.6 59.5 27.2C60 30.8 57.6 33.7 57.6 37.3C57.6 40.9 59.4 44.3 57.6 47.6C55.8 50.8 52.1 51.4 49.5 53.8C46.9 56.2 46 59.7 42.5 60.7C39 61.7 35.8 59.4 32 59.4C28.2 59.4 25 61.7 21.5 60.7C18 59.7 17.1 56.2 14.5 53.8C11.9 51.4 8.2 50.8 6.4 47.6C4.6 44.3 6.4 40.9 6.4 37.3C6.4 33.7 4 30.8 4.5 27.2C5 23.6 8.1 21.4 9.6 18.2C11 15.1 10.6 11.6 13.2 9.2C15.8 6.8 19.1 7.4 22.5 6.4C25.8 5.4 28.2 3 32 3Z"
        fill="#7A1F2B"
      />
      {/* Embossed gold ring */}
      <circle
        cx="32"
        cy="32"
        r="21"
        stroke="#D4AF63"
        strokeWidth="1.6"
        strokeDasharray="2.5 2"
      />
      <circle cx="32" cy="32" r="17.5" fill="#631722" stroke="#B8913F" strokeWidth="1.2" />
      {/* Monogram S + nib */}
      <path
        d="M36.5 23.5C36.5 21.5 34.4 20 31.8 20C28.9 20 27 21.6 27 23.7C27 26.2 29.5 27.1 32.3 28.1C35.3 29.1 37.8 30.4 37.8 33.7C37.8 36.7 35.2 38.7 31.7 38.7C28.6 38.7 26.4 37.1 26.2 34.8"
        stroke="#F5EFE0"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <circle cx="32" cy="43.5" r="1.5" fill="#D4AF63" />
    </svg>
  );
}

export function OrnamentalDivider({
  label,
  className = '',
}: {
  label?: string;
  className?: string;
}) {
  return (
    <div className={`flex items-center gap-3 ${className}`} role="separator">
      <div className="h-px flex-1 bg-gradient-to-r from-transparent via-[#B8913F]/50 to-[#B8913F]/70" />
      {label ? (
        <span className="font-stamp text-[11px] uppercase tracking-[0.22em] text-[#8E6C27] dark:text-[#D4AF63] px-1">
          {label}
        </span>
      ) : (
        <span className="text-[#B8913F] dark:text-[#D4AF63] text-xs select-none" aria-hidden="true">
          ✦
        </span>
      )}
      <div className="h-px flex-1 bg-gradient-to-l from-transparent via-[#B8913F]/50 to-[#B8913F]/70" />
    </div>
  );
}

export function CornerFlourishes() {
  return (
    <>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-2 left-2 w-4 h-4 border-t-2 border-l-2 border-[#B8913F]/60 dark:border-[#D4AF63]/50"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-2 right-2 w-4 h-4 border-t-2 border-r-2 border-[#B8913F]/60 dark:border-[#D4AF63]/50"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-2 left-2 w-4 h-4 border-b-2 border-l-2 border-[#B8913F]/60 dark:border-[#D4AF63]/50"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-2 right-2 w-4 h-4 border-b-2 border-r-2 border-[#B8913F]/60 dark:border-[#D4AF63]/50"
      />
    </>
  );
}
