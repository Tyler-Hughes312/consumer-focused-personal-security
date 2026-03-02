import Store from 'electron-store';
import { app } from 'electron';
import type { AppSettings } from '../shared/types';
import { DEFAULT_SETTINGS } from '../shared/types';
import { initKeyStorage, encryptForStorage, decryptFromStorage } from './crypto';

/** When E2EE is used, the store holds this shape instead of plain AppSettings. */
const ENCRYPTION_VERSION = 1;
const KEY_ENCRYPTION_VERSION = 'encryption_version';
const KEY_ENCRYPTED_PAYLOAD = 'encrypted_payload';

const store = new Store<Record<string, unknown>>({
  name: 'settings',
  defaults: {},
});

let keyStorage: ReturnType<typeof initKeyStorage> | null = null;

function getKeyStorage(): ReturnType<typeof initKeyStorage> {
  if (keyStorage === null) {
    keyStorage = initKeyStorage(
      (key) => store.get(key),
      (key, value) => store.set(key, value)
    );
  }
  return keyStorage;
}

export function getSettingsPath(): string {
  return app.getPath('userData');
}

/** Returns whether E2EE is active for the settings store (keychain available and in use). */
export function isE2EEEnabled(): boolean {
  return getKeyStorage().available;
}

function loadFromEncrypted(): AppSettings | null {
  const version = store.get(KEY_ENCRYPTION_VERSION);
  const payload = store.get(KEY_ENCRYPTED_PAYLOAD);
  if (version !== ENCRYPTION_VERSION || typeof payload !== 'string' || !payload) {
    return null;
  }
  const ks = getKeyStorage();
  if (!ks.available) return null;
  const decrypted = decryptFromStorage({ data: payload }, ks.getKey);
  if (!decrypted) return null;
  try {
    const raw = JSON.parse(decrypted.toString('utf8')) as Partial<AppSettings>;
    return mergeWithDefaults(raw);
  } catch {
    return null;
  }
}

function mergeWithDefaults(raw: Partial<AppSettings>): AppSettings {
  return {
    ...DEFAULT_SETTINGS,
    ...raw,
    vpn: { ...DEFAULT_SETTINGS.vpn, ...raw.vpn },
    https: { ...DEFAULT_SETTINGS.https, ...raw.https },
    connections: { ...DEFAULT_SETTINGS.connections, ...raw.connections },
    rules: mergeRules(DEFAULT_SETTINGS.rules, raw.rules),
    linkSafety: { ...DEFAULT_SETTINGS.linkSafety, ...raw.linkSafety },
    wifi: { ...DEFAULT_SETTINGS.wifi, ...raw.wifi },
    dns: { ...DEFAULT_SETTINGS.dns, ...raw.dns },
    privacy: { ...DEFAULT_SETTINGS.privacy, ...raw.privacy },
    updates: { ...DEFAULT_SETTINGS.updates, ...raw.updates },
    passwords: { ...DEFAULT_SETTINGS.passwords, ...raw.passwords },
    notifications: { ...DEFAULT_SETTINGS.notifications, ...raw.notifications },
  };
}

function mergeRules(
  defaults: AppSettings['rules'],
  raw?: Partial<AppSettings['rules']> | null
): AppSettings['rules'] {
  if (!raw) return defaults;
  return {
    allowlist: Array.isArray(raw.allowlist) ? raw.allowlist : defaults.allowlist,
    blocklist: Array.isArray(raw.blocklist) ? raw.blocklist : defaults.blocklist,
    blockByDefault: typeof raw.blockByDefault === 'boolean' ? raw.blockByDefault : defaults.blockByDefault,
  };
}

function saveAsEncrypted(next: AppSettings): void {
  const ks = getKeyStorage();
  if (!ks.available) {
    store.set(next as unknown as Record<string, unknown>);
    return;
  }
  const json = JSON.stringify(next);
  const payload = encryptForStorage(json, ks.getKey);
  const existingKey = store.get('e2ee_encrypted_key');
  store.set({
    [KEY_ENCRYPTION_VERSION]: ENCRYPTION_VERSION,
    e2ee_encrypted_key: existingKey,
    [KEY_ENCRYPTED_PAYLOAD]: payload.data,
  });
}

/**
 * Migrate legacy (plain) settings to E2EE by re-saving encrypted. Called when we loaded legacy and E2EE is available.
 */
function migrateToEncrypted(settings: AppSettings): void {
  saveAsEncrypted(settings);
}

export function loadSettings(): AppSettings {
  const encrypted = loadFromEncrypted();
  if (encrypted !== null) {
    return encrypted;
  }
  // Legacy: no encryption or decryption failed
  const raw = store.store as Partial<AppSettings>;
  const merged = mergeWithDefaults(raw);
  // One-time migration: if E2EE is available, persist encrypted so next load uses it
  if (getKeyStorage().available) {
    migrateToEncrypted(merged);
  }
  return merged;
}

export function saveSettings(settings: Partial<AppSettings>): void {
  const current = loadSettings();
  const next: AppSettings = {
    ...current,
    ...settings,
    vpn: settings.vpn ? { ...current.vpn, ...settings.vpn } : current.vpn,
    https: settings.https ? { ...current.https, ...settings.https } : current.https,
    connections: settings.connections ? { ...current.connections, ...settings.connections } : current.connections,
    rules: settings.rules ? { ...current.rules, ...settings.rules } : current.rules,
    linkSafety: settings.linkSafety ? { ...current.linkSafety, ...settings.linkSafety } : current.linkSafety,
    wifi: settings.wifi ? { ...current.wifi, ...settings.wifi } : current.wifi,
    dns: settings.dns ? { ...current.dns, ...settings.dns } : current.dns,
    privacy: settings.privacy ? { ...current.privacy, ...settings.privacy } : current.privacy,
    updates: settings.updates ? { ...current.updates, ...settings.updates } : current.updates,
    passwords: settings.passwords ? { ...current.passwords, ...settings.passwords } : current.passwords,
    notifications: settings.notifications ? { ...current.notifications, ...settings.notifications } : current.notifications,
  };
  saveAsEncrypted(next);
}
