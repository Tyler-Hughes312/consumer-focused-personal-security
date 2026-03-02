/**
 * macOS camera and microphone visibility.
 * Uses `log show` with TCC subsystem to find recent Camera/Microphone access.
 * Fallback: approximate result and openPrivacySettings() opens System Settings → Privacy & Security.
 */

import { execSync } from 'child_process';
import type { CamMicEntry, CamMicResult } from './types';

const TIMEOUT_MS = 15000;
const MAX_LOGS_AGE_HOURS = 2; // TCC entries often only available for 1–2h in unified log

function run(cmd: string, timeout = TIMEOUT_MS): string {
  try {
    return execSync(cmd, { encoding: 'utf-8', timeout, maxBuffer: 1024 * 1024 });
  } catch {
    return '';
  }
}

export function getCamMic(): Promise<CamMicResult> {
  const camera: CamMicEntry[] = [];
  const microphone: CamMicEntry[] = [];

  try {
    // TCC (Transparency, Consent, and Control) logs; may be empty after 1–2h
    const predicate = 'subsystem == "com.apple.TCC"';
    const out = run(
      `log show --predicate '${predicate}' --last ${MAX_LOGS_AGE_HOURS}h 2>/dev/null`
    );

    const lines = out.split(/\r?\n/).filter(Boolean);
    const now = new Date().toISOString();

    for (const line of lines) {
      const isoDate = line.match(/^(\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(?:\.\d+)?)/);
      const at = isoDate ? toISO(isoDate[1]) : now;

      if (/kTCCServiceCamera|Camera|com\.apple\.avfoundation\.capture/i.test(line)) {
        const appName = parseAppName(line) ?? 'Unknown app';
        if (!camera.some((e) => e.appName === appName && e.at === at)) {
          camera.push({ appName, device: 'camera', at });
        }
      }
      if (/kTCCServiceMicrophone|Microphone|com\.apple\.avfoundation\.capture/i.test(line)) {
        const appName = parseAppName(line) ?? 'Unknown app';
        if (!microphone.some((e) => e.appName === appName && e.at === at)) {
          microphone.push({ appName, device: 'microphone', at });
        }
      }
    }

    // If we got nothing from logs, result is approximate — user should check System Settings
    const approximate = camera.length === 0 && microphone.length === 0;
    return Promise.resolve({
      camera,
      microphone,
      approximate,
    });
  } catch {
    return Promise.resolve({
      camera: [],
      microphone: [],
      approximate: true,
    });
  }
}

/** Normalize log timestamp to ISO string. */
function toISO(logDate: string): string {
  const d = new Date(logDate.replace(' ', 'T'));
  return Number.isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
}

/** Try to extract app or bundle name from TCC log line. */
function parseAppName(line: string): string | null {
  // client: <identifier> or "identifier" or process name
  const clientMatch = line.match(/client[:\s]+["']?([^"'\s,]+)["']?/i);
  if (clientMatch) return clientMatch[1].trim();
  const bundleMatch = line.match(/bundle[:\s]+["']?([^"'\s,]+)["']?/i);
  if (bundleMatch) return bundleMatch[1].trim();
  // Last resort: take a word that looks like an app (contains a dot, or known pattern)
  const tokenMatch = line.match(/([a-zA-Z0-9._-]+\.[a-zA-Z0-9._-]+)/);
  if (tokenMatch) return tokenMatch[1];
  return null;
}

export function openPrivacySettings(): void {
  try {
    // System Settings → Privacy & Security (macOS 13+); fallback opens Security pref pane
    run('open "x-apple.systempreferences:com.apple.preference.security?Privacy" 2>/dev/null', 3000);
  } catch {
    try {
      execSync('open "/System/Library/PreferencePanes/Security.prefPane"', { timeout: 3000 });
    } catch {
      // ignore
    }
  }
}
