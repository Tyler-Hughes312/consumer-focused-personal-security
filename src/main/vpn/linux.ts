/**
 * Linux VPN detection and control.
 * Prefers NetworkManager (nmcli). Falls back to interface names (ppp, wg, etc.).
 */

import { execSync } from 'child_process';
import type { VpnStatus } from './types';

const TIMEOUT_MS = 8000;

function run(cmd: string, timeout = TIMEOUT_MS): string {
  try {
    return execSync(cmd, { encoding: 'utf-8', timeout, maxBuffer: 256 * 1024 });
  } catch {
    return '';
  }
}

export function getVpnStatus(): Promise<VpnStatus> {
  const names: string[] = [];
  let connected = false;

  try {
    const hasNm = run('which nmcli').trim();
    if (hasNm) {
      const active = run('nmcli connection show --active 2>/dev/null');
      const lines = active.split(/\r?\n/).filter(Boolean);
      const header = lines[0] ?? '';
      const nameCol = header.toLowerCase().includes('name') ? 0 : -1;
      const typeCol = header.toLowerCase().includes('type') ? 1 : -1;
      for (let i = 1; i < lines.length; i++) {
        const parts = lines[i].split(/\s{2,}|\t/).filter(Boolean);
        const type = (typeCol >= 0 && parts[typeCol]) ? parts[typeCol] : '';
        const name = (nameCol >= 0 && parts[nameCol]) ? parts[nameCol] : parts[0];
        if (/vpn|wireguard|openvpn|pptp|l2tp|openconnect/.test(type?.toLowerCase())) {
          connected = true;
          if (name && !names.includes(name)) names.push(name);
        }
      }
      if (names.length > 0) {
        return Promise.resolve({
          connected: true,
          name: names[0],
          names,
        });
      }
    }

    // Fallback: check interfaces
    const ipOut = run('ip -o link show 2>/dev/null') || run('ifconfig -s 2>/dev/null');
    if (/ppp|wg|tun|tap/.test(ipOut)) {
      connected = true;
      const m = ipOut.match(/(?:ppp|wg|tun|tap)\d*/g);
      if (m) names.push(...[...new Set(m)]);
    }

    return Promise.resolve({
      connected,
      name: names[0],
      names: names.length > 0 ? names : undefined,
    });
  } catch {
    return Promise.resolve({ connected: false });
  }
}

export function connectVpn(profileName?: string): Promise<void> {
  const hasNm = run('which nmcli').trim();
  if (!hasNm) {
    return Promise.reject(new Error('NetworkManager (nmcli) not found. Connect VPN manually or install network-manager.'));
  }
  if (!profileName) {
    const list = run('nmcli connection show 2>/dev/null');
    const lines = list.split(/\r?\n/).filter(Boolean);
    for (let i = 1; i < lines.length; i++) {
      const name = lines[i].split(/\s{2,}|\t/)[0]?.trim();
      if (name && /vpn|wireguard|openvpn|pptp|l2tp/i.test(name)) {
        profileName = name;
        break;
      }
    }
  }
  if (!profileName) {
    return Promise.reject(new Error('No VPN profile name. Run "nmcli connection show" to list profiles, or pass a profile name.'));
  }
  try {
    run(`nmcli connection up "${profileName}"`, 15000);
    return Promise.resolve();
  } catch (e) {
    return Promise.reject(e instanceof Error ? e : new Error(String(e)));
  }
}

export function disconnectVpn(): Promise<void> {
  const hasNm = run('which nmcli').trim();
  if (!hasNm) {
    return Promise.reject(new Error('NetworkManager (nmcli) not found.'));
  }
  try {
    const active = run('nmcli connection show --active 2>/dev/null');
    const lines = active.split(/\r?\n/).filter(Boolean);
    for (let i = 1; i < lines.length; i++) {
      const parts = lines[i].split(/\s{2,}|\t/).filter(Boolean);
      const name = parts[0];
      const type = parts[2] ?? parts[1] ?? '';
      if (name && /vpn|wireguard|openvpn|pptp|l2tp|openconnect/i.test(String(type))) {
        run(`nmcli connection down "${name}"`, 5000);
        return Promise.resolve();
      }
    }
    return Promise.reject(new Error('No active VPN connection found.'));
  } catch (e) {
    return Promise.reject(e instanceof Error ? e : new Error(String(e)));
  }
}

export function openVpnSettings(): void {
  try {
    run('nm-connection-editor 2>/dev/null', 3000);
  } catch {
    try {
      run('xdg-open file:///etc/NetworkManager/system-connections 2>/dev/null', 3000);
    } catch {
      // no-op
    }
  }
}
