import mongoose, { Document, Schema } from 'mongoose';

export type OfferStatus = 'Verified' | 'Pending Verification' | 'Rejected' | 'Expired';
export type CandidateOfferStatus = 'Offered' | 'Accepted' | 'Declined' | 'Withdrawn' | 'Joined';
export type OfferConsentMode = 'all_verified_hr' | 'specific_company' | 'private';
export type OfferSource = 'hr_issued' | 'candidate_uploaded';

export interface IOfferStatusHistoryItem {
  status: CandidateOfferStatus;
  changedBy?: mongoose.Types.ObjectId;
  changedByRole: string;
  note?: string;
  timestamp: Date;
}

export interface IOfferConsentSettings {
  mode: OfferConsentMode;
  allowedCompanyIds: mongoose.Types.ObjectId[];
  visibility: {
    existence: boolean;
    company: boolean;
    role: boolean;
    ctcBreakdown: boolean;
    documentDownload: boolean;
  };
  updatedAt?: Date;
}

export interface IFraudReason {
  code: string;
  label: string;
  weight: number;
  severity: 'low' | 'medium' | 'high' | 'critical';
  detail: string;
}

export interface IDuplicateFlag {
  type: 'same_file_hash' | 'same_candidate_company_role' | 'fuzzy_company_ctc_date' | 'reused_offer_id';
  matchedOfferId: string;
  matchedObjectId: mongoose.Types.ObjectId;
  similarityScore: number;
  details: string;
}

