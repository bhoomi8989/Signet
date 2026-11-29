import mongoose, { Document, Schema } from 'mongoose';

export interface IBlacklistEntry extends Document {
  targetType: 'user' | 'company';
  userId?: mongoose.Types.ObjectId;
  companyId?: mongoose.Types.ObjectId;
  targetEmail?: string;
  targetName?: string;
  fraudReportId: mongoose.Types.ObjectId;
  reasonCategory: string;
  reason: string;
  evidence?: string;
  evidenceLinks: string[];
  blacklistedBy: mongoose.Types.ObjectId;
  durationType: 'temporary' | 'permanent';
  expiresAt?: Date;
  decidedAt: Date;
  status: 'active' | 'lifted';
  appealUrl: string;
  liftedBy?: mongoose.Types.ObjectId;
  liftedAt?: Date;
  liftReason?: string;
  createdAt: Date;
  updatedAt: Date;
}

const BlacklistEntrySchema = new Schema<IBlacklistEntry>(
  {
    targetType: {
      type: String,
      enum: ['user', 'company'],
      required: true,
      index: true,
    },
    userId: { type: Schema.Types.ObjectId, ref: 'User', index: true },
    companyId: { type: Schema.Types.ObjectId, ref: 'Company', index: true },
    targetEmail: { type: String, lowercase: true, trim: true },
    targetName: { type: String, trim: true },
    fraudReportId: {
      type: Schema.Types.ObjectId,
      ref: 'FraudReport',
      required: true,
      index: true,
    },
    reasonCategory: { type: String, required: true, trim: true, default: 'forged_document' },
    reason: { type: String, required: true, trim: true, maxlength: 1000 },
    evidence: { type: String, trim: true },
    evidenceLinks: [{ type: String, trim: true }],
    blacklistedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    durationType: {
      type: String,
      enum: ['temporary', 'permanent'],
      default: 'permanent',
    },
    expiresAt: { type: Date },
    decidedAt: { type: Date, default: Date.now },
    status: {
      type: String,
      enum: ['active', 'lifted'],
      default: 'active',
      index: true,
    },
    appealUrl: { type: String, default: '/api/appeals' },
    liftedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    liftedAt: { type: Date },
    liftReason: { type: String, trim: true },
  },
  { timestamps: true }
);

BlacklistEntrySchema.index({ status: 1, decidedAt: -1 });
BlacklistEntrySchema.index({ targetEmail: 1 });

export const BlacklistEntry = mongoose.model<IBlacklistEntry>('BlacklistEntry', BlacklistEntrySchema);
