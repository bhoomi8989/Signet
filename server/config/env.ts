import crypto from 'crypto';
import dotenv from 'dotenv';
import path from 'path';

dotenv.config();

function resolveEncryptionKey(): Buffer {
  const raw = process.env.ENCRYPTION_KEY?.trim();
  if (raw) {
    if (/^[0-9a-fA-F]{64}$/.test(raw)) {
      return Buffer.from(raw, 'hex');
    }
    return crypto.createHash('sha256').update(raw).digest();
  }
  return crypto.randomBytes(32);
}

const rawGeminiKey = process.env.GEMINI_API_KEY?.trim() || '';
const geminiApiKey =
  rawGeminiKey && rawGeminiKey !== 'MY_GEMINI_API_KEY' ? rawGeminiKey : '';

const rawAnthropicKey = process.env.ANTHROPIC_API_KEY?.trim() || '';

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  isProduction: process.env.NODE_ENV === 'production',
  port:
    process.env.NODE_ENV === 'production'
      ? Number(process.env.PORT || 3000)
      : Number(process.env.SERVER_PORT || 5001),
  mongodbUri: process.env.MONGODB_URI?.trim() || '',
  jwtSecret: process.env.JWT_SECRET?.trim() || crypto.randomBytes(32).toString('hex'),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  encryptionKey: resolveEncryptionKey(),
  clientUrl: process.env.CLIENT_URL?.trim() || 'http://localhost:3000',
  corsOrigins: (process.env.CORS_ORIGINS || '')
    .split(',')
    .map((o) => o.trim().replace(/\/$/, ''))
    .filter(Boolean),
  allowVercelPreviews: process.env.ALLOW_VERCEL_PREVIEWS === 'true',
  appUrl:
    process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL'
      ? process.env.APP_URL.trim()
      : 'http://localhost:3000',
  geminiApiKey,
  anthropicApiKey: rawAnthropicKey,
  storageDir: process.env.STORAGE_DIR
    ? path.resolve(process.env.STORAGE_DIR)
    : path.resolve(process.cwd(), 'server', 'storage', 'encrypted_docs'),
  keysDir: path.resolve(process.cwd(), 'server', 'storage', 'keys'),
};
