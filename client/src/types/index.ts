export type UserRole = 'candidate' | 'hr' | 'company_admin' | 'platform_admin';
export type HRVerificationStatus = 'none' | 'pending' | 'approved' | 'rejected';
export type OfferStatus = 'Verified' | 'Pending Verification' | 'Rejected' | 'Expired';
export type CandidateOfferStatus = 'Offered' | 'Accepted' | 'Declined' | 'Withdrawn' | 'Joined';
export type OfferConsentMode = 'all_verified_hr' | 'specific_company' | 'private';

export interface CompanySummary {
  _id: string;
  name: string;
  domain: string;
  officialEmailDomains?: string[];
  isVerified: boolean;
  verificationStatus: 'pending' | 'verified' | 'rejected';
  isBlacklisted?: boolean;
  industry?: string;
  website?: string;
  registrationNumber?: string;
  gstNumber?: string;
  cinNumber?: string;
  domainVerified?: boolean;
  verificationNotes?: string;
  headquarters?: string;
}

export interface VerificationQueueOffer extends OfferRecord {
  companyMatchScore: number;
}

export interface CandidateOtherOfferResult {
  offerId: string;
  hasConsent: boolean;
  sameCompany: boolean;
  status?: OfferStatus;
  candidateStatus?: CandidateOfferStatus;
  companyName?: string;
  role?: string;
  ctc?: number | null;
  fixedPay?: number | null;
  variablePay?: number | null;
  compensationRedacted?: boolean;
  canRequestConsent?: boolean;
  message?: string;
}

export interface BulkCsvRow {
  candidateName: string;
  candidateEmail: string;
  role: string;
  department?: string;
  location?: string;
  employmentType: 'Full-Time' | 'Internship' | 'PPO' | 'Contract';
  ctc: number;
  fixedPay: number;
  variablePay: number;
  joiningBonus: number;
  currency: string;
  joiningDate: string;
  validUntil: string;
}

export interface BulkPreviewResult {
  totalRows: number;
  validCount: number;
  errorCount: number;
  validRows: BulkCsvRow[];
  errors: Array<{ rowNumber: number; errors: string[] }>;
}

export interface HRMemberItem {
  _id: string;
  name: string;
  email: string;
  role: UserRole;
  hrVerificationStatus: HRVerificationStatus;
  designation?: string;
  department?: string;
  companyId?: CompanySummary | string;
  createdAt: string;
}

export interface LedgerBlockItem {
  index: number;
  timestamp: string;
  offerId: string;
  companyName: string;
  role: string;
  status: string;
  documentHash: string;
  keyId: string;
  prevHash: string;
  hash: string;
  digitalSignature?: string;
}

export interface UserProfile {
  id: string;
  _id?: string;
  name: string;
  email: string;
  role: UserRole;
  companyId?: string | CompanySummary;
  hrVerificationStatus: HRVerificationStatus;
  isBlacklisted?: boolean;
  studentId?: string;
  university?: string;
  college?: string;
  branch?: string;
  department?: string;
  graduationYear?: number;
  skills?: string[];
  phone?: string;
  designation?: string;
  resume?: {
    originalName: string;
    mimeType: string;
    size: number;
    uploadedAt: string;
  };
  createdAt?: string;
}

export interface FraudReason {
  code: string;
  label: string;
  weight: number;
  severity: 'low' | 'medium' | 'high' | 'critical';
  detail: string;
}

export interface DuplicateFlag {
  type: 'same_file_hash' | 'same_candidate_company_role' | 'fuzzy_company_ctc_date' | 'reused_offer_id';
  matchedOfferId: string;
  matchedObjectId: string;
  similarityScore: number;
  details: string;
}

export interface OfferStatusHistoryItem {
  status: CandidateOfferStatus;
  changedByRole: string;
  note?: string;
  timestamp: string;
}

export interface OfferConsentSettings {
  mode: OfferConsentMode;
  allowedCompanyIds: string[];
  visibility: {
    existence: boolean;
    company: boolean;
    role: boolean;
    ctcBreakdown: boolean;
    documentDownload: boolean;
  };
  updatedAt?: string;
}

