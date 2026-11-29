import mongoose, { Document, Schema } from 'mongoose';

export type ConsentScope =
  | 'basic_verification'
  | 'compensation_details'
  | 'document_download'
  | 'full_profile';

export interface IConsentGrant extends Document {
  offerId: mongoose.Types.ObjectId;
  candidateId: mongoose.Types.ObjectId;
  grantedToUserId: mongoose.Types.ObjectId;
  grantedToCompanyId?: mongoose.Types.ObjectId;
  scope: ConsentScope[];
  status: 'active' | 'revoked' | 'expired';
  purpose?: string;
  expiresAt?: Date;
  revokedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const ConsentGrantSchema = new Schema<IConsentGrant>(
  {
    offerId: { type: Schema.Types.ObjectId, ref: 'Offer', required: true, index: true },
    candidateId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    grantedToUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    grantedToCompanyId: { type: Schema.Types.ObjectId, ref: 'Company', index: true },
    scope: [
      {
        type: String,
        enum: ['basic_verification', 'compensation_details', 'document_download', 'full_profile'],
      },
    ],
    status: {
      type: String,
      enum: ['active', 'revoked', 'expired'],
      default: 'active',
      index: true,
    },
    purpose: { type: String, trim: true },
    expiresAt: { type: Date },
    revokedAt: { type: Date },
  },
  { timestamps: true }
);

ConsentGrantSchema.index({ grantedToUserId: 1, status: 1, expiresAt: 1 });
ConsentGrantSchema.index({ candidateId: 1, createdAt: -1 });

export const ConsentGrant = mongoose.model<IConsentGrant>('ConsentGrant', ConsentGrantSchema);
