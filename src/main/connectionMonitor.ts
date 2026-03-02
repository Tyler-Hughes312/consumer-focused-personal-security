/**
 * Connection monitor: lists active network connections per process and marks
 * external (internet) vs local/private IPs. Used by the main process and
 * exposed to the renderer via IPC.
 *
 * Admin/elevation notes:
 * - Windows: Get-NetTCPConnection works for current user; full process names
 *   for all users may require running as Administrator.
 * - macOS: lsof -i may require Full Disk Access for some process names.
 * - Linux: ss -tunap and /proc require no elevation; all connection data is readable.
 */

import { execFile } from 'child_process';
import { promisify } from 'util';
import { EventEmitter } from 'events';
import type { ConnectionEntry } from '../shared/types';

const execFileAsync = promisify(execFile);

/** Private/local IP ranges: not considered "external". */
const PRIVATE_IPV4_RANGES = [
  { start: 0x0a000000, end: 0x0affffff },       // 10.0.0.0/8
  { start: 0xac100000, end: 0xac1fffff },       // 172.16.0.0/12
  { start: 0xc0a80000, end: 0xc0a8ffff },      // 192.168.0.0/16
  { start: 0x7f000000, end: 0x7fffffff },       // 127.0.0.0/8 (loopback)
  { start: 0xa9fe0000, end: 0xa9feffff },       // 169.254.0.0/16 (link-local)
];

/**
 * Returns true if the given IP string is "external" (not private/local).
 * Private: 10.x, 172.16-31.x, 192.168.x, 127.x, 169.254.x (link-local), ::1.
 */
export function isExternalIp(ip: string): boolean {
  const trimmed = ip.trim().toLowerCase();
  if (!trimmed || trimmed === '*' || trimmed === '0.0.0.0') return false;

  // IPv6 loopback
  if (trimmed === '::1' || trimmed === '::') return false;
  // IPv6 link-local starts with fe80:
  if (trimmed.startsWith('fe80:')) return false;
  // IPv6 unique local (fc00::/7)
  if (/^f[cd][0-9a-f]:/i.test(trimmed)) return false;

  // IPv4
  const ipv4Match = trimmed.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const a = (parseInt(ipv4Match[1], 10) << 24) >>> 0;
    const b = (parseInt(ipv4Match[2], 10) << 16) >>> 0;
    const c = (parseInt(ipv4Match[3], 10) << 8) >>> 0;
    const d = parseInt(ipv4Match[4], 10) >>> 0;
    const addr = (a + b + c + d) >>> 0;
    for (const r of PRIVATE_IPV4_RANGES) {
      if (addr >= r.start && addr <= r.end) return false;
    }
    return true;
  }

  // IPv6: treat as external if not loopback/link-local/ULA (handled above)
  if (trimmed.includes(':')) return true;

  return false;
}

function normalizeEntry(
  processName: string,
  remoteAddress: string,
  remotePort: number,
  protocol: string,
  state: string
): ConnectionEntry {
  return {
    processName: processName || 'unknown',
    remoteAddress,
    remotePort,
    protocol,
    state,
    timestamp: new Date().toISOString(),
    isExternal: isExternalIp(remoteAddress),
  };
}

/** Windows: Get-NetTCPConnection + process names. */
async function getConnectionsWindows(): Promise<ConnectionEntry[]> {
  const script = `
Get-NetTCPConnection -State Established,Listen,TimeWait,CloseWait -ErrorAction SilentlyContinue |
  Where-Object { $_.RemoteAddress -and $_.RemoteAddress -ne '0.0.0.0' } |
  ForEach-Object {
    $proc = Get-Process -Id $_.OwningProcess -ErrorAction SilentlyContinue
    $name = if ($proc) { $proc.ProcessName } else { 'unknown' }
    [PSCustomObject]@{
      Process = $name
      RemoteAddress = $_.RemoteAddress
      RemotePort = $_.RemotePort
      State = $_.State.ToString()
    }
  } | ConvertTo-Json -Compress
`;
  try {
    const { stdout } = await execFileAsync(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', script],
      { timeout: 15000, maxBuffer: 4 * 1024 * 1024 }
    );
    const raw = stdout.trim();
    if (!raw) return [];
    const arr = raw.startsWith('[') ? JSON.parse(raw) : [JSON.parse(raw)];
    return arr
      .filter((r: { RemoteAddress?: string }) => r.RemoteAddress)
      .map((r: { Process?: string; RemoteAddress?: string; RemotePort?: number; State?: string }) =>
        normalizeEntry(
          r.Process ?? 'unknown',
          String(r.RemoteAddress ?? ''),
          Number(r.RemotePort) || 0,
          'tcp',
          String(r.State ?? 'Unknown')
        )
      );
  } catch (e) {
    console.error('[connectionMonitor] Windows error:', e);
    return [];
  }
}

