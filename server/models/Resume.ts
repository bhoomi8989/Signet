import mongoose, { Document, Schema } from 'mongoose';

export interface IAtsCheck {
  label: string;
  passed: boolean;
  message: string;
}

export interface IResume extends Document {
  candidateId: mongoose.Types.ObjectId;
  originalName: string;
  encryptedPath: string;
  iv: string;
  authTag: string;
  sha256Hash: string;
  fileSize: number;
  mimeType: string;
  extractedText: string;
  atsScore: number; // 0 to 100
  status: 'ATS Ready' | 'Needs Improvement';
  checks: IAtsCheck[];
  tips: string[];
  isSharedWithHr: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const AtsCheckSchema = new Schema<IAtsCheck>(
  {
    label: { type: String, required: true },
    passed: { type: Boolean, required: true },
    message: { type: String, required: true },
  },
  { _id: false }
);

const ResumeSchema = new Schema<IResume>(
  {
    candidateId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true, index: true },
    originalName: { type: String, required: true },
    encryptedPath: { type: String, required: true },
    iv: { type: String, required: true },
    authTag: { type: String, required: true },
    sha256Hash: { type: String, required: true },
    fileSize: { type: Number, required: true },
    mimeType: { type: String, default: 'application/pdf' },
    extractedText: { type: String, default: '' },
    atsScore: { type: Number, required: true, min: 0, max: 100 },
    status: { type: String, enum: ['ATS Ready', 'Needs Improvement'], required: true },
    checks: [AtsCheckSchema],
    tips: [{ type: String }],
    isSharedWithHr: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export const Resume = mongoose.models.Resume || mongoose.model<IResume>('Resume', ResumeSchema);
