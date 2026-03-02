/**
 * Best-effort detection of encrypted DNS (DoH/DoT).
 * We cannot reliably detect browser DoH from the main process; we only check
 * system DNS configuration. Known DoH/DoT provider IPs suggest the user may
 * have configured encrypted DNS (e.g. via app or browser that sets system DNS).
 */

import { execFile } from 'child_process';
import { promisify } from 'util';
import * as fs from 'fs';
import type { DnsStatus } from '../../shared/types';

const execFileAsync = promisify(execFile);

/** IPs commonly used by DoH/DoT providers when set as system DNS. */
const KNOWN_ENCRYPTED_DNS_IPS = new Set([
  '1.1.1.1',
  '1.0.0.1',
  '9.9.9.9',
  '149.112.112.112',
  '8.8.8.8',
  '8.8.4.4',
  '94.140.14.14',
  '94.140.15.15',
]);

function normalizeIp(addr: string): string {
  return addr.replace(/\[|\]/g, '').trim();
}

export async function getDnsStatus(): Promise<DnsStatus> {
  const platform = process.platform;

  try {
    if (platform === 'darwin') {
      const { stdout } = await execFileAsync('scutil', ['--dns'], { encoding: 'utf8', timeout: 3000 });
      const lines = stdout.split('\n');
      for (const line of lines) {
        const m = line.match(/nameserver\s*\[\d+\]\s*:\s*(\S+)/i);
        if (m) {
          const ip = normalizeIp(m[1]);
          if (KNOWN_ENCRYPTED_DNS_IPS.has(ip) || ip === '127.0.0.1') {
            return { encryptedDns: 'enabled' };
          }
        }
      }
      return { encryptedDns: 'consider' };
    }

    if (platform === 'win32') {
      const { stdout } = await execFileAsync('powershell', [
        '-NoProfile',
        '-Command',
        "Get-DnsClientServerAddress -AddressFamily IPv4 | Where-Object { $_.ServerAddresses } | ForEach-Object { $_.ServerAddresses }",
      ], { encoding: 'utf8', timeout: 5000 });
      const ips = stdout.split(/\s+/).map((s) => s.trim()).filter(Boolean);
      for (const ip of ips) {
        if (KNOWN_ENCRYPTED_DNS_IPS.has(ip) || ip === '127.0.0.1') {
          return { encryptedDns: 'enabled' };
        }
      }
      return { encryptedDns: 'consider' };
    }

    if (platform === 'linux') {
      const resolvPath = '/etc/resolv.conf';
      if (fs.existsSync(resolvPath)) {
        const content = fs.readFileSync(resolvPath, 'utf8');
        const nameservers = content
          .split('\n')
          .filter((l) => l.startsWith('nameserver'))
          .map((l) => normalizeIp(l.replace(/^nameserver\s+/i, '')));
        for (const ip of nameservers) {
          if (KNOWN_ENCRYPTED_DNS_IPS.has(ip) || ip === '127.0.0.1') {
            return { encryptedDns: 'enabled' };
          }
        }
      }
      return { encryptedDns: 'consider' };
    }
  } catch {
    // Timeout or permission: do not assume enabled
  }

  return { encryptedDns: 'unknown' };
}
