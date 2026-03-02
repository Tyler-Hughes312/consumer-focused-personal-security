/**
 * Wi‑Fi status — cross-platform.
 * Detection: Windows (netsh wlan), macOS (system_profiler/networksetup), Linux (nmcli/iwconfig).
 * When the machine is not on Wi‑Fi (e.g. Ethernet only or no wireless interface), getWifiStatus()
 * returns { security: 'unknown' } with no ssid; the UI can show "Not on Wi‑Fi" or similar.
 */

import type { WifiStatus } from '../../shared/types';

let impl: { getWifiStatus: () => Promise<WifiStatus> };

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
      getWifiStatus: () => Promise.resolve({ security: 'unknown' as const }),
    };
}

export type { WifiStatus } from './types';

export function getWifiStatus(): Promise<WifiStatus> {
  return impl.getWifiStatus();
}
