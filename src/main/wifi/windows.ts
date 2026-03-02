/**
 * Windows Wi‑Fi detection.
 * Uses netsh wlan show interfaces for SSID and authentication (e.g. WPA2-Personal, Open).
 */

import { execSync } from 'child_process';
import type { WifiStatus } from '../../shared/types';

const TIMEOUT_MS = 10000;

function run(cmd: string): string {
  try {
    return execSync(cmd, { encoding: 'utf-8', timeout: TIMEOUT_MS, windowsHide: true });
  } catch {
    return '';
  }
}

function mapSecurity(raw: string): 'secure' | 'weak' | 'unknown' {
  const lower = raw.toLowerCase();
  if (/wpa3|wpa2|wpa-?2|wpa-?3|802\.1x/i.test(lower)) return 'secure';
  if (/open|wep|none/i.test(lower) || !raw.trim()) return 'weak';
  return 'unknown';
}

export function getWifiStatus(): Promise<WifiStatus> {
  try {
    const out = run('netsh wlan show interfaces');
    let ssid: string | undefined;
    let auth = '';

    for (const line of out.split(/\r?\n/)) {
      const m = line.match(/^\s*(\w+)\s*:\s*(.+)$/);
      if (!m) continue;
      const key = m[1].trim().toLowerCase();
      const value = m[2].trim();
      if (key === 'ssid') ssid = value;
      if (key === 'authentication') auth = value;
    }

    const security = mapSecurity(auth);
    return Promise.resolve(ssid ? { ssid, security } : { security: security === 'weak' ? 'weak' : 'unknown' });
  } catch {
    return Promise.resolve({ security: 'unknown' });
  }
}
