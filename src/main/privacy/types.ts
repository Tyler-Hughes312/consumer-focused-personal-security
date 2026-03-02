/**
 * Camera and microphone visibility — shared result type for IPC.
 */

import type { CamMicEntry } from '../../shared/types';

export type { CamMicEntry };

/** Result of getCamMic(); may be approximate on some platforms. */
export interface CamMicResult {
  camera: CamMicEntry[];
  microphone: CamMicEntry[];
  /** When true, UI should show "approximate" or "see system settings for full list." */
  approximate?: boolean;
}
