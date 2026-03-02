/**
 * macOS VPN detection and control.
 * Primary: VPN services (networksetup) with an IP address.
 * Fallback: utun interfaces with inet (utun2+) to detect third-party VPNs (e.g. NordVPN, WireGuard).
 * Connect/disconnect via networksetup where possible; otherwise open System Settings.
 */

import { execSync } from 'child_process';
import type { VpnStatus } from './types';

const TIMEOUT_MS = 8000;

function run(cmd: string, timeout = TIMEOUT_MS): string {
  try {
    return execSync(cmd, { encoding: 'utf-8', timeout, maxBuffer: 512 * 1024 });
  } catch {
    return '';
  }
}

/**
 * Fallback: detect VPN via utun interfaces with an IP.
 * utun0/utun1 are often system (e.g. iCloud, Content Filter); utun2+ are commonly VPN tunnels.
 */
function detectVpnViaUtun(): VpnStatus {
  try {
    const out = run('ifconfig 2>/dev/null');
    // ifconfig shows one block per interface; block starts at line beginning with "name:".
    const blocks = out.split(/\n(?=[\w-]+:)/m);
    const inetMatch = /\binet\s+\d+\.\d+\.\d+\.\d+/;
    const vpnNames: string[] = [];
    for (const block of blocks) {
      const nameLine = block.trim();
      const name = nameLine.split(/[:\s]/)[0];
      if (!name || !/^utun\d+$/.test(name)) continue;
      const num = parseInt(name.replace('utun', ''), 10);
      if (num <= 1) continue; // utun0/1 often non-VPN
      if (inetMatch.test(block)) {
        vpnNames.push(name);
      }
    }
    if (vpnNames.length > 0) {
      return {
        connected: true,
        name: vpnNames[0],
        names: vpnNames,
      };
    }
  } catch {
    // ignore
  }
  return { connected: false };
}

export function getVpnStatus(): Promise<VpnStatus> {
  const names: string[] = [];

  try {
    // Primary: VPN services (networksetup) that have an IP.
    const netList = run('networksetup -listallnetworkservices 2>/dev/null');
    const lines = netList.split(/\r?\n/).filter(Boolean);
    for (const line of lines) {
      const name = line.replace(/^\*\s*/, '').trim();
      if (!/VPN|IKEv2|L2TP|Cisco|IPSec/i.test(name)) continue;
      const status = run(`networksetup -getinfo "${name}" 2>/dev/null`);
      if (status && /IP address:.*\d+\.\d+\.\d+\.\d+/.test(status)) {
        if (!names.includes(name)) names.push(name);
      }
    }

    if (names.length > 0) {
      return Promise.resolve({
        connected: true,
        name: names[0],
        names,
      });
    }

    // Fallback: third-party VPNs often use utun2+ with an inet address.
    const utunStatus = detectVpnViaUtun();
    return Promise.resolve(utunStatus);
  } catch {
    return Promise.resolve(detectVpnViaUtun());
  }
}

export function connectVpn(profileName?: string): Promise<void> {
  if (!profileName) {
    return Promise.reject(new Error('macOS requires a VPN service name to connect. Open System Settings → Network to see service names, or use "Open VPN settings".'));
  }
  try {
    run(`networksetup -connectpppoeservice "${profileName}"`, 15000);
    return Promise.resolve();
  } catch (e) {
    // PPPoE only; IKEv2/L2TP often have no CLI - suggest opening settings
    return Promise.reject(e instanceof Error ? e : new Error(String(e)));
  }
}

export function disconnectVpn(): Promise<void> {
  try {
    // Disconnect first PPPoE service we find (networksetup has no generic "disconnect all VPN")
    const list = run('networksetup -listallnetworkservices 2>/dev/null');
    const lines = list.split(/\r?\n/).filter(Boolean);
    for (const line of lines) {
      const name = line.replace(/^\*\s*/, '').trim();
      if (/VPN|PPPoE|L2TP|IKEv2/i.test(name)) {
        try {
          run(`networksetup -disconnectpppoeservice "${name}"`, 5000);
          return Promise.resolve();
        } catch {
          continue;
        }
      }
    }
    return Promise.reject(new Error('No VPN service could be disconnected. Try opening VPN settings.'));
  } catch (e) {
    return Promise.reject(e instanceof Error ? e : new Error(String(e)));
  }
}

export function openVpnSettings(): void {
  execSync('open "x-apple.systempreferences:com.apple.preference.network?VPN"', { encoding: 'utf-8', timeout: 3000 });
}
