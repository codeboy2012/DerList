/**
 * AES-256-GCM helpers for secrets stored in the database.
 *
 * The key comes from PROVIDER_ENCRYPTION_KEY (base64 or hex, 32 bytes). Values
 * written before the key existed cannot be decrypted; callers treat that as
 * "secret missing" rather than failing the request.
 */

import { createCipheriv, createDecipheriv, randomBytes } from 'crypto';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12;

export interface EncryptedSecret {
  encrypted: string;
  iv: string;
  authTag: string;
}

function getEncryptionKey(): Buffer {
  const key = process.env.PROVIDER_ENCRYPTION_KEY;
  if (!key) {
    throw new Error(
      'PROVIDER_ENCRYPTION_KEY environment variable is required. ' +
        'Generate one with: npm run generate-encryption-key'
    );
  }

  // Support both base64 (from generate-encryption-key script) and hex formats.
  const isHex = /^[0-9a-fA-F]+$/.test(key);
  const buf = isHex ? Buffer.from(key, 'hex') : Buffer.from(key, 'base64');

  if (buf.length !== 32) {
    throw new Error(
      `PROVIDER_ENCRYPTION_KEY must be 32 bytes (256-bit). Got ${buf.length} bytes. ` +
        'Generate a valid key with: npm run generate-encryption-key'
    );
  }

  return buf;
}

export function encryptSecret(plaintext: string): EncryptedSecret {
  const key = getEncryptionKey();
  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv(ALGORITHM, key, iv);

  let encrypted = cipher.update(plaintext, 'utf8', 'base64');
  encrypted += cipher.final('base64');

  return { encrypted, iv: iv.toString('base64'), authTag: cipher.getAuthTag().toString('base64') };
}

export function decryptSecret(encrypted: string, iv: string, authTag: string): string {
  const key = getEncryptionKey();
  const decipher = createDecipheriv(ALGORITHM, key, Buffer.from(iv, 'base64'));
  decipher.setAuthTag(Buffer.from(authTag, 'base64'));

  let decrypted = decipher.update(encrypted, 'base64', 'utf8');
  decrypted += decipher.final('utf8');

  return decrypted;
}
