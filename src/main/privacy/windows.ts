/**
 * Windows camera and microphone visibility.
 * Optionally use audit/WMI to find processes with camera/mic; fallback: link to
 * Settings → Privacy → Camera/Microphone.
 */

import { execSync } from 'child_process';
import type { CamMicEntry, CamMicResult } from './types';

const POWERSHELL = 'powershell.exe';
const TIMEOUT_MS = 12000;

function runPowerShell(script: string): string {
  try {
    return execSync(
      `${POWERSHELL} -NoProfile -NonInteractive -Command "${script.replace(/"/g, '\\"')}"`,
      { encoding: 'utf-8', timeout: TIMEOUT_MS, windowsHide: true }
    );
  } catch {
    return '';
  }
}

export function getCamMic(): Promise<CamMicResult> {
  const camera: CamMicEntry[] = [];
  const microphone: CamMicEntry[] = [];
  try {
    // Try to list processes that might be using capture devices (optional; may need admin)
    const script = `
      Get-CimInstance -ClassName Win32_PnPEntity -ErrorAction SilentlyContinue |
        Where-Object { $_.PNPClass -eq 'Camera' -or $_.Name -match 'microphone|audio.*capture' } |
        Select-Object -ExpandProperty Name
    `;
    runPowerShell(script);
    // PnP lists device names, not app names; we can't easily map to processes without more APIs
    // So we rely on approximate and direct user to Settings
  } catch {
    // ignore
  }

  // Windows does not expose a simple API for "which app used camera last"; return approximate
  const approximate = true;
  return Promise.resolve({
    camera,
    microphone,
    approximate,
  });
}

export function openPrivacySettings(): void {
  try {
    // Settings → Privacy → Camera (opens the Camera privacy page)
    execSync('start ms-settings:privacy-webcam', { timeout: 3000, windowsHide: true });
  } catch {
    try {
      execSync('start ms-settings:privacy', { timeout: 3000, windowsHide: true });
    } catch {
      // ignore
    }
  }
}
