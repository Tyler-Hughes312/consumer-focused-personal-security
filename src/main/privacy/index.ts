/**
 * Camera and microphone access visibility — cross-platform.
 * macOS: log show predicates; Windows: audit/process handles or Settings link;
 * Linux: v4l2/PulseAudio/PipeWire or system permission UI.
 * Exposes getCamMic() for IPC; optionally notifies on new access where OS supports it.
 */

import type { CamMicResult } from './types';

const MAX_ENTRIES = 50;

let impl: {
  getCamMic: () => Promise<CamMicResult>;
  openPrivacySettings?: () => void;
};

switch (process.platform) {
  case 'win32':
    impl = require('./windows');
    break;
  case 'darwin':
    impl = require('./darwin');
    break;
  case 'linux':
    impl = require('./linux');
    break;
  default:
    impl = {
      getCamMic: () =>
        Promise.resolve({
          camera: [],
          microphone: [],
          approximate: true,
        }),
    };
}

export type { CamMicResult, CamMicEntry } from './types';

export function getCamMic(): Promise<CamMicResult> {
  return impl.getCamMic().then(normalizeResult);
}

export function openPrivacySettings(): void {
  impl.openPrivacySettings?.();
}

/** Limit entries and filter by age; ensure at is set. */
function normalizeResult(result: CamMicResult): CamMicResult {
  const trim = (entries: typeof result.camera) =>
    entries
      .filter((e) => e.appName && e.device && e.at)
      .slice(0, MAX_ENTRIES);
  return {
    camera: trim(result.camera),
    microphone: trim(result.microphone),
    approximate: result.approximate,
  };
}
