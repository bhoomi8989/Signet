import mongoose, { Document, Schema } from 'mongoose';

export interface ILedgerBlock extends Document {
  index: number;
  timestamp: string;
  offerObjectId: mongoose.Types.ObjectId;
  offerId: string;
  documentHash: string;
  digitalSignature: string;
  keyId: string;
  issuerId?: mongoose.Types.ObjectId;
  candidateEmail: string;
  companyName: string;
  role: string;
  status: string;
  prevHash: string;
  hash: string;
}

const LedgerBlockSchema = new Schema<ILedgerBlock>(
  {
    index: { type: Number, required: true, unique: true, index: true },
    timestamp: { type: String, required: true },
    offerObjectId: { type: Schema.Types.ObjectId, ref: 'Offer', required: true, index: true },
    offerId: { type: String, required: true, index: true },
    documentHash: { type: String, required: true },
    digitalSignature: { type: String, required: true },
    keyId: { type: String, required: true },
    issuerId: { type: Schema.Types.ObjectId, ref: 'User' },
    candidateEmail: { type: String, required: true, index: true },
    companyName: { type: String, required: true },
    role: { type: String, required: true },
    status: { type: String, required: true, index: true },
    prevHash: { type: String, required: true },
    hash: { type: String, required: true, unique: true, index: true },
  },
  { timestamps: false }
);

export const LedgerBlock = mongoose.model<ILedgerBlock>('LedgerBlock', LedgerBlockSchema);