export interface IOffer extends Document {
  offerId: string;
  candidateId?: mongoose.Types.ObjectId;
  candidateEmail: string;
  candidateName: string;
  companyId?: mongoose.Types.ObjectId;
  companyName: string;
  issuedBy?: mongoose.Types.ObjectId;
  uploadedBy: mongoose.Types.ObjectId;
  source: OfferSource;
  role: string;
  department?: string;
  location?: string;
  employmentType: 'Full-Time' | 'Internship' | 'PPO' | 'Contract';
  ctc: number;
  fixedPay: number;
  variablePay: number;
  joiningBonus: number;
  currency: string;
  joiningDate: Date;
  validUntil: Date;
  status: OfferStatus;
  candidateStatus: CandidateOfferStatus;
  statusHistory: IOfferStatusHistoryItem[];
  consentSettings: IOfferConsentSettings;
  senderEmail?: string;
  document?: {
    originalName: string;
    mimeType: string;
    size: number;
    encryptedPath: string;
    iv: string;
    authTag: string;
    sha256Hash: string;
    metadata?: Record<string, unknown>;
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
    engine: 'pdf-parse' | 'tesseract' | 'none';
  };
  authenticityChecks: {
    hashMatch: boolean;
    ocrConsistency: boolean;
    metadataCheck: boolean;
    companyRecordMatch: boolean;
    notes: string[];
  };
  duplicateFlags: IDuplicateFlag[];
  fraudRiskScore: number;
  fraudReasons: IFraudReason[];
  aiAnalysis?: {
    provider: 'gemini' | 'anthropic' | 'rule-based';
    summary: string;
    aiRiskAdjustment?: number;
    flaggedIndicators: string[];
  };
  digitalSignature?: {
    signature: string;
    keyId: string;
    algorithm: string;
    payloadHash: string;
    signedAt: Date;
  };
  ledgerBlockIndex?: number;
  ledgerBlockHash?: string;
  verifiedBy?: mongoose.Types.ObjectId;
  verifiedAt?: Date;
  rejectionReason?: string;
  expiredAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const OfferSchema = new Schema<IOffer>(
  {
    offerId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    candidateId: { type: Schema.Types.ObjectId, ref: 'User', index: true },
    candidateEmail: { type: String, required: true, lowercase: true, trim: true, index: true },
    candidateName: { type: String, required: true, trim: true },
    companyId: { type: Schema.Types.ObjectId, ref: 'Company', index: true },
    companyName: { type: String, required: true, trim: true, index: true },
    issuedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    uploadedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    source: {
      type: String,
      enum: ['hr_issued', 'candidate_uploaded'],
      required: true,
    },
    role: { type: String, required: true, trim: true, index: true },
    department: { type: String, trim: true },
    location: { type: String, trim: true },
    employmentType: {
      type: String,
      enum: ['Full-Time', 'Internship', 'PPO', 'Contract'],
      default: 'Full-Time',
    },
    ctc: { type: Number, required: true, min: 0 },
    fixedPay: { type: Number, required: true, min: 0 },
    variablePay: { type: Number, default: 0, min: 0 },
    joiningBonus: { type: Number, default: 0, min: 0 },
    currency: { type: String, default: 'INR', uppercase: true, trim: true },
    joiningDate: { type: Date, required: true },
    validUntil: { type: Date, required: true, index: true },
    status: {
      type: String,
      enum: ['Verified', 'Pending Verification', 'Rejected', 'Expired'],
      default: 'Pending Verification',
      index: true,
    },
    candidateStatus: {
      type: String,
      enum: ['Offered', 'Accepted', 'Declined', 'Withdrawn', 'Joined'],
      default: 'Offered',
      index: true,
    },
    statusHistory: [
      {
        status: {
          type: String,
          enum: ['Offered', 'Accepted', 'Declined', 'Withdrawn', 'Joined'],
          required: true,
        },
        changedBy: { type: Schema.Types.ObjectId, ref: 'User' },
        changedByRole: { type: String, required: true },
        note: { type: String, trim: true },
        timestamp: { type: Date, default: Date.now },
      },
    ],
    consentSettings: {
      mode: {
        type: String,
        enum: ['all_verified_hr', 'specific_company', 'private'],
        default: 'private',
      },
      allowedCompanyIds: [{ type: Schema.Types.ObjectId, ref: 'Company' }],
      visibility: {
        existence: { type: Boolean, default: true },
        company: { type: Boolean, default: true },
        role: { type: Boolean, default: true },
        ctcBreakdown: { type: Boolean, default: false },
        documentDownload: { type: Boolean, default: false },
      },
      updatedAt: { type: Date },
    },
    senderEmail: { type: String, lowercase: true, trim: true },
    document: {
      originalName: { type: String },
      mimeType: { type: String },
      size: { type: Number },
      encryptedPath: { type: String },
      iv: { type: String },
      authTag: { type: String },
      sha256Hash: { type: String },
      metadata: { type: Schema.Types.Mixed },
    },
    ocrExtracted: {
      rawText: { type: String },
      company: { type: String },
      role: { type: String },
      ctc: { type: Number },
      fixedPay: { type: Number },
      variablePay: { type: Number },
      joiningDate: { type: String },
      offerIdFound: { type: String },
      confidence: { type: Number },
      engine: { type: String, enum: ['pdf-parse', 'tesseract', 'none'] },
    },
    authenticityChecks: {
      hashMatch: { type: Boolean, default: true },
      ocrConsistency: { type: Boolean, default: true },
      metadataCheck: { type: Boolean, default: true },
      companyRecordMatch: { type: Boolean, default: false },
      notes: [{ type: String }],
    },
    duplicateFlags: [
      {
        type: {
          type: String,
          enum: [
            'same_file_hash',
            'same_candidate_company_role',
            'fuzzy_company_ctc_date',
            'reused_offer_id',
          ],
        },
        matchedOfferId: { type: String },
        matchedObjectId: { type: Schema.Types.ObjectId, ref: 'Offer' },
        similarityScore: { type: Number },
        details: { type: String },
      },
    ],
    fraudRiskScore: { type: Number, default: 0, min: 0, max: 100 },
    fraudReasons: [
      {
        code: { type: String },
        label: { type: String },
        weight: { type: Number },
        severity: { type: String, enum: ['low', 'medium', 'high', 'critical'] },
        detail: { type: String },
      },
    ],
    aiAnalysis: {
      provider: { type: String, enum: ['gemini', 'anthropic', 'rule-based'] },
      summary: { type: String },
      aiRiskAdjustment: { type: Number },
      flaggedIndicators: [{ type: String }],
    },
    digitalSignature: {
      signature: { type: String },
      keyId: { type: String },
      algorithm: { type: String },
      payloadHash: { type: String },
      signedAt: { type: Date },
    },
    ledgerBlockIndex: { type: Number },
    ledgerBlockHash: { type: String },
    verifiedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    verifiedAt: { type: Date },
    rejectionReason: { type: String },
    expiredAt: { type: Date },
  },
  { timestamps: true }
);

OfferSchema.index({ candidateId: 1, createdAt: -1 });
OfferSchema.index({ candidateEmail: 1, createdAt: -1 });
OfferSchema.index({ companyId: 1, status: 1, createdAt: -1 });
OfferSchema.index({ companyName: 1, status: 1 });
OfferSchema.index({ source: 1, status: 1, createdAt: -1 });
OfferSchema.index({ status: 1, createdAt: -1 });
OfferSchema.index({ 'document.sha256Hash': 1 });

export const Offer = mongoose.model<IOffer>('Offer', OfferSchema);
