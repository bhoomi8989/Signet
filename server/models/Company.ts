import mongoose, { Document, Schema } from 'mongoose';

export type CompanyVerificationStatus = 'pending' | 'verified' | 'rejected';

export interface ICompany extends Document {
  name: string;
  slug: string;
  domain: string;
  officialEmailDomains: string[];
  industry?: string;
  website?: string;
  registrationNumber?: string;
  gstNumber?: string;
  cinNumber?: string;
  domainVerified: boolean;
  verificationNotes?: string;
  headquarters?: string;
  isVerified: boolean;
  verificationStatus: CompanyVerificationStatus;
  verifiedBy?: mongoose.Types.ObjectId;
  verifiedAt?: Date;
  isBlacklisted: boolean;
  blacklistReason?: string;
  blacklistEntryId?: mongoose.Types.ObjectId;
  createdBy?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const CompanySchema = new Schema<ICompany>(
  {
    name: { type: String, required: true, trim: true, maxlength: 160, index: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    domain: { type: String, required: true, lowercase: true, trim: true, index: true },
    officialEmailDomains: [{ type: String, lowercase: true, trim: true }],
    industry: { type: String, trim: true },
    website: { type: String, trim: true },
    registrationNumber: { type: String, trim: true },
    gstNumber: { type: String, trim: true, uppercase: true },
    cinNumber: { type: String, trim: true, uppercase: true },
    domainVerified: { type: Boolean, default: false },
    verificationNotes: { type: String, trim: true },
    headquarters: { type: String, trim: true },
    isVerified: { type: Boolean, default: false, index: true },
    verificationStatus: {
      type: String,
      enum: ['pending', 'verified', 'rejected'],
      default: 'pending',
    },
    verifiedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    verifiedAt: { type: Date },
    isBlacklisted: { type: Boolean, default: false, index: true },
    blacklistReason: { type: String },
    blacklistEntryId: { type: Schema.Types.ObjectId, ref: 'BlacklistEntry' },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

CompanySchema.index({ verificationStatus: 1, name: 1 });

export const Company = mongoose.model<ICompany>('Company', CompanySchema);
