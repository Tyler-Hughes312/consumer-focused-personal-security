/**
 * OS update status — cross-platform.
 * Detection: Windows (Windows Update API), macOS (softwareupdate -l), Linux (apt/dnf/pacman).
 * getUpdateStatus() returns UpdateStatus; openUpdateSettings() opens OS update UI.
 */

import type { UpdateStatus } from '../../shared/types';

let impl: {
  getUpdateStatus: () => Promise<UpdateStatus>;
  openUpdateSettings: () => void;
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
      getUpdateStatus: () =>
        Promise.resolve({
          upToDate: true,
          lastCheck: new Date().toISOString(),
          message: 'Update check not supported on this platform',
        }),
      openUpdateSettings: () => {},
    };
}

export type { UpdateStatus } from '../../shared/types';

export function getUpdateStatus(): Promise<UpdateStatus> {
  return impl.getUpdateStatus();
}

export function openUpdateSettings(): void {
  impl.openUpdateSettings();
}