/** macOS: lsof -i -P -n -F pcn (p=pid, c=command, n=network name). */
async function getConnectionsDarwin(): Promise<ConnectionEntry[]> {
  try {
    const { stdout } = await execFileAsync('lsof', ['-i', '-P', '-n', '-F', 'pcn'], {
      timeout: 10000,
      maxBuffer: 2 * 1024 * 1024,
    });
    const lines = stdout.split('\n');
    const entries: ConnectionEntry[] = [];
    let comm = 'unknown';

    for (const line of lines) {
      if (line.startsWith('c')) {
        comm = line.slice(1).trim() || 'unknown';
      } else if (line.startsWith('n')) {
        const name = line.slice(1);
        // n format: "127.0.0.1:12345->1.2.3.4:443" (remote after ->) or "1.2.3.4:443"
        const match = name.match(/(?:->)([\d.a-f:]+):(\d+)$/i) || name.match(/^([\d.a-f:]+):(\d+)$/i);
        if (match) {
          const remoteAddress = match[1];
          const remotePort = parseInt(match[2], 10);
          if (remoteAddress !== '0.0.0.0' && remoteAddress !== '*') {
            entries.push(
              normalizeEntry(comm, remoteAddress, remotePort, 'tcp', 'ESTABLISHED')
            );
          }
        }
      }
    }
    return entries;
  } catch (e) {
    console.error('[connectionMonitor] macOS error:', e);
    return [];
  }
}

