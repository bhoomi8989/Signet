import mongoose, { Document, Schema } from 'mongoose';
import { ConsentScope } from './ConsentGrant.ts';

export interface IConsentRequest extends Document {
  offerId: mongoose.Types.ObjectId;
  candidateId: mongoose.Types.ObjectId;
  requesterId: mongoose.Types.ObjectId;
  requesterCompanyId?: mongoose.Types.ObjectId;
  requestedScope: ConsentScope[];
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
  respondedAt?: Date;
  grantId?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const ConsentRequestSchema = new Schema<IConsentRequest>(
  {
    offerId: { type: Schema.Types.ObjectId, ref: 'Offer', required: true, index: true },
    candidateId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    requesterId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    requesterCompanyId: { type: Schema.Types.ObjectId, ref: 'Company', index: true },
    requestedScope: [
      {
        type: String,
        enum: ['basic_verification', 'compensation_details', 'document_download', 'full_profile'],
      },
    ],
    reason: { type: String, required: true, trim: true, maxlength: 500 },
    status: {
      type: String,
      enum: ['pending', 'approved', 'rejected'],
      default: 'pending',
      index: true,
    },
    respondedAt: { type: Date },
    grantId: { type: Schema.Types.ObjectId, ref: 'ConsentGrant' },
  },
  { timestamps: true }
);

ConsentRequestSchema.index({ candidateId: 1, status: 1, createdAt: -1 });
ConsentRequestSchema.index({ requesterId: 1, createdAt: -1 });

export const ConsentRequest = mongoose.model<IConsentRequest>('ConsentRequest', ConsentRequestSchema);
