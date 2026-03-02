/**
 * macOS Wi‑Fi detection.
 * Uses system_profiler SPAirPortDataType for SSID and security; falls back to networksetup -getairportnetwork en0 for SSID only.
 */

import { execSync } from 'child_process';
import type { WifiStatus } from '../../shared/types';

const TIMEOUT_MS = 8000;

function run(cmd: string, timeout = TIMEOUT_MS): string {
  try {
    return execSync(cmd, { encoding: 'utf-8', timeout, maxBuffer: 256 * 1024 });
  } catch {
    return '';
  }
}

function mapSecurity(raw: string): 'secure' | 'weak' | 'unknown' {
  const lower = raw.toLowerCase();
  if (/wpa3|wpa2|wpa.*personal|wpa.*enterprise/i.test(lower)) return 'secure';
  if (/open|wep|none/i.test(lower) || !raw.trim()) return 'weak';
  return 'unknown';
}

export function getWifiStatus(): Promise<WifiStatus> {
  try {
    const out = run('system_profiler SPAirPortDataType 2>/dev/null');
    let ssid: string | undefined;
    let securityRaw = '';

    if (out) {
      const ssidMatch = out.match(/Current\s+Network\s+Information:[\s\S]*?SSID:\s*(.+)/i)
        ?? out.match(/^\s*SSID:\s*(.+)$/m);
      if (ssidMatch) ssid = ssidMatch[1].trim();
      const secMatch = out.match(/Security:\s*(.+)$/m);
      if (secMatch) securityRaw = secMatch[1].trim();
    }

    if (!ssid) {
      const en0 = run('networksetup -getairportnetwork en0 2>/dev/null');
      const m = en0.match(/Current\s+Wi-Fi\s+Network:\s*(.+)/i) ?? en0.match(/:\s*(.+)/);
      if (m) ssid = m[1].trim();
    }

    const security = mapSecurity(securityRaw);
    return Promise.resolve(ssid ? { ssid, security } : { security: security === 'weak' ? 'weak' : 'unknown' });
  } catch {
    return Promise.resolve({ security: 'unknown' });
  }
}
