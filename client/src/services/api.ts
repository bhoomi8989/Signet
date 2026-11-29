import {
  AdminSummary,
  AnalyticsOverview,
  AppealItem,
  AuditLogItem,
  BlacklistEntryItem,
  BlacklistRegistryItem,
  BulkCsvRow,
  BulkPreviewResult,
  CandidateOtherOfferResult,
  CompanySummary,
  ComparedOfferItem,
  ConsentGrantItem,
  ConsentRequestItem,
  FraudReportItem,
  HRMemberItem,
  HrReadyResumeItem,
  IntegrityCheckResult,
  LedgerBlockItem,
  MarketBenchmarkItem,
  NotificationItem,
  OcrPrefillData,
  OfferConsentSettings,
  OfferRecord,
  PublicVerificationResult,
  ResumeRecord,
  SuppressedBenchmarkItem,
  UserProfile,
  VerificationQueueOffer,
} from '../types/index.ts';

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: Record<string, unknown>;

  constructor(
    message: string,
    status = 500,
    code = 'API_ERROR',
    details?: Record<string, unknown>
  ) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

const API_BASE = ((import.meta as unknown as { env?: Record<string, string> }).env?.VITE_API_URL || '')
  .trim()
  .replace(/\/$/, '');

function apiUrl(path: string): string {
  return API_BASE ? `${API_BASE}${path}` : path;
}

// Held strictly in JS memory per security best practices (never persisted in localStorage)
let inMemoryJwtToken: string | null = null;
let unauthorizedHandler: (() => void) | null = null;

export function setAuthToken(token: string | null) {
  inMemoryJwtToken = token;
}

export function getAuthToken(): string | null {
  return inMemoryJwtToken;
}

export function setUnauthorizedHandler(handler: (() => void) | null) {
  unauthorizedHandler = handler;
}

const inFlightGetRequests = new Map<string, Promise<unknown>>();

async function request<T>(
  path: string,
  options: RequestInit & { skipAuthRedirect?: boolean } = {}
): Promise<T> {
  const method = (options.method || 'GET').toUpperCase();
  const fullUrl = apiUrl(path);
  const canDedupe = method === 'GET' && !options.signal;
  const dedupeKey = `${inMemoryJwtToken || ''}:${fullUrl}`;

  if (canDedupe) {
    const existing = inFlightGetRequests.get(dedupeKey);
    if (existing) {
      return existing as Promise<T>;
    }
  }

  const exec = (async (): Promise<T> => {
    const headers = new Headers(options.headers || {});
    if (inMemoryJwtToken && !headers.has('Authorization')) {
      headers.set('Authorization', `Bearer ${inMemoryJwtToken}`);
    }
    if (options.body && !(options.body instanceof FormData) && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }

    const res = await fetch(fullUrl, {
      ...options,
      headers,
    });

    const contentType = res.headers.get('content-type') || '';
    const isJson = contentType.includes('application/json');
    const payload = isJson ? await res.json() : null;

    if (!res.ok) {
      if (res.status === 401 && !options.skipAuthRedirect && unauthorizedHandler) {
        unauthorizedHandler();
      }
      throw new ApiError(
        payload?.message || `Request failed with status ${res.status}`,
        res.status,
        payload?.code || 'REQUEST_FAILED',
        payload?.details
      );
    }

    return payload as T;
  })();

  if (canDedupe) {
    inFlightGetRequests.set(dedupeKey, exec);
    exec.finally(() => {
      inFlightGetRequests.delete(dedupeKey);
    });
  }

  return exec;
}

