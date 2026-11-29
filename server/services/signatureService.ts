import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import { env } from '../config/env.ts';
import { logger } from '../utils/logger.ts';

interface KeyPairState {
  keyId: string;
  publicKey: string;
  privateKey: string;
  algorithm: string;
}

let cachedKeyPair: KeyPairState | null = null;

export async function initSignatureKeys(): Promise<KeyPairState> {
  if (cachedKeyPair) return cachedKeyPair;

  await fs.mkdir(env.keysDir, { recursive: true });
  const pubPath = path.resolve(env.keysDir, 'signet_rsa_public.pem');
  const privPath = path.resolve(env.keysDir, 'signet_rsa_private.pem');

  try {
    const [publicKey, privateKey] = await Promise.all([
      fs.readFile(pubPath, 'utf8'),
      fs.readFile(privPath, 'utf8'),
    ]);
    const keyId = crypto.createHash('sha256').update(publicKey).digest('hex').slice(0, 16);
    cachedKeyPair = {
      keyId: `sg-rsa-${keyId}`,
      publicKey,
      privateKey,
      algorithm: 'RSA-SHA256',
    };
    logger.info('Loaded Signet RSA signing key pair', { keyId: cachedKeyPair.keyId });
    return cachedKeyPair;
  } catch {
    const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
      modulusLength: 2048,
      publicKeyEncoding: { type: 'spki', format: 'pem' },
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    });

    await Promise.all([
      fs.writeFile(pubPath, publicKey, { mode: 0o644 }),
      fs.writeFile(privPath, privateKey, { mode: 0o600 }),
    ]);

    const keyId = crypto.createHash('sha256').update(publicKey).digest('hex').slice(0, 16);
    cachedKeyPair = {
      keyId: `sg-rsa-${keyId}`,
      publicKey,
      privateKey,
      algorithm: 'RSA-SHA256',
    };
    logger.info('Generated new Signet RSA-2048 signing key pair', { keyId: cachedKeyPair.keyId });
    return cachedKeyPair;
  }
}

export interface OfferSignaturePayload {
  offerId: string;
  documentHash: string;
  candidateEmail: string;
  companyName: string;
  role: string;
  ctc: number;
}

export function canonicalOfferPayload(payload: OfferSignaturePayload): string {
  return JSON.stringify([
    payload.offerId,
    payload.documentHash,
    payload.candidateEmail.toLowerCase(),
    payload.companyName,
    payload.role,
    payload.ctc,
  ]);
}

export async function signOfferHash(payload: OfferSignaturePayload): Promise<{
  signature: string;
  keyId: string;
  algorithm: string;
  payloadHash: string;
  signedAt: Date;
}> {
  const keys = await initSignatureKeys();
  const canonical = canonicalOfferPayload(payload);
  const payloadHash = crypto.createHash('sha256').update(canonical).digest('hex');

  const signer = crypto.createSign('RSA-SHA256');
  signer.update(canonical);
  signer.end();
  const signature = signer.sign(keys.privateKey, 'base64');

  return {
    signature,
    keyId: keys.keyId,
    algorithm: keys.algorithm,
    payloadHash,
    signedAt: new Date(),
  };
}

export async function verifyOfferSignature(
  payload: OfferSignaturePayload,
  signature: string
): Promise<{ valid: boolean; payloadHash: string; keyId: string; algorithm: string }> {
  const keys = await initSignatureKeys();
  const canonical = canonicalOfferPayload(payload);
  const payloadHash = crypto.createHash('sha256').update(canonical).digest('hex');

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(canonical);
  verifier.end();
  const valid = verifier.verify(keys.publicKey, signature, 'base64');

  return {
    valid,
    payloadHash,
    keyId: keys.keyId,
    algorithm: keys.algorithm,
  };
}

export async function getPublicKeyInfo() {
  const keys = await initSignatureKeys();
  return {
    keyId: keys.keyId,
    algorithm: keys.algorithm,
    publicKey: keys.publicKey,
  };
}
