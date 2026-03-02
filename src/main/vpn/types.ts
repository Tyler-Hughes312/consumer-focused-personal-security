/**
 * VPN types. VpnStatus is shared with renderer; re-export from shared.
 */
export type { VpnStatus } from '../../shared/types';

export interface VpnConnectOptions {
  profileName?: string;
}
