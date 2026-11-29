import { CACHE_TTL_MS } from '../config/constants.ts';

const analyticsCache = new Map<string, { expiresAt: number; payload: unknown }>();

export function clearAnalyticsCache(): void {
  analyticsCache.clear();
}

export function getCachedAnalytics<T>(key: string): T | null {
  const entry = analyticsCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    analyticsCache.delete(key);
    return null;
  }
  return entry.payload as T;
}

export function setCachedAnalytics(key: string, payload: unknown): void {
  if (analyticsCache.size >= CACHE_TTL_MS.ANALYTICS_MAX_ENTRIES) {
    const oldestKey = analyticsCache.keys().next().value;
    if (oldestKey !== undefined) analyticsCache.delete(oldestKey);
  }
  analyticsCache.set(key, {
    expiresAt: Date.now() + CACHE_TTL_MS.ANALYTICS_MS,
    payload,
  });
}
