/**
 * E2EE: Persist the data encryption key (DEK) using Electron safeStorage when available.
 * safeStorage uses the OS keychain (macOS Keychain, Windows DPAPI, Linux libsecret).
 * When unavailable (e.g. some Linux), we do not persist a key and E2EE is disabled for that run.
 */

import { safeStorage } from 'electron';
import type { EncryptedPayload } from './secretbox';
import { decrypt, encrypt, generateKey } from './secretbox';

const STORE_KEY_ENCRYPTED_DEK = 'e2ee_encrypted_key';

export type KeyStorageResult =
  | { available: true; getKey: () => Uint8Array }
  | { available: false; reason: string };

/**
 * Returns whether safeStorage is available and, if so, a function to resolve the DEK.
 * The DEK is either decrypted from the store (encrypted with safeStorage) or newly generated.
 * Caller must pass the raw store get/set so we don't create a circular dependency.
 */
export function initKeyStorage(
  storeGet: (key: string) => unknown,
  storeSet: (key: string, value: unknown) => void
): KeyStorageResult {
  if (!safeStorage.isEncryptionAvailable()) {
    return {
      available: false,
      reason: 'OS keychain/safeStorage is not available (e.g. Linux without libsecret).',
    };
  }

  let cachedKey: Uint8Array | null = null;

  const existing = storeGet(STORE_KEY_ENCRYPTED_DEK);
  if (typeof existing === 'string' && existing.length > 0) {
    try {
      const decrypted = safeStorage.decryptString(Buffer.from(existing, 'base64'));
      const keyBytes = Buffer.from(decrypted, 'base64');
      if (keyBytes.length === 32) {
        cachedKey = new Uint8Array(keyBytes);
      }
    } catch {
      // Corrupt or wrong machine: treat as no key, will generate below
    }
  }

  if (cachedKey === null) {
    cachedKey = generateKey();
    const keyB64 = Buffer.from(cachedKey).toString('base64');
    const encrypted = safeStorage.encryptString(keyB64);
    storeSet(STORE_KEY_ENCRYPTED_DEK, Buffer.from(encrypted).toString('base64'));
  }

  const key = cachedKey;
  return {
    available: true,
    getKey: () => key,
  };
}

/**
 * Encrypt plaintext (UTF-8 string or Buffer) for storage using the DEK from keyStorage.
 * Used by the store layer.
 */
export function encryptForStorage(
  plaintext: string | Buffer,
  getKey: () => Uint8Array
): EncryptedPayload {
  const bytes = typeof plaintext === 'string' ? Buffer.from(plaintext, 'utf8') : plaintext;
  return encrypt(new Uint8Array(bytes), getKey());
}

/**
 * Decrypt a payload produced by encryptForStorage. Returns null if verification fails.
 */
export function decryptFromStorage(
  payload: EncryptedPayload,
  getKey: () => Uint8Array
): Buffer | null {
  const out = decrypt(payload, getKey());
  return out ? Buffer.from(out) : null;
}
