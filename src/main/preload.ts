import { contextBridge, ipcRenderer } from 'electron';
import type { AppSettings, SecurityState, LinkCheckResult, WifiStatus, VpnStatus, CamMicEntry, UpdateStatus, BreachCheckResult, ConnectionEntry, SslCheckResult, DnsGuidance, DnsStatus } from '../shared/types';

const api = {
  // Security state and settings
  security: {
    getState: (): Promise<SecurityState> => ipcRenderer.invoke('security:getState'),
    setSetting: (key: string, value: unknown): Promise<void> => ipcRenderer.invoke('security:setSetting', key, value),
    onEvent: (callback: (event: string, payload: unknown) => void) => {
      const handler = (_: Electron.IpcRendererEvent, event: string, payload: unknown) => callback(event, payload);
      ipcRenderer.on('security:onEvent', handler);
      return () => ipcRenderer.removeListener('security:onEvent', handler);
    },
  },
  connections: {
    list: (): Promise<ConnectionEntry[]> => ipcRenderer.invoke('connections:list'),
  },
  settings: {
    load: (): Promise<AppSettings> => ipcRenderer.invoke('settings:load'),
    save: (settings: Partial<AppSettings>): Promise<void> => ipcRenderer.invoke('settings:save', settings),
    isE2EEEnabled: (): Promise<boolean> => ipcRenderer.invoke('settings:isE2EEEnabled'),
  },
  // Stubs for other agents to implement
  link: {
    check: (url: string): Promise<LinkCheckResult> => ipcRenderer.invoke('link:check', url),
  },
  wifi: {
    getStatus: (): Promise<WifiStatus> => ipcRenderer.invoke('wifi:getStatus'),
  },
  dns: {
    getGuidance: (): Promise<DnsGuidance> => ipcRenderer.invoke('dns:getGuidance'),
    getStatus: (): Promise<DnsStatus> => ipcRenderer.invoke('dns:getStatus'),
  },
  privacy: {
    getCamMic: (): Promise<{ camera: CamMicEntry[]; microphone: CamMicEntry[]; approximate?: boolean }> =>
      ipcRenderer.invoke('privacy:getCamMic'),
    openSettings: (): Promise<void> => ipcRenderer.invoke('privacy:openSettings'),
  },
  updates: {
    getStatus: (): Promise<UpdateStatus> => ipcRenderer.invoke('updates:getStatus'),
    openSettings: (): Promise<void> => ipcRenderer.invoke('updates:openSettings'),
  },
  passwords: {
    checkBreach: (email: string): Promise<BreachCheckResult> => ipcRenderer.invoke('passwords:checkBreach', email),
  },
  vpn: {
    getStatus: (): Promise<VpnStatus> => ipcRenderer.invoke('vpn:getStatus'),
    refresh: (): Promise<VpnStatus> => ipcRenderer.invoke('vpn:refresh'),
    connect: (profileName?: string): Promise<void> => ipcRenderer.invoke('vpn:connect', profileName),
    disconnect: (): Promise<void> => ipcRenderer.invoke('vpn:disconnect'),
    openSettings: (): Promise<void> => ipcRenderer.invoke('vpn:openSettings'),
  },
  https: {
    checkSsl: (host: string): Promise<SslCheckResult> => ipcRenderer.invoke('https:checkSsl', host),
  },
};

contextBridge.exposeInMainWorld('electronAPI', api);

export type PreloadAPI = typeof api;