/** Linux: ss -tunap (preferred) or fallback to /proc/net/tcp + udp */
async function getConnectionsLinux(): Promise<ConnectionEntry[]> {
  try {
    const { stdout } = await execFileAsync('ss', ['-tunap'], { timeout: 10000, maxBuffer: 2 * 1024 * 1024 });
    const entries: ConnectionEntry[] = [];
    const lines = stdout.split('\n').slice(1);
    for (const line of lines) {
      const procMatch = line.match(/users:\(\(("([^"]*)"[^)]*)?,pid=(\d+)/);
      const addrMatch = line.match(/([\d.a-f:]+):(\d+)\s+([\d.a-f:]+):(\d+)/i);
      if (!addrMatch) continue;
      const remoteAddress = addrMatch[3];
      const remotePort = parseInt(addrMatch[4], 10);
      const processName = procMatch ? (procMatch[2] || `pid ${procMatch[3]}`) : 'unknown';
      const state = line.includes('ESTAB') ? 'ESTABLISHED' : line.includes('LISTEN') ? 'LISTEN' : 'UNKNOWN';
      const protocol = line.trimStart().startsWith('udp') ? 'udp' : 'tcp';
      entries.push(normalizeEntry(processName, remoteAddress, remotePort, protocol, state));
    }
    return entries;
  } catch (e) {
    console.error('[connectionMonitor] Linux ss failed, trying /proc:', e);
    return getConnectionsLinuxProc();
  }
}

/** Linux fallback: /proc/net/tcp and /proc/net/udp, map inode -> pid -> comm */
async function getConnectionsLinuxProc(): Promise<ConnectionEntry[]> {
  const fs = await import('fs/promises');
  const path = await import('path');

  const parseProcNet = async (file: string, _protocol: string): Promise<Array<{ remoteAddr: string; remotePort: number; inode: string }>> => {
    const raw = await fs.readFile(file, 'utf8').catch(() => '');
    const lines = raw.split('\n').slice(1);
    const result: Array<{ remoteAddr: string; remotePort: number; inode: string }> = [];
    for (const line of lines) {
      const parts = line.trim().split(/\s+/);
      if (parts.length < 10) continue;
      const rem = parts[2];
      const inode = parts[9];
      if (rem === '0' || inode === '0') continue;
      const [, remIpHex, remPortHex] = rem.match(/^([0-9A-Fa-f]+):([0-9A-Fa-f]+)$/) || [];
      if (!remIpHex) continue;
      const remotePort = parseInt(remPortHex, 16);
      const a = parseInt(remIpHex.slice(6, 8), 16);
      const b = parseInt(remIpHex.slice(4, 6), 16);
      const c = parseInt(remIpHex.slice(2, 4), 16);
      const d = parseInt(remIpHex.slice(0, 2), 16);
      const remoteAddr = `${d}.${c}.${b}.${a}`;
      result.push({ remoteAddr, remotePort, inode });
    }
    return result;
  };

  const inodeToPid = async (inode: string): Promise<number | null> => {
    try {
      const dirs = await fs.readdir('/proc');
      for (const name of dirs) {
        if (!/^\d+$/.test(name)) continue;
        const fdPath = path.join('/proc', name, 'fd');
        const fds = await fs.readdir(fdPath).catch(() => []);
        for (const fd of fds) {
          const link = await fs.readlink(path.join(fdPath, fd)).catch(() => '');
          if (link.includes(`socket:[${inode}]`)) return parseInt(name, 10);
        }
      }
    } catch (_) {}
    return null;
  };

  const pidToComm = async (pid: number): Promise<string> => {
    try {
      const comm = await fs.readFile(`/proc/${pid}/comm`, 'utf8');
      return comm.replace(/\n$/, '') || `pid ${pid}`;
    } catch {
      return `pid ${pid}`;
    }
  };

  const tcp = await parseProcNet('/proc/net/tcp', 'tcp');
  const udp = await parseProcNet('/proc/net/udp', 'udp');
  const entries: ConnectionEntry[] = [];

  for (const { remoteAddr, remotePort, inode } of [...tcp, ...udp]) {
    const pid = await inodeToPid(inode);
    const processName = pid !== null ? await pidToComm(pid) : 'unknown';
    entries.push(
      normalizeEntry(processName, remoteAddr, remotePort, tcp.some((x) => x.inode === inode) ? 'tcp' : 'udp', 'UNKNOWN')
    );
  }
  return entries;
}

/** Get current connections for the current platform. */
export async function getConnections(): Promise<ConnectionEntry[]> {
  const platform = process.platform;
  if (platform === 'win32') return getConnectionsWindows();
  if (platform === 'darwin') return getConnectionsDarwin();
  if (platform === 'linux') return getConnectionsLinux();
  return [];
}

/** Stable key for session stats: process + remote + port + protocol. */
function connectionKey(c: ConnectionEntry): string {
  return `${c.processName}|${c.remoteAddress}|${c.remotePort}|${c.protocol}`;
}

const POLL_INTERVAL_MS = 8000;
let pollTimer: ReturnType<typeof setInterval> | null = null;
const emitter = new EventEmitter();
emitter.setMaxListeners(20);

/** Session-scoped stats: first/last seen and number of polls this connection was present. */
const sessionStatsMap = new Map<string, { firstSeen: Date; lastSeen: Date; pollCount: number }>();

function enrichWithSessionStats(entries: ConnectionEntry[]): ConnectionEntry[] {
  const now = new Date();
  for (const c of entries) {
    const key = connectionKey(c);
    const existing = sessionStatsMap.get(key);
    if (existing) {
      existing.lastSeen = now;
      existing.pollCount += 1;
    } else {
      sessionStatsMap.set(key, { firstSeen: now, lastSeen: now, pollCount: 1 });
    }
    const stats = sessionStatsMap.get(key)!;
    c.sessionStats = {
      firstSeen: stats.firstSeen.toISOString(),
      lastSeen: stats.lastSeen.toISOString(),
      pollCount: stats.pollCount,
    };
  }
  return entries;
}

/** Emitted with (ConnectionEntry[]) when the list has been refreshed. */
export function onConnectionsUpdated(callback: (connections: ConnectionEntry[]) => void): () => void {
  emitter.on('connections-updated', callback);
  return () => emitter.removeListener('connections-updated', callback);
}

/** Start polling getConnections() and emitting 'connections-updated'. */
export function startConnectionPolling(): void {
  if (pollTimer) return;
  const poll = async () => {
    try {
      const list = await getConnections();
      const enriched = enrichWithSessionStats(list);
      emitter.emit('connections-updated', enriched);
    } catch (e) {
      console.error('[connectionMonitor] poll error:', e);
    }
  };
  poll();
  pollTimer = setInterval(poll, POLL_INTERVAL_MS);
}

/** Stop the polling loop. */
export function stopConnectionPolling(): void {
  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
}
