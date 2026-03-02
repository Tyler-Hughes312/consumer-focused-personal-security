/**
 * Windows update status via Windows Update API (read-only, no admin required).
 * Uses Microsoft.Update.Session COM to search for pending updates.
 */

import { execSync } from 'child_process';
import type { UpdateStatus } from '../../shared/types';

const POWERSHELL = 'powershell.exe';
const TIMEOUT_MS = 25000;

function runPowerShell(script: string): string {
  try {
    return execSync(
      `${POWERSHELL} -NoProfile -NonInteractive -Command "${script.replace(/"/g, '\\"')}"`,
      { encoding: 'utf-8', timeout: TIMEOUT_MS, windowsHide: true, maxBuffer: 1024 * 1024 }
    );
  } catch {
    return '';
  }
}

export function getUpdateStatus(): Promise<UpdateStatus> {
  const now = new Date().toISOString();
  const script = `
    try {
      $UpdateSession = New-Object -ComObject Microsoft.Update.Session
      $UpdateSearcher = $UpdateSession.CreateUpdateSearcher()
      $SearchResult = $UpdateSearcher.Search("IsInstalled=0 and IsHidden=0")
      $count = $SearchResult.Updates.Count
      Write-Output $count
    } catch {
      Write-Output -1
    }
  `;
  try {
    const out = runPowerShell(script).trim();
    const count = parseInt(out, 10);
    if (Number.isNaN(count) || count < 0) {
      return Promise.resolve({
        upToDate: true,
        lastCheck: now,
        message: 'Unable to check for updates',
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
    execSync('cmd /c start ms-settings:windowsupdate', { windowsHide: true, timeout: 3000 });
  } catch {
    // no-op
  }
}
