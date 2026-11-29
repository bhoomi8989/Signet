import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import { env } from '../config/env.ts';
import { AppError } from '../utils/AppError.ts';

export interface EncryptedFileResult {
  relativeFileName: string;
  encryptedPath: string;
  iv: string;
  authTag: string;
  sha256Hash: string;
  size: number;
}

export function computeSha256(buffer: Buffer): string {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

export function encryptBuffer(plaintext: Buffer): {
  ciphertext: Buffer;
  iv: string;
  authTag: string;
} {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', env.encryptionKey, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return {
    ciphertext: encrypted,
    iv: iv.toString('hex'),
    authTag: authTag.toString('hex'),
  };
}

export function decryptBuffer(ciphertext: Buffer, ivHex: string, authTagHex: string): Buffer {
  const iv = Buffer.from(ivHex, 'hex');
  const authTag = Buffer.from(authTagHex, 'hex');
  const decipher = crypto.createDecipheriv('aes-256-gcm', env.encryptionKey, iv);
  decipher.setAuthTag(authTag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
}

export async function ensureStorageDir(): Promise<void> {
  await fs.mkdir(env.storageDir, { recursive: true });
}

function resolveConfinedPath(fileName: string): string {
  const safeBase = path.basename(fileName);
  const resolved = path.resolve(env.storageDir, safeBase);
  const boundary = env.storageDir.endsWith(path.sep)
    ? env.storageDir
    : env.storageDir + path.sep;
  if (!resolved.startsWith(boundary)) {
    throw new AppError('Invalid file path boundary', 400, 'INVALID_PATH');
  }
  return resolved;
}

export async function saveEncryptedDocument(
  buffer: Buffer,
  offerId: string,
  originalName: string
): Promise<EncryptedFileResult> {
  await ensureStorageDir();
  const sha256Hash = computeSha256(buffer);
  const { ciphertext, iv, authTag } = encryptBuffer(buffer);

  const ext = path.extname(originalName).replace(/[^a-zA-Z0-9.]/g, '') || '.bin';
  const uniqueName = `${offerId}-${crypto.randomUUID()}${ext}.enc`;
  const targetPath = resolveConfinedPath(uniqueName);

  await fs.writeFile(targetPath, ciphertext);

  return {
    relativeFileName: uniqueName,
    encryptedPath: targetPath,
    iv,
    authTag,
    sha256Hash,
    size: buffer.length,
  };
}

export async function readEncryptedDocument(
  storedPath: string,
  iv: string,
  authTag: string
): Promise<Buffer> {
  const confinedPath = resolveConfinedPath(path.basename(storedPath));
  const ciphertext = await fs.readFile(confinedPath);
  return decryptBuffer(ciphertext, iv, authTag);
}
