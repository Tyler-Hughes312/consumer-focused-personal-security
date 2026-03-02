/**
 * macOS update status via softwareupdate -l.
 * upToDate when no available updates; pendingCount from list.
 */

import { execSync } from 'child_process';
import type { UpdateStatus } from '../../shared/types';

const TIMEOUT_MS = 15000;

function run(cmd: string, timeout = TIMEOUT_MS): string {
  try {
    return execSync(cmd, { encoding: 'utf-8', timeout, maxBuffer: 512 * 1024 });
  } catch {
    return '';
  }
}

export function getUpdateStatus(): Promise<UpdateStatus> {
  const now = new Date().toISOString();
  try {
    const out = run('softwareupdate -l 2>&1', TIMEOUT_MS);
    if (!out) {
      return Promise.resolve({
        upToDate: true,
        lastCheck: now,
        message: 'Unable to list updates',
      });
    }
    // Lines starting with "* " indicate an available update (e.g. "* Label: ProVideoFormats-2.2.7 ...")
    const starLines = out.split(/\r?\n/).filter((line) => /^\s*\*\s+/.test(line));
    const count = starLines.length;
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
    execSync('open "x-apple.systempreferences:com.apple.preference.softwareupdate"', {
      encoding: 'utf-8',
      timeout: 3000,
    });
  } catch {
    execSync('open "/System/Library/PreferencePanes/SoftwareUpdate.prefPane"', {
      encoding: 'utf-8',
      timeout: 3000,
    });
  }
}
