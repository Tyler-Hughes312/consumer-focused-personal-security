/**
 * E2EE module: NaCl secretbox for symmetric encryption and key storage via Electron safeStorage.
 */

export {
  decrypt,
  encrypt,
  generateKey,
  KEY_LENGTH,
  NONCE_LENGTH,
  type EncryptedPayload,
} from './secretbox';

export {
  decryptFromStorage,
  encryptForStorage,
  initKeyStorage,
  type KeyStorageResult,
} from './keyStorage';