export interface OfferRecord {
  _id: string;
  offerId: string;
  candidateId?: string;
  candidateEmail: string;
  candidateName: string;
  companyId?: string;
  companyName: string;
  source: 'hr_issued' | 'candidate_uploaded';
  role: string;
  department?: string;
  location?: string;
  employmentType: 'Full-Time' | 'Internship' | 'PPO' | 'Contract';
  ctc: number | null;
  fixedPay: number | null;
  variablePay: number | null;
  joiningBonus: number | null;
  currency: string;
  joiningDate: string;
  validUntil: string;
  status: OfferStatus;
  candidateStatus: CandidateOfferStatus;
  statusHistory: OfferStatusHistoryItem[];
  consentSettings: OfferConsentSettings;
  senderEmail?: string;
  document?: {
    originalName: string;
    mimeType: string;
    size: number;
    sha256Hash: string;
  };
  ocrExtracted?: {
    rawText: string;
    company?: string;
    role?: string;
    ctc?: number;
    fixedPay?: number;
    variablePay?: number;
    joiningDate?: string;
    offerIdFound?: string;
    confidence: number;
    engine: string;
  };
  authenticityChecks?: {
    hashMatch: boolean;
    ocrConsistency: boolean;
    metadataCheck: boolean;
    companyRecordMatch: boolean;
    notes: string[];
  };
  duplicateFlags: DuplicateFlag[];
  fraudRiskScore: number;
  fraudReasons: FraudReason[];
  aiAnalysis?: {
    provider: string;
    summary: string;
    flaggedIndicators: string[];
  };
  digitalSignature?: {
    signature: string;
    keyId: string;
    algorithm: string;
    payloadHash: string;
    signedAt: string;
  };
  ledgerBlockIndex?: number;
  ledgerBlockHash?: string;
  rejectionReason?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ConsentGrantItem {
  _id: string;
  offerId: {
    _id: string;
    offerId: string;
    companyName: string;
    role: string;
    status: OfferStatus;
  };
  grantedToUserId: {
    _id: string;
    name: string;
    email: string;
    role: string;
  };
  grantedToCompanyId?: {
    _id: string;
    name: string;
    domain: string;
  };
  scope: string[];
  status: 'active' | 'revoked' | 'expired';
  purpose?: string;
  expiresAt?: string;
  createdAt: string;
}

export interface ConsentRequestItem {
  _id: string;
  offerId: {
    _id: string;
    offerId: string;
    companyName: string;
    role: string;
    status: OfferStatus;
  };
  requesterId: {
    _id: string;
    name: string;
    email: string;
    role: string;
  };
  requesterCompanyId?: {
    _id: string;
    name: string;
    domain: string;
  };
  requestedScope: string[];
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: string;
}

export interface NotificationItem {
  _id: string;
  type: string;
  title: string;
  message: string;
  relatedOfferId?: string;
  relatedEntityId?: string;
  isRead: boolean;
  createdAt: string;
}

export interface PublicVerificationResult {
  valid: boolean;
  offerId: string;
  company: string;
  role: string;
  issueDate: string;
  validUntil: string;
  status: OfferStatus;
  signatureValid: boolean;
  ledgerAnchored: boolean;
  ledgerBlockIndex: number | null;
  ledgerBlockHash: string | null;
}

export interface ComparedOfferItem {
  offerId: string;
  companyName: string;
  role: string;
  location: string;
  ctc: number;
  fixedPay: number;
  variablePay: number;
  joiningBonus: number;
  currency: string;
  estimatedAnnualInHand: number;
  estimatedMonthlyInHand: number;
  valueScore: number;
  joiningDate: string;
}

export interface AnalyticsOverview {
  totalOffers: number;
  verifiedCount: number;
  acceptanceRate: number;
  verifiedByCompany: Array<{ companyName: string; count: number; avgCtc: number }>;
  verifiedByRole: Array<{ role: string; count: number; avgCtc: number }>;
  ctcDistribution: Array<{ label: string; count: number }>;
  fixedVsVariableSplit: {
    totalFixed: number;
    totalVariable: number;
    fixedPercent: number;
    variablePercent: number;
  };
  offersByStatus: Array<{ status: string; count: number }>;
  monthlyTrend: Array<{ month: string; total: number; verified: number }>;
}

export interface MarketBenchmarkItem {
  role: string;
  sampleSize: number;
  minCtc: number;
  medianCtc: number;
  maxCtc: number;
  avgFixedRatioPercent: number;
}

export interface SuppressedBenchmarkItem {
  role: string;
  sampleSize: number;
  message: string;
}

export interface AdminSummary {
  totalOffers: number;
  verifiedOffers: number;
  verifiedRate: number;
  fraudReportsCount: number;
  blacklistedCount: number;
  pendingReviews: number;
  acceptanceRate: number;
  topRecruiters: Array<{ companyName: string; verifiedCount: number; avgCtc: number }>;
}

export type FraudReportStatus =
  | 'Submitted'
  | 'Under Review'
  | 'Evidence Requested'
  | 'Verified Fraud'
  | 'Dismissed';

export type FraudCategory =
  | 'forged_document'
  | 'inflated_ctc'
  | 'fake_company'
  | 'duplicate_offer'
  | 'impersonation'
  | 'other';

export interface EvidenceFileMeta {
  originalName: string;
  mimeType: string;
  size: number;
  sha256Hash: string;
  uploadedAt: string;
}

export interface FraudReportItem {
  _id: string;
  offerId?: {
    _id: string;
    offerId: string;
    companyName: string;
    role: string;
    status: OfferStatus;
    fraudRiskScore?: number;
    candidateId?: string;
    candidateName?: string;
    candidateEmail?: string;
    issuedBy?: string;
    uploadedBy?: string;
  };
  reportedBy?: {
    _id: string;
    name: string;
    email: string;
    role: UserRole;
  };
  reporterRole: string;
  targetType: 'offer' | 'hr' | 'company' | 'candidate';
  targetUserId?: {
    _id: string;
    name: string;
    email: string;
    role: UserRole;
  };
  targetCompanyId?: {
    _id: string;
    name: string;
    domain: string;
  };
  category: FraudCategory;
  reason: string;
  evidence?: string;
  evidenceFiles: EvidenceFileMeta[];
  status: FraudReportStatus;
  requestedInfoMessage?: string;
  internalNotes: Array<{
    note: string;
    addedByEmail: string;
    createdAt: string;
  }>;
  resolutionNotes?: string;
  resolvedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface BlacklistEntryItem {
  _id: string;
  targetType: 'user' | 'company';
  userId?: {
    _id: string;
    name: string;
    email: string;
    role: UserRole;
  };
  companyId?: {
    _id: string;
    name: string;
    domain: string;
  };
  targetEmail?: string;
  targetName: string;
  fraudReportId?: {
    _id: string;
    category: FraudCategory;
    status: FraudReportStatus;
  } | string;
  reasonCategory: string;
  reason: string;
  evidence?: string;
  evidenceLinks: string[];
  durationType: 'temporary' | 'permanent';
  expiresAt?: string;
  decidedAt: string;
  status: 'active' | 'lifted';
  liftReason?: string;
  liftedAt?: string;
  createdAt: string;
}

export interface BlacklistRegistryItem {
  entityName: string;
  targetType: 'user' | 'company';
  reasonCategory: string;
  date: string;
  durationType: 'temporary' | 'permanent';
  status: 'active' | 'lifted';
}

export interface AppealItem {
  _id: string;
  blacklistEntryId: BlacklistEntryItem;
  appellantEmail: string;
  reason: string;
  supportingDetails?: string;
  evidenceFiles: EvidenceFileMeta[];
  status: 'pending' | 'approved' | 'rejected';
  reviewNotes?: string;
  reviewedAt?: string;
  createdAt: string;
}

export interface AuditLogItem {
  _id: string;
  sequence: number;
  action: string;
  actorRole: string;
  actorEmail: string;
  targetType: string;
  targetId: string;
  details?: string;
  previousValue?: Record<string, unknown> | null;
  newValue?: Record<string, unknown> | null;
  prevHash: string;
  hash: string;
  createdAt: string;
}

export interface ResumeCheckItem {
  label: string;
  passed: boolean;
  message: string;
}

export interface ResumeRecord {
  _id: string;
  originalName: string;
  atsScore: number;
  status: 'ATS Ready' | 'Needs Improvement';
  checks: ResumeCheckItem[];
  tips: string[];
  isSharedWithHr: boolean;
  updatedAt: string;
  fileSize?: number;
}

export interface HrReadyResumeItem {
  _id: string;
  candidate: {
    _id: string;
    name: string;
    email: string;
    college: string;
    branch: string;
    skills: string[];
    phone: string;
  };
  originalName: string;
  atsScore: number;
  status: 'ATS Ready' | 'Needs Improvement';
  updatedAt: string;
}

export interface OcrPrefillData {
  companyName?: string;
  company?: string;
  role?: string;
  ctc?: number | null;
  fixedPay?: number | null;
  variablePay?: number | null;
  joiningDate?: string;
  offerIdFound?: string;
  rawText?: string;
  rawTextSnippet?: string;
  sha256Hash?: string;
  confidence?: number;
  engine?: string;
}

export interface IntegrityCheckResult {
  valid: boolean;
  totalBlocks?: number;
  totalEntries?: number;
  totalLogs?: number;
  brokenAtIndex?: number | null;
  brokenAtSequence?: number | null;
  latestHash?: string | null;
  reason?: string;
}

export interface DecisionLogItem {
  id: string;
  type: 'BLACKLIST' | 'APPEAL' | 'FRAUD_REPORT' | string;
  entityName: string;
  entityType: string;
  decision: string;
  reason: string;
  evidence?: string;
  evidenceLinks?: string[];
  decidedBy?: string;
  decidedAt: string;
}
