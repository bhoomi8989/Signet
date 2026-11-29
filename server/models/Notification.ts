import mongoose, { Document, Schema } from 'mongoose';

export type NotificationType =
  | 'OFFER_ISSUED'
  | 'OFFER_VERIFIED'
  | 'OFFER_REJECTED'
  | 'OFFER_EXPIRED'
  | 'CONSENT_REQUESTED'
  | 'CONSENT_GRANTED'
  | 'CONSENT_REVOKED'
  | 'HR_APPROVED'
  | 'FRAUD_ALERT'
  | 'BLACKLIST_UPDATE'
  | 'APPEAL_UPDATE';

export interface INotification extends Document {
  userId: mongoose.Types.ObjectId;
  type: NotificationType;
  title: string;
  message: string;
  relatedOfferId?: mongoose.Types.ObjectId;
  relatedEntityId?: mongoose.Types.ObjectId;
  isRead: boolean;
  readAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const NotificationSchema = new Schema<INotification>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    type: {
      type: String,
      enum: [
        'OFFER_ISSUED',
        'OFFER_VERIFIED',
        'OFFER_REJECTED',
        'OFFER_EXPIRED',
        'CONSENT_REQUESTED',
        'CONSENT_GRANTED',
        'CONSENT_REVOKED',
        'HR_APPROVED',
        'FRAUD_ALERT',
        'BLACKLIST_UPDATE',
        'APPEAL_UPDATE',
      ],
      required: true,
    },
    title: { type: String, required: true, trim: true },
    message: { type: String, required: true, trim: true },
    relatedOfferId: { type: Schema.Types.ObjectId, ref: 'Offer' },
    relatedEntityId: { type: Schema.Types.ObjectId },
    isRead: { type: Boolean, default: false, index: true },
    readAt: { type: Date },
  },
  { timestamps: true }
);

NotificationSchema.index({ userId: 1, isRead: 1, createdAt: -1 });

export const Notification = mongoose.model<INotification>('Notification', NotificationSchema);
