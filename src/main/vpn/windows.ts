/**
 * Windows VPN detection and control.
 * Uses PowerShell Get-VpnConnection for built-in Windows VPN.
 * Third-party VPNs (e.g. OpenVPN GUI, NordVPN) may use different interfaces;
 * rasdial works for many built-in and some third-party L2TP/PPTP profiles.
 */

import { execSync } from 'child_process';
import type { VpnStatus } from './types';

const TIMEOUT_MS = 10000;

function runPowerShell(script: string): string {
  try {
    return execSync(
      `powershell.exe -NoProfile -NonInteractive -Command "${script.replace(/"/g, '\\"')}"`,
      { encoding: 'utf-8', timeout: TIMEOUT_MS, windowsHide: true }
    );
  } catch (e) {
    return '';
  }
}

export function getVpnStatus(): Promise<VpnStatus> {
  try {
    // Get-VpnConnection returns Name, ConnectionStatus (Connected/Disconnected), etc.
    const script = `
      Get-VpnConnection | Select-Object Name, ConnectionStatus | ConvertTo-Json -Compress
    `;
    const out = runPowerShell(script);
    const connectedNames: string[] = [];
    let name: string | undefined;

    if (out) {
      try {
        const parsed = JSON.parse(out);
        const list = Array.isArray(parsed) ? parsed : [parsed];
        for (const item of list) {
          if (item?.ConnectionStatus === 'Connected' && item?.Name) {
            connectedNames.push(String(item.Name).trim());
            if (!name) name = String(item.Name).trim();
          }
        }
      } catch {
        // Fallback: parse line by line for "Connected" and name
        const lines = out.split(/\r?\n/);
        for (let i = 0; i < lines.length; i++) {
          if (lines[i].toLowerCase().includes('connected')) {
            const prev = lines[i - 1]?.trim();
            if (prev && !prev.toLowerCase().includes('connectionstatus')) {
              connectedNames.push(prev);
              if (!name) name = prev;
            }
          }
        }
      }
    }

    const connected = connectedNames.length > 0;
    return Promise.resolve({
      connected,
      name: name ?? (connected ? 'VPN' : undefined),
      names: connectedNames.length > 0 ? connectedNames : undefined,
    });
  } catch {
    return Promise.resolve({ connected: false });
  }
}

export function connectVpn(profileName?: string): Promise<void> {
  if (!profileName) {
    const script = `
      $vpn = Get-VpnConnection | Where-Object { $_.ConnectionStatus -eq 'Disconnected' } | Select-Object -First 1 -ExpandProperty Name
      if ($vpn) { rasdial $vpn } else { exit 1 }
    `;
    try {
      runPowerShell(script);
      return Promise.resolve();
    } catch {
      return Promise.reject(new Error('No VPN profile specified and no disconnected profile found. Add a VPN in Windows settings or pass a profile name.'));
    }
  }
  try {
    execSync(`rasdial "${profileName}"`, { encoding: 'utf-8', timeout: 15000, windowsHide: true });
    return Promise.resolve();
  } catch (e) {
    return Promise.reject(e instanceof Error ? e : new Error(String(e)));
  }
}

export function disconnectVpn(): Promise<void> {
  try {
    execSync('rasdial /disconnect', { encoding: 'utf-8', timeout: 5000, windowsHide: true });
    return Promise.resolve();
  } catch (e) {
    return Promise.reject(e instanceof Error ? e : new Error(String(e)));
  }
}

export function openVpnSettings(): void {
  execSync('cmd /c start ms-settings:network-vpn', { windowsHide: true });
}
