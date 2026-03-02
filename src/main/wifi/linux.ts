/**
 * Linux Wi‑Fi detection.
 * Prefers nmcli for SSID and security; falls back to iwgetid/iwconfig for SSID only.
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
  if (/wpa3|wpa2|wpa-?2|wpa-?3|wpa.*psk/i.test(lower)) return 'secure';
  if (/open|wep|none/i.test(lower) || !raw.trim()) return 'weak';
  return 'unknown';
}

export function getWifiStatus(): Promise<WifiStatus> {
  try {
    const hasNm = run('which nmcli').trim();
    if (hasNm) {
      // Active connection: get name then show its 802-11-wireless.security
      const dev = run('nmcli -t -f NAME,DEVICE connection show --active 2>/dev/null');
      const lines = dev.split(/\r?\n/).filter(Boolean);
      for (const line of lines) {
        const [name, device] = line.split(':');
        if (!device || !name) continue;
        if (/wifi|wlan/.test(device.toLowerCase())) {
          const show = run(`nmcli -t connection show "${name}" 2>/dev/null`);
          let ssid = '';
          let securityRaw = '';
          for (const l of show.split(/\r?\n/)) {
            const [k, v] = l.split(':');
            if (k === '802-11-wireless.ssid') ssid = (v ?? '').trim();
            if (k === '802-11-wireless-security.key-mgmt') securityRaw = (v ?? '').trim();
          }
          if (ssid || name) {
            const security = mapSecurity(securityRaw);
            return Promise.resolve({
              ssid: ssid || name || undefined,
              security,
            });
          }
        }
      }
      // No active WiFi: list and take first connected if any
      const list = run('nmcli -t -f SSID,SECURITY,IN-USE device wifi list 2>/dev/null');
      const activeLine = list.split(/\r?\n/).find((l) => l.split(':')[2]?.trim() === 'yes');
      if (activeLine) {
        const parts = activeLine.split(':');
        const ssid = parts[0]?.trim();
        const sec = parts[1]?.trim() ?? '';
        return Promise.resolve({
          ssid: ssid || undefined,
          security: mapSecurity(sec),
        });
      }
    }

    const iwgetid = run('iwgetid -r 2>/dev/null').trim();
    if (iwgetid) {
      return Promise.resolve({ ssid: iwgetid, security: 'unknown' });
    }
    const iwconfig = run('iwconfig 2>/dev/null');
    const essidMatch = iwconfig.match(/ESSID:"([^"]*)"/);
    if (essidMatch) {
      const ssid = essidMatch[1].trim();
      return Promise.resolve(ssid ? { ssid, security: 'unknown' } : { security: 'unknown' });
    }

    return Promise.resolve({ security: 'unknown' });
  } catch {
    return Promise.resolve({ security: 'unknown' });
  }
}
