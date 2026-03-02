/**
 * E2EE: Authenticated symmetric encryption using TweetNaCl secretbox (XSalsa20-Poly1305).
 * Used to encrypt sensitive data (e.g. settings) before storage. Key is managed separately
 * (e.g. via Electron safeStorage).
 */

import nacl from 'tweetnacl';

const NONCE_LENGTH = nacl.secretbox.nonceLength;
const KEY_LENGTH = nacl.secretbox.keyLength;

/** Payload format: nonce (24 bytes) + ciphertext, base64-encoded. */
export interface EncryptedPayload {
  /** Base64-encoded: nonce (24 bytes) + secretbox ciphertext. */
  data: string;
}

/**
 * Generates a new 32-byte key for secretbox. Caller must persist this securely
 * (e.g. Electron safeStorage).
 */
export function generateKey(): Uint8Array {
  return nacl.randomBytes(KEY_LENGTH);
}

/**
 * Encrypts plaintext with the given key. Uses a random nonce per encryption.
 * Returns a single base64 string: nonce (24 bytes) + ciphertext.
 */
export function encrypt(plaintext: Uint8Array, key: Uint8Array): EncryptedPayload {
  if (key.length !== KEY_LENGTH) {
    throw new Error(`secretbox: key must be ${KEY_LENGTH} bytes`);
  }
  const nonce = nacl.randomBytes(NONCE_LENGTH);
  const box = nacl.secretbox(plaintext, nonce, key);
  const combined = new Uint8Array(NONCE_LENGTH + box.length);
  combined.set(nonce, 0);
  combined.set(box, NONCE_LENGTH);
  return {
    data: Buffer.from(combined).toString('base64'),
  };
}

/**
 * Decrypts a payload produced by encrypt(). Returns plaintext or null if
 * verification fails (tampered or wrong key).
 */
export function decrypt(payload: EncryptedPayload, key: Uint8Array): Uint8Array | null {
  if (key.length !== KEY_LENGTH) {
    throw new Error(`secretbox: key must be ${KEY_LENGTH} bytes`);
  }
  const combined = Buffer.from(payload.data, 'base64');
  if (combined.length < NONCE_LENGTH) {
    return null;
  }
  const nonce = new Uint8Array(combined.buffer, combined.byteOffset, NONCE_LENGTH);
  const box = new Uint8Array(combined.buffer, combined.byteOffset + NONCE_LENGTH, combined.length - NONCE_LENGTH);
  return nacl.secretbox.open(box, nonce, key);
}

export { KEY_LENGTH, NONCE_LENGTH };
