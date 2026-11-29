import mongoose, { Document, Schema } from 'mongoose';
import { IEvidenceFile } from './FraudReport.ts';

export interface IAppeal extends Document {
  blacklistEntryId: mongoose.Types.ObjectId;
  appellantUserId?: mongoose.Types.ObjectId;
  appellantCompanyId?: mongoose.Types.ObjectId;
  appellantEmail: string;
  reason: string;
  supportingDetails?: string;
  evidenceFiles: IEvidenceFile[];
  status: 'pending' | 'approved' | 'rejected';
  reviewedBy?: mongoose.Types.ObjectId;
  reviewNotes?: string;
  reviewedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const AppealEvidenceSchema = new Schema<IEvidenceFile>(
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

const AppealSchema = new Schema<IAppeal>(
  {
    blacklistEntryId: {
      type: Schema.Types.ObjectId,
      ref: 'BlacklistEntry',
      required: true,
      index: true,
    },
    appellantUserId: { type: Schema.Types.ObjectId, ref: 'User' },
    appellantCompanyId: { type: Schema.Types.ObjectId, ref: 'Company' },
    appellantEmail: { type: String, required: true, lowercase: true, trim: true, index: true },
    reason: { type: String, required: true, trim: true, maxlength: 1500 },
    supportingDetails: { type: String, trim: true, maxlength: 3000 },
    evidenceFiles: [AppealEvidenceSchema],
    status: {
      type: String,
      enum: ['pending', 'approved', 'rejected'],
      default: 'pending',
      index: true,
    },
    reviewedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    reviewNotes: { type: String, trim: true },
    reviewedAt: { type: Date },
  },
  { timestamps: true }
);

AppealSchema.index({ status: 1, createdAt: -1 });

export const Appeal = mongoose.model<IAppeal>('Appeal', AppealSchema);
