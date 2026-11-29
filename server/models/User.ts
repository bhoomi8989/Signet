import mongoose, { Document, Schema } from 'mongoose';

export type UserRole = 'candidate' | 'hr' | 'company_admin' | 'platform_admin';
export type HRVerificationStatus = 'none' | 'pending' | 'approved' | 'rejected';

export interface IUser extends Document {
  name: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  companyId?: mongoose.Types.ObjectId;
  hrVerificationStatus: HRVerificationStatus;
  hrVerifiedBy?: mongoose.Types.ObjectId;
  hrVerifiedAt?: Date;
  isBlacklisted: boolean;
  blacklistReason?: string;
  blacklistEntryId?: mongoose.Types.ObjectId;
  studentId?: string;
  university?: string;
  college?: string;
  branch?: string;
  graduationYear?: number;
  department?: string;
  skills: string[];
  phone?: string;
  resume?: {
    originalName: string;
    mimeType: string;
    size: number;
    encryptedPath: string;
    iv: string;
    authTag: string;
    sha256Hash: string;
    uploadedAt: Date;
  };
  designation?: string;
  isActive: boolean;
  lastLoginAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const UserSchema = new Schema<IUser>(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    passwordHash: { type: String, required: true, select: false },
    role: {
      type: String,
      enum: ['candidate', 'hr', 'company_admin', 'platform_admin'],
      required: true,
      default: 'candidate',
      index: true,
    },
    companyId: {
      type: Schema.Types.ObjectId,
      ref: 'Company',
      index: true,
    },
    hrVerificationStatus: {
      type: String,
      enum: ['none', 'pending', 'approved', 'rejected'],
      default: 'none',
    },
    hrVerifiedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    hrVerifiedAt: { type: Date },
    isBlacklisted: { type: Boolean, default: false, index: true },
    blacklistReason: { type: String },
    blacklistEntryId: { type: Schema.Types.ObjectId, ref: 'BlacklistEntry' },
    studentId: { type: String, trim: true },
    university: { type: String, trim: true },
    college: { type: String, trim: true },
    branch: { type: String, trim: true },
    graduationYear: { type: Number },
    department: { type: String, trim: true },
    skills: [{ type: String, trim: true }],
    phone: { type: String, trim: true },
    resume: {
      originalName: { type: String },
      mimeType: { type: String },
      size: { type: Number },
      encryptedPath: { type: String },
      iv: { type: String },
      authTag: { type: String },
      sha256Hash: { type: String },
      uploadedAt: { type: Date },
    },
    designation: { type: String, trim: true },
    isActive: { type: Boolean, default: true },
    lastLoginAt: { type: Date },
  },
  { timestamps: true }
);

UserSchema.index({ companyId: 1, role: 1 });
UserSchema.index({ role: 1, hrVerificationStatus: 1, createdAt: -1 });
UserSchema.index({ studentId: 1 });

export const User = mongoose.model<IUser>('User', UserSchema);
