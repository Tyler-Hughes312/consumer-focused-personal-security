/// <reference types="vite/client" />

import type {
  AppSettings,
  SecurityState,
  ConnectionEntry,
  LinkCheckResult,
  WifiStatus,
  VpnStatus,
  CamMicEntry,
  UpdateStatus,
  BreachCheckResult,
  DnsGuidance,
  DnsStatus,
} from '@shared/types';

interface ElectronAPI {
  security: {
    getState: () => Promise<SecurityState>;
    setSetting: (key: string, value: unknown) => Promise<void>;
    onEvent: (callback: (event: string, payload: unknown) => void) => () => void;
  };
  settings: {
    load: () => Promise<AppSettings>;
    save: (settings: Partial<AppSettings>) => Promise<void>;
  };
  connections: { list: () => Promise<ConnectionEntry[]> };
  vpn: {
    getStatus: () => Promise<VpnStatus>;
    connect: (profileName?: string) => Promise<void>;
    disconnect: () => Promise<void>;
    openSettings: () => Promise<void>;
  };
  link: { check: (url: string) => Promise<LinkCheckResult> };
  wifi: { getStatus: () => Promise<WifiStatus> };
  dns: { getGuidance: () => Promise<DnsGuidance>; getStatus: () => Promise<DnsStatus> };
  privacy: { getCamMic: () => Promise<{ camera: CamMicEntry[]; microphone: CamMicEntry[] }> };
  updates: { getStatus: () => Promise<UpdateStatus> };
  passwords: { checkBreach: (email: string) => Promise<BreachCheckResult> };
}

declare global {
  interface Window {
    electronAPI?: ElectronAPI;
  }
}

export {};
