/**
 * Linux camera and microphone visibility.
 * Tries v4l2 (video) and PulseAudio/PipeWire to list active use; otherwise approximate
 * with link to system permission UI.
 */

import { execSync, spawn } from 'child_process';
import type { CamMicEntry, CamMicResult } from './types';

const TIMEOUT_MS = 8000;

function run(cmd: string, timeout = TIMEOUT_MS): string {
  try {
    return execSync(cmd, { encoding: 'utf-8', timeout, maxBuffer: 256 * 1024 });
  } catch {
    return '';
  }
}

export function getCamMic(): Promise<CamMicResult> {
  const camera: CamMicEntry[] = [];
  const microphone: CamMicEntry[] = [];
  const now = new Date().toISOString();

  try {
    // Video (v4l2): list processes using video devices (e.g. /dev/video0)
    const fuser = run('fuser /dev/video* 2>/dev/null');
    const videoPids = (fuser.match(/\d+/g) ?? []) as string[];
    for (const pid of videoPids) {
      const name = processNameForPid(pid);
      if (name && !camera.some((e) => e.appName === name)) {
        camera.push({ appName: name, device: 'camera', at: now });
      }
    }

    // PulseAudio: list sink inputs (playback) and source outputs (recording)
    const hasPulse = run('which pactl').trim();
    if (hasPulse) {
      const sourceList = run('pactl list source outputs short 2>/dev/null');
      const lines = sourceList.split(/\r?\n/).filter(Boolean);
      for (const line of lines) {
        const pidMatch = line.match(/\s+(\d+)\s*$/);
        if (pidMatch) {
          const name = processNameForPid(pidMatch[1]);
          if (name && !microphone.some((e) => e.appName === name)) {
            microphone.push({ appName: name, device: 'microphone', at: now });
          }
        }
      }
    }

    // PipeWire: alternative when pactl is pw-cli or pipewire-pulse
    if (microphone.length === 0 && run('which pw-cli').trim()) {
      const pwCli = run('pw-cli info all 2>/dev/null');
      if (/PipeWire.*node\.name.*Capture/i.test(pwCli)) {
        const pidMatch = pwCli.match(/object\.id.*?\b(\d+)\b.*?process\.pid.*?(\d+)/s);
        if (pidMatch) {
          const name = processNameForPid(pidMatch[2]);
          if (name) microphone.push({ appName: name, device: 'microphone', at: now });
        }
      }
    }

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

function processNameForPid(pid: string): string | null {
  try {
    const cmd = run(`cat /proc/${pid}/comm 2>/dev/null`).trim();
    if (cmd) return cmd;
    const cmdline = run(`cat /proc/${pid}/cmdline 2>/dev/null`).replace(/\0/g, ' ').trim();
    const first = cmdline.split(/\s+/)[0];
    if (first) return first.split('/').pop() ?? first;
  } catch {
    // ignore
  }
  return null;
}

export function openPrivacySettings(): void {
  try {
    const candidates = [
      ['gnome-control-center', 'privacy'],
      ['gnome-control-center'],
      ['systemsettings5'],
      ['xfce4-settings-manager'],
    ];
    for (const [bin, ...args] of candidates) {
      if (run(`which ${bin}`).trim()) {
        const child = spawn(bin, args, { detached: true, stdio: 'ignore' });
        child.unref();
        break;
      }
    }
  } catch {
    // ignore
  }
}
