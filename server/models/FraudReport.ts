import mongoose, { Document, Schema } from 'mongoose';
import { UserRole } from './User.ts';

export type FraudReportStatus =
  | 'Submitted'
  | 'Under Review'
  | 'Evidence Requested'
  | 'Verified Fraud'
  | 'Dismissed';

export interface IEvidenceFile {
  originalName: string;
  mimeType: string;
  size: number;
  encryptedPath: string;
  iv: string;
  authTag: string;
  sha256Hash: string;
  uploadedAt: Date;
}

export interface IInternalAdminNote {
  note: string;
  addedBy: mongoose.Types.ObjectId;
  addedByEmail?: string;
  createdAt: Date;
}

export interface IFraudReport extends Document {
  offerId?: mongoose.Types.ObjectId;
  reportedBy: mongoose.Types.ObjectId;
  reporterRole: UserRole;
  targetType: 'offer' | 'hr' | 'company' | 'candidate';
  targetUserId?: mongoose.Types.ObjectId;
  targetCompanyId?: mongoose.Types.ObjectId;
  category:
    | 'forged_document'
    | 'inflated_ctc'
    | 'fake_company'
    | 'duplicate_offer'
    | 'impersonation'
    | 'other';
  reason: string;
  evidence?: string;
  evidenceFiles: IEvidenceFile[];
  status: FraudReportStatus;
  requestedInfoMessage?: string;
  internalNotes: IInternalAdminNote[];
  resolutionNotes?: string;
  resolvedBy?: mongoose.Types.ObjectId;
  resolvedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const EvidenceFileSchema = new Schema<IEvidenceFile>(
  {
    originalName: { type: String, required: true },
    mimeType: { type: String, required: true },
    size: { type: Number, required: true },
    encryptedPath: { type: String, required: true },
    iv: { type: String, required: true },
    authTag: { type: String, required: true },
    sha256Hash: { type: String, required: true },
    uploadedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const FraudReportSchema = new Schema<IFraudReport>(
  {
    offerId: { type: Schema.Types.ObjectId, ref: 'Offer', index: true },
    reportedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    reporterRole: {
      type: String,
      enum: ['candidate', 'hr', 'company_admin', 'platform_admin'],
      required: true,
    },
    targetType: {
      type: String,
      enum: ['offer', 'hr', 'company', 'candidate'],
      default: 'offer',
    },
    targetUserId: { type: Schema.Types.ObjectId, ref: 'User', index: true },
    targetCompanyId: { type: Schema.Types.ObjectId, ref: 'Company', index: true },
    category: {
      type: String,
      enum: [
        'forged_document',
        'inflated_ctc',
        'fake_company',
        'duplicate_offer',
        'impersonation',
        'other',
      ],
      default: 'other',
    },
    reason: { type: String, required: true, trim: true, maxlength: 1500 },
    evidence: { type: String, trim: true, maxlength: 3000 },
    evidenceFiles: [EvidenceFileSchema],
    status: {
      type: String,
      enum: [
        'Submitted',
        'Under Review',
        'Evidence Requested',
        'Verified Fraud',
        'Dismissed',
      ],
      default: 'Submitted',
      index: true,
    },
    requestedInfoMessage: { type: String, trim: true, maxlength: 1000 },
    internalNotes: [
      {
        note: { type: String, required: true, trim: true },
        addedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
        addedByEmail: { type: String },
        createdAt: { type: Date, default: Date.now },
      },
    ],
    resolutionNotes: { type: String, trim: true },
    resolvedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    resolvedAt: { type: Date },
  },
  { timestamps: true }
);

FraudReportSchema.index({ reportedBy: 1, createdAt: -1 });
FraudReportSchema.index({ status: 1, createdAt: -1 });

export const FraudReport = mongoose.model<IFraudReport>('FraudReport', FraudReportSchema);
