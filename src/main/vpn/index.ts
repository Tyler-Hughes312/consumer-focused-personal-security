/**
 * VPN status and control — cross-platform.
 * Detection: Windows (Get-VpnConnection), macOS (scutil/ifconfig/networksetup), Linux (nmcli).
 * Connect/disconnect where supported; openSettings() opens OS VPN settings as fallback.
 */

import type { VpnStatus } from './types';

let impl: {
  getVpnStatus: () => Promise<VpnStatus>;
  connectVpn: (profileName?: string) => Promise<void>;
  disconnectVpn: () => Promise<void>;
  openVpnSettings: () => void;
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
      getVpnStatus: () => Promise.resolve({ connected: false }),
      connectVpn: () => Promise.reject(new Error('VPN not supported on this platform')),
      disconnectVpn: () => Promise.reject(new Error('VPN not supported on this platform')),
      openVpnSettings: () => {},
    };
}

export type { VpnStatus, VpnConnectOptions } from './types';

export function getVpnStatus(): Promise<VpnStatus> {
  return impl.getVpnStatus();
}

export function connectVpn(profileName?: string): Promise<void> {
  return impl.connectVpn(profileName);
}

export function disconnectVpn(): Promise<void> {
  return impl.disconnectVpn();
}

export function openVpnSettings(): void {
  impl.openVpnSettings();
}
