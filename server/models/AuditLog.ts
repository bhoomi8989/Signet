import mongoose, { Document, Schema } from 'mongoose';

export interface IAuditLog extends Document {
  sequence: number;
  action: string;
  actorId?: mongoose.Types.ObjectId;
  actorRole: string;
  actorEmail?: string;
  ipAddress: string;
  targetType: string;
  targetId: string;
  previousValue?: unknown;
  newValue?: unknown;
  details?: string;
  timestamp: string;
  prevHash: string;
  hash: string;
}

const AuditLogSchema = new Schema<IAuditLog>(
  {
    sequence: { type: Number, required: true, unique: true, index: true },
    action: { type: String, required: true, index: true },
    actorId: { type: Schema.Types.ObjectId, ref: 'User', index: true },
    actorRole: { type: String, required: true },
    actorEmail: { type: String },
    ipAddress: { type: String, required: true, default: 'unknown' },
    targetType: { type: String, required: true, index: true },
    targetId: { type: String, required: true, index: true },
    previousValue: { type: Schema.Types.Mixed },
    newValue: { type: Schema.Types.Mixed },
    details: { type: String },
    timestamp: { type: String, required: true },
    prevHash: { type: String, required: true },
    hash: { type: String, required: true, unique: true, index: true },
  },
  { timestamps: false }
);

export const AuditLog = mongoose.model<IAuditLog>('AuditLog', AuditLogSchema);