async function downloadBlob(path: string, fallbackFilename: string): Promise<void> {
  const headers = new Headers();
  if (inMemoryJwtToken) {
    headers.set('Authorization', `Bearer ${inMemoryJwtToken}`);
  }
  const res = await fetch(apiUrl(path), { headers });
  if (!res.ok) {
    const errPayload = await res.json().catch(() => null);
    throw new ApiError(
      errPayload?.message || 'Document download failed',
      res.status,
      errPayload?.code || 'DOWNLOAD_FAILED'
    );
  }
  const blob = await res.blob();
  const disp = res.headers.get('content-disposition') || '';
  const match = disp.match(/filename="?([^"]+)"?/i);
  const filename = match ? match[1] : fallbackFilename;

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export const api = {
  // Public & Health
  health: () => request<{ success: boolean; rsaKeyId: string; dbMode: string }>('/api/health'),
  publicVerifyOffer: (offerId: string) =>
    request<{ success: boolean; valid: boolean; verification: PublicVerificationResult }>(
      `/api/offers/public/verify/${encodeURIComponent(offerId)}`,
      { skipAuthRedirect: true }
    ),
  publicLedger: () => request<{ success: boolean; count: number; blocks: LedgerBlockItem[] }>('/api/ledger'),
  verifyLedgerChain: () => request<{ success: boolean; integrity: IntegrityCheckResult }>('/api/ledger/verify'),
  listCompanies: (params?: { verified?: boolean }) =>
    request<{ success: boolean; companies: CompanySummary[] }>(
      `/api/companies${params?.verified ? '?verified=true' : ''}`
    ),

  // Auth
  login: (email: string, password: string) =>
    request<{ success: boolean; token: string; user: UserProfile }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
      skipAuthRedirect: true,
    }),
  register: (body: Record<string, unknown>) =>
    request<{ success: boolean; message: string; token: string; user: UserProfile }>(
      '/api/auth/register',
      {
        method: 'POST',
        body: JSON.stringify(body),
        skipAuthRedirect: true,
      }
    ),
  getMe: () => request<{ success: boolean; user: UserProfile }>('/api/auth/me'),

  // Appeals (available without login for blacklisted users)
  submitAppeal: (body: { blacklistEntryId?: string; email: string; reason: string; supportingDetails?: string }) =>
    request<{ success: boolean; appeal: AppealItem }>('/api/appeals', {
      method: 'POST',
      body: JSON.stringify(body),
      skipAuthRedirect: true,
    }),

  // Candidate Profile & Resume
  getCandidateProfile: () => request<{ success: boolean; profile: UserProfile }>('/api/candidate/profile'),
  updateCandidateProfile: (formOrBody: FormData | Record<string, unknown>) =>
    request<{ success: boolean; profile: UserProfile }>('/api/candidate/profile', {
      method: 'PUT',
      body: formOrBody instanceof FormData ? formOrBody : JSON.stringify(formOrBody),
    }),
  downloadResume: () => downloadBlob('/api/candidate/resume', 'resume.pdf'),

  // Offers
  getMyOffers: () => request<{ success: boolean; count: number; offers: OfferRecord[] }>('/api/candidate/offers'),
  getOfferById: (idOrCode: string) =>
    request<{ success: boolean; offer: OfferRecord }>(`/api/offers/${encodeURIComponent(idOrCode)}`),
  ocrPrefill: (file: File) => {
    const fd = new FormData();
    fd.append('document', file);
    return request<{ success: boolean; prefill: OcrPrefillData }>('/api/offers/ocr-prefill', {
      method: 'POST',
      body: fd,
    });
  },
  submitOffer: (formData: FormData) =>
    request<{ success: boolean; offer: OfferRecord }>('/api/offers', {
      method: 'POST',
      body: formData,
    }),
  updateCandidateOfferStatus: (
    idOrCode: string,
    candidateStatus: 'Offered' | 'Accepted' | 'Declined' | 'Withdrawn' | 'Joined',
    note?: string
  ) =>
    request<{ success: boolean; offer: OfferRecord }>(
      `/api/offers/${encodeURIComponent(idOrCode)}/candidate-status`,
      {
        method: 'PATCH',
        body: JSON.stringify({ candidateStatus, note }),
      }
    ),
  downloadOfferDocument: (idOrCode: string) =>
    downloadBlob(`/api/offers/${encodeURIComponent(idOrCode)}/document`, `${idOrCode}.pdf`),
  verifyOfferSignature: (idOrCode: string) =>
    request<{
      success: boolean;
      signed: boolean;
      valid: boolean;
      signatureValid?: boolean;
      documentIntegrityValid?: boolean;
      offerId?: string;
      status?: string;
      keyId?: string;
      algorithm?: string;
      payloadHash?: string;
      publicKey?: string;
      ledgerBlock?: {
        index: number;
        hash: string;
        prevHash: string;
        timestamp: string;
      } | null;
      message?: string;
    }>(`/api/offers/${encodeURIComponent(idOrCode)}/verify-signature`, {
      method: 'POST',
      skipAuthRedirect: true,
    }),
  fetchOfferDocumentBlob: async (idOrCode: string): Promise<{ blobUrl: string; mimeType: string }> => {
    const headers = new Headers();
    if (inMemoryJwtToken) {
      headers.set('Authorization', `Bearer ${inMemoryJwtToken}`);
    }
    const res = await fetch(apiUrl(`/api/offers/${encodeURIComponent(idOrCode)}/document`), {
      headers,
    });
    if (!res.ok) {
      const errPayload = await res.json().catch(() => null);
      throw new ApiError(
        errPayload?.message || 'Could not load document preview',
        res.status,
        errPayload?.code || 'PREVIEW_FAILED'
      );
    }
    const blob = await res.blob();
    return {
      blobUrl: URL.createObjectURL(blob),
      mimeType: res.headers.get('content-type') || blob.type || 'application/pdf',
    };
  },
  issueOfficialOffer: (body: Record<string, unknown>) =>
    request<{ success: boolean; offer: OfferRecord }>('/api/offers', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  updateOfferVerificationStatus: (
    idOrCode: string,
    status: 'Verified' | 'Rejected',
    rejectionReason?: string
  ) =>
    request<{ success: boolean; offer: OfferRecord }>(
      `/api/offers/${encodeURIComponent(idOrCode)}/status`,
      {
        method: 'PATCH',
        body: JSON.stringify({ status, rejectionReason }),
      }
    ),

  // HR Endpoints
  getVerificationQueue: (status?: string) =>
    request<{ success: boolean; count: number; queue: VerificationQueueOffer[] }>(
      `/api/hr/verification-queue${status ? `?status=${encodeURIComponent(status)}` : ''}`
    ),
  checkCandidateOtherOffers: (query: string) =>
    request<{ success: boolean; candidateEmail: string | null; count: number; offers: CandidateOtherOfferResult[] }>(
      `/api/hr/candidate-offers?query=${encodeURIComponent(query)}`
    ),
  listCompanyRecords: (params: {
    page?: number;
    limit?: number;
    status?: string;
    candidateStatus?: string;
    employmentType?: string;
    search?: string;
  } = {}) => {
    const qs = new URLSearchParams();
    if (params.page) qs.set('page', String(params.page));
    if (params.limit) qs.set('limit', String(params.limit));
    if (params.status) qs.set('status', params.status);
    if (params.candidateStatus) qs.set('candidateStatus', params.candidateStatus);
    if (params.employmentType) qs.set('employmentType', params.employmentType);
    if (params.search) qs.set('search', params.search);
    const query = qs.toString();
    return request<{
      success: boolean;
      page: number;
      limit: number;
      total: number;
      totalPages: number;
      records: OfferRecord[];
    }>(`/api/hr/records${query ? `?${query}` : ''}`);
  },
  exportCompanyRecordsCsv: () =>
    downloadBlob('/api/hr/records/export', 'signet-company-records.csv'),
  previewBulkOffersCsv: (payload: File | string) => {
    if (payload instanceof File) {
      const fd = new FormData();
      fd.append('csv', payload);
      return request<{ success: boolean } & BulkPreviewResult>('/api/hr/offers/bulk/preview', {
        method: 'POST',
        body: fd,
      });
    }
    return request<{ success: boolean } & BulkPreviewResult>('/api/hr/offers/bulk/preview', {
      method: 'POST',
      body: JSON.stringify({ csvText: payload }),
    });
  },
  confirmBulkOffersCsv: (rows: BulkCsvRow[]) =>
    request<{
      success: boolean;
      createdCount: number;
      skippedCount: number;
      offers: OfferRecord[];
      skipped: Array<{ candidateEmail: string; reason: string }>;
    }>('/api/hr/offers/bulk/confirm', {
      method: 'POST',
      body: JSON.stringify({ rows }),
    }),

  // Company Admin Endpoints
  getCompanyById: (id: string) =>
    request<{ success: boolean; company: CompanySummary }>(`/api/companies/${encodeURIComponent(id)}`),
  updateCompanyProfile: (id: string, body: Record<string, unknown>) =>
    request<{ success: boolean; company: CompanySummary }>(`/api/companies/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(body),
    }),
  listHRMembers: (status?: string) =>
    request<{ success: boolean; count: number; users: HRMemberItem[] }>(
      `/api/auth/hr${status ? `?status=${encodeURIComponent(status)}` : ''}`
    ),
  verifyHRMember: (userId: string, status: 'approved' | 'rejected') =>
    request<{ success: boolean; message: string; user: HRMemberItem }>(
      `/api/auth/hr/${encodeURIComponent(userId)}/verify`,
      {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }
    ),

  // Ledger Detail
  getLedgerBlockDetail: (indexOrHash: string | number) =>
    request<{ success: boolean; block: LedgerBlockItem }>(
      `/api/ledger/${encodeURIComponent(String(indexOrHash))}`,
      { skipAuthRedirect: true }
    ),

  // Consent
  requestConsent: (body: { offerId: string; requestedScope: string[]; reason: string }) =>
    request<{ success: boolean; consentRequest: ConsentRequestItem }>('/api/consent/requests', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  updateOfferConsentSettings: (
    offerId: string,
    body: {
      mode: 'all_verified_hr' | 'specific_company' | 'private';
      allowedCompanyIds: string[];
      visibility: {
        existence: boolean;
        company: boolean;
        role: boolean;
        ctcBreakdown: boolean;
        documentDownload: boolean;
      };
    }
  ) =>
    request<{ success: boolean; offerId: string; consentSettings: OfferConsentSettings }>(
      `/api/consent/offers/${encodeURIComponent(offerId)}/settings`,
      {
        method: 'PUT',
        body: JSON.stringify(body),
      }
    ),
  listConsentRequests: () =>
    request<{ success: boolean; requests: ConsentRequestItem[] }>('/api/consent/requests'),
  respondConsentRequest: (
    requestId: string,
    decision: 'approved' | 'rejected',
    grantedScope?: string[]
  ) =>
    request<{ success: boolean; consentRequest: ConsentRequestItem; grant: ConsentGrantItem | null }>(
      `/api/consent/requests/${encodeURIComponent(requestId)}/respond`,
      {
        method: 'PATCH',
        body: JSON.stringify({ decision, grantedScope }),
      }
    ),
  listConsentGrants: () => request<{ success: boolean; grants: ConsentGrantItem[] }>('/api/consent/grants'),
  revokeConsentGrant: (grantId: string) =>
    request<{ success: boolean; grant: ConsentGrantItem }>(
      `/api/consent/grants/${encodeURIComponent(grantId)}/revoke`,
      { method: 'PATCH' }
    ),

  // Notifications
  listNotifications: () =>
    request<{ success: boolean; unreadCount: number; notifications: NotificationItem[] }>('/api/notifications'),
  unreadNotificationCount: () =>
    request<{ success: boolean; unreadCount: number }>('/api/notifications/unread-count'),
  markNotificationRead: (id: string) =>
    request<{ success: boolean }>(`/api/notifications/${encodeURIComponent(id)}/read`, {
      method: 'PATCH',
    }),
  markAllNotificationsRead: () =>
    request<{ success: boolean }>('/api/notifications/read-all', { method: 'PATCH' }),

  // Analytics & Comparison
  getAnalyticsOverview: (params?: {
    companyId?: string;
    role?: string;
    startDate?: string;
    endDate?: string;
  }) => {
    const qs = new URLSearchParams();
    if (params?.companyId) qs.set('companyId', params.companyId);
    if (params?.role) qs.set('role', params.role);
    if (params?.startDate) qs.set('startDate', params.startDate);
    if (params?.endDate) qs.set('endDate', params.endDate);
    const q = qs.toString();
    return request<{ success: boolean; overview: AnalyticsOverview }>(
      `/api/analytics/overview${q ? `?${q}` : ''}`
    );
  },
  compareOffers: (offerIds: string[]) =>
    request<{ success: boolean; bestValueOfferId: string; offers: ComparedOfferItem[] }>(
      `/api/analytics/compare?offerIds=${encodeURIComponent(offerIds.join(','))}`
    ),
  getBenchmarks: () =>
    request<{
      success: boolean;
      kAnonymityMinimum: number;
      benchmarks: MarketBenchmarkItem[];
      suppressedRoles?: SuppressedBenchmarkItem[];
    }>('/api/analytics/benchmarks'),
  getAdminSummary: (params?: {
    companyId?: string;
    role?: string;
    startDate?: string;
    endDate?: string;
  }) => {
    const qs = new URLSearchParams();
    if (params?.companyId) qs.set('companyId', params.companyId);
    if (params?.role) qs.set('role', params.role);
    if (params?.startDate) qs.set('startDate', params.startDate);
    if (params?.endDate) qs.set('endDate', params.endDate);
    const q = qs.toString();
    return request<{ success: boolean; summary: AdminSummary }>(
      `/api/analytics/admin-summary${q ? `?${q}` : ''}`
    );
  },
  exportAdminAnalytics: (
    format: 'csv' | 'pdf',
    params?: { companyId?: string; role?: string; startDate?: string; endDate?: string }
  ) => {
    const qs = new URLSearchParams({ format });
    if (params?.companyId) qs.set('companyId', params.companyId);
    if (params?.role) qs.set('role', params.role);
    if (params?.startDate) qs.set('startDate', params.startDate);
    if (params?.endDate) qs.set('endDate', params.endDate);
    return downloadBlob(
      `/api/analytics/export?${qs.toString()}`,
      `signet-analytics-summary.${format}`
    );
  },

  // Platform Admin Governance
  verifyCompany: (
    companyId: string,
    verificationStatus: 'verified' | 'rejected',
    verificationNotes?: string
  ) =>
    request<{ success: boolean; company: CompanySummary }>(
      `/api/companies/${encodeURIComponent(companyId)}/verify`,
      {
        method: 'PATCH',
        body: JSON.stringify({ verificationStatus, verificationNotes }),
      }
    ),
  listAuditLogs: (params?: {
    action?: string;
    targetId?: string;
    actorRole?: string;
    limit?: number;
  }) => {
    const qs = new URLSearchParams();
    if (params?.action) qs.set('action', params.action);
    if (params?.targetId) qs.set('targetId', params.targetId);
    if (params?.actorRole) qs.set('actorRole', params.actorRole);
    if (params?.limit) qs.set('limit', String(params.limit));
    const q = qs.toString();
    return request<{ success: boolean; count: number; logs: AuditLogItem[] }>(
      `/api/audit${q ? `?${q}` : ''}`
    );
  },
  checkAuditIntegrity: () =>
    request<{ success: boolean; statusText: string; integrity: IntegrityCheckResult }>('/api/audit/verify'),
  getDecisionsLog: () =>
    request<{ success: boolean; count: number; decisions: AuditLogItem[] }>('/api/admin/decisions-log'),
  triggerExpireOffers: () =>
    request<{ success: boolean; expiredCount: number }>('/api/admin/expire-offers', {
      method: 'POST',
    }),

  // Fraud Reporting & Investigation
  createFraudReport: (formData: FormData) =>
    request<{ success: boolean; report: FraudReportItem }>('/api/fraud-reports', {
      method: 'POST',
      body: formData,
    }),
  listFraudReports: (status?: string) =>
    request<{ success: boolean; count: number; reports: FraudReportItem[] }>(
      `/api/fraud-reports${status ? `?status=${encodeURIComponent(status)}` : ''}`
    ),
  downloadFraudEvidence: (reportId: string, fileIndex: number, filename: string) =>
    downloadBlob(
      `/api/fraud-reports/${encodeURIComponent(reportId)}/evidence/${fileIndex}`,
      filename
    ),
  provideFraudEvidence: (reportId: string, formData: FormData) =>
    request<{ success: boolean; report: FraudReportItem }>(
      `/api/fraud-reports/${encodeURIComponent(reportId)}/provide-evidence`,
      {
        method: 'POST',
        body: formData,
      }
    ),
  resolveFraudReport: (
    reportId: string,
    body: {
      status: string;
      resolutionNotes?: string;
      internalNote?: string;
      requestedInfoMessage?: string;
    }
  ) =>
    request<{ success: boolean; report: FraudReportItem }>(
      `/api/fraud-reports/${encodeURIComponent(reportId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(body),
      }
    ),

  // Blacklist & Appeals
  getBlacklistRegistry: () =>
    request<{ success: boolean; count: number; registry: BlacklistRegistryItem[] }>('/api/blacklist/registry'),
  listBlacklistEntries: () =>
    request<{ success: boolean; count: number; entries: BlacklistEntryItem[] }>('/api/blacklist'),
  createBlacklistEntry: (body: {
    targetType: 'user' | 'company';
    userId?: string;
    companyId?: string;
    fraudReportId: string;
    reason: string;
    evidence?: string;
    evidenceLinks?: string[];
    durationType: 'temporary' | 'permanent';
    durationDays?: number;
  }) =>
    request<{ success: boolean; entry: BlacklistEntryItem }>('/api/blacklist', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  liftBlacklistEntry: (id: string, liftReason?: string) =>
    request<{ success: boolean; entry: BlacklistEntryItem }>(
      `/api/blacklist/${encodeURIComponent(id)}/lift`,
      {
        method: 'PATCH',
        body: JSON.stringify({ liftReason }),
      }
    ),
  submitAppealWithFiles: (formData: FormData) =>
    request<{ success: boolean; appeal: AppealItem }>('/api/appeals', {
      method: 'POST',
      body: formData,
      skipAuthRedirect: true,
    }),
  listAppeals: () => request<{ success: boolean; count: number; appeals: AppealItem[] }>('/api/appeals'),
  downloadAppealEvidence: (appealId: string, fileIndex: number, filename: string) =>
    downloadBlob(
      `/api/appeals/${encodeURIComponent(appealId)}/evidence/${fileIndex}`,
      filename
    ),
  reviewAppeal: (id: string, decision: 'approved' | 'rejected', reviewNotes?: string) =>
    request<{ success: boolean; appeal: AppealItem }>(`/api/appeals/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ decision, reviewNotes }),
    }),

  // ATS Resume Vault & HR Search
  uploadCandidateResume: (formData: FormData) =>
    request<{ success: boolean; message: string; resume: ResumeRecord }>('/api/resume/upload', {
      method: 'POST',
      body: formData,
    }),
  getMyResume: () =>
    request<{ success: boolean; resume: ResumeRecord | null }>('/api/resume/my'),
  updateResumeConsent: (isSharedWithHr: boolean) =>
    request<{ success: boolean; message: string; isSharedWithHr: boolean }>('/api/resume/consent', {
      method: 'PATCH',
      body: JSON.stringify({ isSharedWithHr }),
    }),
  listHrReadyResumes: (params?: { skill?: string; minScore?: number; page?: number; limit?: number }) => {
    const sp = new URLSearchParams();
    if (params?.skill) sp.set('skill', params.skill);
    if (params?.minScore) sp.set('minScore', String(params.minScore));
    if (params?.page) sp.set('page', String(params.page));
    if (params?.limit) sp.set('limit', String(params.limit));
    const query = sp.toString();
    return request<{ success: boolean; total: number; page: number; totalPages: number; resumes: HrReadyResumeItem[] }>(
      `/api/resume/hr/list${query ? `?${query}` : ''}`
    );
  },
  downloadCandidateResume: (id: string, filename: string) =>
    downloadBlob(`/api/resume/hr/download/${encodeURIComponent(id)}`, filename),
};
