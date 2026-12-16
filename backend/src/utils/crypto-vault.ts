import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { env } from '../config/env.js';

const ALGORITHM = 'aes-256-gcm';

function deriveVaultKey(): Buffer {
  return createHash('sha256').update(`alada-ai-vault::${env.JWT_SECRET}`).digest();
}

export interface EncryptedSecret {
  encryptedApiKey: string;
  keyIv: string;
  keyAuthTag: string;
  keyMask: string;
}

export function maskSecretKey(rawKey: string): string {
  const trimmed = rawKey.trim();
  if (trimmed.length <= 8) return '••••••••';
  return `${trimmed.slice(0, 4)}••••••••${trimmed.slice(-4)}`;
}

export function encryptApiKey(plainKey: string): EncryptedSecret {
  const key = deriveVaultKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([cipher.update(plainKey.trim(), 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return {
    encryptedApiKey: encrypted.toString('base64'),
    keyIv: iv.toString('base64'),
    keyAuthTag: authTag.toString('base64'),
    keyMask: maskSecretKey(plainKey),
  };
}

export function decryptApiKey(secret: {
  encryptedApiKey?: string | null;
  keyIv?: string | null;
  keyAuthTag?: string | null;
}): string | null {
  if (!secret.encryptedApiKey || !secret.keyIv || !secret.keyAuthTag) {
    return null;
  }
  try {
    const key = deriveVaultKey();
    const iv = Buffer.from(secret.keyIv, 'base64');
    const authTag = Buffer.from(secret.keyAuthTag, 'base64');
    const encrypted = Buffer.from(secret.encryptedApiKey, 'base64');
    const decipher = createDecipheriv(ALGORITHM, key, iv);
    decipher.setAuthTag(authTag);
    const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
    return decrypted.toString('utf8');
  } catch {
    return null;
  }
}
