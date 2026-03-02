/**
 * Linux update status via package manager: apt, dnf, or pacman.
 * Counts upgradable packages and maps to UpdateStatus.
 */

import { execSync } from 'child_process';
import type { UpdateStatus } from '../../shared/types';

const TIMEOUT_MS = 20000;

function run(cmd: string, timeout = TIMEOUT_MS): string {
  try {
    return execSync(cmd, { encoding: 'utf-8', timeout, maxBuffer: 1024 * 1024, shell: '/bin/sh' });
  } catch {
    return '';
  }
}

function countAptUpgradable(): number {
  const out = run("apt list --upgradable 2>/dev/null | grep -c upgradable || true");
  const n = parseInt(out.trim(), 10);
  return Number.isNaN(n) ? 0 : n;
}

function countDnfUpgradable(): number {
  // dnf check-update exits 100 when updates available; use "|| true" so execSync doesn't throw
  const out = run('dnf check-update -q 2>/dev/null || true');
  if (!out.trim()) return 0;
  const lines = out.trim().split(/\r?\n/).filter(Boolean);
  return lines.length;
}

function countPacmanUpgradable(): number {
  const out = run('pacman -Qu 2>/dev/null');
  if (!out.trim()) return 0;
  const lines = out.trim().split(/\r?\n/).filter(Boolean);
  return lines.length;
}

export function getUpdateStatus(): Promise<UpdateStatus> {
  const now = new Date().toISOString();
  let count = 0;
  try {
    if (run('which apt-get').trim()) {
      count = countAptUpgradable();
    } else if (run('which dnf').trim()) {
      count = countDnfUpgradable();
    } else if (run('which pacman').trim()) {
      count = countPacmanUpgradable();
    } else {
      return Promise.resolve({
        upToDate: true,
        lastCheck: now,
        message: 'No supported package manager (apt, dnf, pacman) found',
      });
    }
    const upToDate = count === 0;
    let message: string | undefined;
    if (!upToDate) {
      message = count === 1 ? '1 update available' : `${count} updates available`;
    }
    return Promise.resolve({
      upToDate,
      pendingCount: count > 0 ? count : undefined,
      lastCheck: now,
      message,
    });
  } catch {
    return Promise.resolve({
      upToDate: true,
      lastCheck: now,
      message: 'Update check failed',
    });
  }
}

export function openUpdateSettings(): void {
  try {
    if (run('which software-properties-gtk').trim()) {
      run('software-properties-gtk 2>/dev/null &', 3000);
    } else if (run('which gnome-software').trim()) {
      run('gnome-software 2>/dev/null &', 3000);
    } else if (run('which pkexec').trim()) {
      run('pkexec software-properties-gtk 2>/dev/null &', 5000);
    } else {
      run('xdg-open file:///usr/share/applications/software-properties.desktop 2>/dev/null &', 3000);
    }
  } catch {
    // no-op
  }
}
