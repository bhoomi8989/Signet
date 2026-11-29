export function formatCurrency(amount: number | null | undefined, currency = 'INR'): string {
  if (amount === null || amount === undefined || Number.isNaN(amount)) {
    return 'Redacted';
  }
  if (currency === 'INR') {
    const abs = Math.abs(amount);
    if (abs >= 10000000) {
      return `₹${(amount / 10000000).toFixed(2)} Cr`;
    }
    if (abs >= 100000) {
      return `₹${(amount / 100000).toFixed(2)} LPA`;
    }
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0,
    }).format(amount);
  }
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatExactCurrency(amount: number | null | undefined, currency = 'INR'): string {
  if (amount === null || amount === undefined || Number.isNaN(amount)) {
    return 'Redacted';
  }
  return new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en-US', {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatDate(dateInput?: string | Date | null): string {
  if (!dateInput) return '—';
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDateTime(dateInput?: string | Date | null): string {
  if (!dateInput) return '—';
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function getRiskMeta(score: number): {
  label: string;
  textClass: string;
  barClass: string;
  description: string;
} {
  if (score < 25) {
    return {
      label: 'Low Risk',
      textClass: 'text-[#4F6F52] dark:text-[#6A946E]',
      barClass: 'bg-[#4F6F52] dark:bg-[#6A946E]',
      description: 'Consistent metadata and clean verification signals.',
    };
  }
  if (score < 55) {
    return {
      label: 'Moderate Review',
      textClass: 'text-[#9A7120] dark:text-[#D4AF63]',
      barClass: 'bg-[#B8913F] dark:bg-[#D4AF63]',
      description: 'Requires HR verification or minor document clarification.',
    };
  }
  return {
    label: 'High Risk',
    textClass: 'text-[#7A1F2B] dark:text-[#E26D7B]',
    barClass: 'bg-[#7A1F2B] dark:bg-[#A83342]',
    description: 'Significant anomalies flagged for placement review.',
  };
}

export function getErrorMessage(err: unknown, fallback = 'An unexpected error occurred.'): string {
  if (err instanceof Error && err.message) {
    return err.message;
  }
  if (typeof err === 'string' && err.trim()) {
    return err;
  }
  return fallback;
}
