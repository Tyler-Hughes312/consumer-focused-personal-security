import { ipcMain } from 'electron';
import { loadSettings, saveSettings, isE2EEEnabled } from './store';
import type { SecurityState, AppSettings, VpnStatus, WifiStatus, UpdateStatus } from '../shared/types';
import * as connectionMonitor from './connectionMonitor';
import * as vpn from './vpn';
import * as wifi from './wifi';
import * as dns from './dns';
import * as updates from './updates';
import { applyEnforcement, checkSsl } from './https';
import * as linkCheck from './linkCheck';
import { checkBreach } from './passwords/breachCheck';
import * as privacy from './privacy';

/** In-memory security state; other agents will update this. */
let currentSecurityState: SecurityState = {
  connections: [],
  vpn: { connected: false },
  httpsEnforced: false,
};

export function getCurrentSecurityState(): SecurityState {
  return currentSecurityState;
}

export function setCurrentSecurityState(state: Partial<SecurityState>): void {
  currentSecurityState = { ...currentSecurityState, ...state };
}

export function registerIpcHandlers(sendToRenderer: (channel: string, ...args: unknown[]) => void): void {
  // Security state and settings
  ipcMain.handle('security:getState', () => Promise.resolve(currentSecurityState));

  // Connection monitor: list and subscribe to updates; only push to renderer when list changed to avoid UI jank
  ipcMain.handle('connections:list', () => Promise.resolve(currentSecurityState.connections));
  let lastConnectionsLength = 0;
  let lastConnectionsFingerprint = '';
  connectionMonitor.onConnectionsUpdated((connections) => {
    setCurrentSecurityState({ connections });
    const len = connections.length;
    const fingerprint = len > 0 ? `${len}-${connections[0]?.remoteAddress ?? ''}-${connections[0]?.remotePort ?? ''}-${connections[len - 1]?.remoteAddress ?? ''}` : '0';
    if (len !== lastConnectionsLength || fingerprint !== lastConnectionsFingerprint) {
      lastConnectionsLength = len;
      lastConnectionsFingerprint = fingerprint;
      sendToRenderer('security:onEvent', 'connections-updated', connections);
    }
  });

  ipcMain.handle('security:setSetting', async (_, key: string, value: unknown) => {
    const settings = loadSettings();
    const path = key.split('.');
    let obj: Record<string, unknown> = settings as unknown as Record<string, unknown>;
    for (let i = 0; i < path.length - 1; i++) {
      const k = path[i];
      if (!(k in obj)) obj[k] = {};
      obj = obj[k] as Record<string, unknown>;
    }
    obj[path[path.length - 1]] = value;
    saveSettings(settings);
    // When HTTPS enforce is toggled, start or stop the proxy
    if (key === 'https.enforce' || key.startsWith('https.')) {
      const send = getSendToRenderer();
      if (send) {
        applyEnforcement(loadSettings(), (type, payload) => send('security:onEvent', type, payload));
      }
    }
  });

  ipcMain.handle('https:checkSsl', async (_, host: string) => {
    return checkSsl(host);
  });

  ipcMain.handle('settings:load', () => Promise.resolve(loadSettings()));
  ipcMain.handle('settings:isE2EEEnabled', () => Promise.resolve(isE2EEEnabled()));
  ipcMain.handle('settings:save', async (_, settings: Partial<AppSettings>) => {
    saveSettings(settings);
    if (settings.https !== undefined) {
      const send = getSendToRenderer();
      if (send) applyEnforcement(loadSettings(), (type, payload) => send('security:onEvent', type, payload));
    }
  });

  // Link safety: check URL (heuristics only; no data sent off-device)
  ipcMain.handle('link:check', async (_, url: string) => linkCheck.checkLink(url));

  ipcMain.handle('wifi:getStatus', () => wifi.getWifiStatus());

  ipcMain.handle('dns:getGuidance', async () => {
    const settings = loadSettings();
    if (!settings.dns.showGuidance) {
      return { steps: [], links: [] };
    }
    return dns.getGuidance(settings.dns.blockAdsTrackers);
  });

  ipcMain.handle('dns:getStatus', async () => {
    return dns.getDnsStatus();
  });

  ipcMain.handle('privacy:getCamMic', async () => privacy.getCamMic());
  ipcMain.handle('privacy:openSettings', () => {
    privacy.openPrivacySettings();
  });

  // Optional: poll for new camera/mic access and emit privacy:camMicUsed when settings allow
  const PRIVACY_POLL_MS = 30_000;
  let lastCamMicSnapshot: { camera: { appName: string; at: string }[]; microphone: { appName: string; at: string }[] } = { camera: [], microphone: [] };
  setInterval(async () => {
    try {
      const settings = loadSettings();
      if (!settings.privacy.camMicAlerts) return;
      const result = await privacy.getCamMic();
      const key = (e: { appName: string; at: string }) => `${e.appName}:${e.at}`;
      const prev = new Set([...lastCamMicSnapshot.camera.map(key), ...lastCamMicSnapshot.microphone.map(key)]);
      for (const e of result.camera) {
        if (!prev.has(key(e))) sendToRenderer('security:onEvent', 'privacy:camMicUsed', { entry: e });
      }
      for (const e of result.microphone) {
        if (!prev.has(key(e))) sendToRenderer('security:onEvent', 'privacy:camMicUsed', { entry: e });
      }
      lastCamMicSnapshot = { camera: result.camera, microphone: result.microphone };
    } catch {
      // ignore
    }
  }, PRIVACY_POLL_MS);
  privacy.getCamMic().then((r) => {
    lastCamMicSnapshot = { camera: r.camera, microphone: r.microphone };
  });

  ipcMain.handle('updates:getStatus', () => updates.getUpdateStatus());
  ipcMain.handle('updates:openSettings', () => {
    updates.openUpdateSettings();
  });

  // Poll update status per updates.checkFrequencyHours; emit updates-status-changed when changed
  let lastUpdateStatus: UpdateStatus | null = null;
  function pollUpdateStatus(): void {
    updates.getUpdateStatus().then((status) => {
      const changed =
        !lastUpdateStatus ||
        lastUpdateStatus.upToDate !== status.upToDate ||
        (lastUpdateStatus.pendingCount ?? 0) !== (status.pendingCount ?? 0);
      if (changed) {
        lastUpdateStatus = status;
        setCurrentSecurityState({ updateStatus: status });
        sendToRenderer('security:onEvent', 'updates-status-changed', status);
      }
    }).catch(() => { /* ignore */ });
  }
  const updatesCheckIntervalMs = Math.max(60 * 60 * 1000, (loadSettings().updates?.checkFrequencyHours ?? 24) * 60 * 60 * 1000);
  setInterval(pollUpdateStatus, updatesCheckIntervalMs);
  pollUpdateStatus();

  ipcMain.handle('passwords:checkBreach', async (_, email: string) => {
    const settings = loadSettings();
    if (!settings.passwords.breachCheckEnabled) {
      return {
        checked: false,
        message: 'Breach check is disabled. Enable it in Settings → Passwords to check.',
      };
    }
    return checkBreach(email);
  });

  // VPN — status, connect/disconnect, open settings; poll and emit vpn-status-changed
  ipcMain.handle('vpn:getStatus', () => vpn.getVpnStatus());

  ipcMain.handle('vpn:connect', async (_, profileName?: string) => {
    await vpn.connectVpn(profileName);
    const status = await vpn.getVpnStatus();
    setCurrentSecurityState({ vpn: status });
    sendToRenderer('security:onEvent', 'vpn-status-changed', status);
  });

  ipcMain.handle('vpn:disconnect', async () => {
    await vpn.disconnectVpn();
    const status = await vpn.getVpnStatus();
    setCurrentSecurityState({ vpn: status });
    sendToRenderer('security:onEvent', 'vpn-status-changed', status);
  });

  ipcMain.handle('vpn:openSettings', () => {
    vpn.openVpnSettings();
  });

  ipcMain.handle('vpn:refresh', async () => {
    const status = await vpn.getVpnStatus();
    lastVpnStatus = status;
    setCurrentSecurityState({ vpn: status });
    sendToRenderer('security:onEvent', 'vpn-status-changed', status);
    return status;
  });

  // Poll VPN status every 5s so status updates soon after connect/disconnect
  const VPN_POLL_INTERVAL_MS = 5_000;
  let lastVpnStatus: VpnStatus = { ...currentSecurityState.vpn };
  setInterval(async () => {
    try {
      const status = await vpn.getVpnStatus();
      const changed =
        status.connected !== lastVpnStatus.connected ||
        (status.name ?? '') !== (lastVpnStatus.name ?? '');
      if (changed) {
        lastVpnStatus = status;
        setCurrentSecurityState({ vpn: status });
        sendToRenderer('security:onEvent', 'vpn-status-changed', status);
      }
    } catch {
      // ignore poll errors
    }
  }, VPN_POLL_INTERVAL_MS);

  // Initial VPN state
  vpn.getVpnStatus().then((status) => {
    lastVpnStatus = status;
    setCurrentSecurityState({ vpn: status });
    sendToRenderer('security:onEvent', 'vpn-status-changed', status);
  });

  // Wi‑Fi: poll every 45s and emit wifi-status-changed when status changes
  const WIFI_POLL_INTERVAL_MS = 45_000;
  let lastWifiStatus: WifiStatus = { security: 'unknown' };
  setInterval(async () => {
    try {
      const status = await wifi.getWifiStatus();
      const changed =
        status.security !== lastWifiStatus.security ||
        (status.ssid ?? '') !== (lastWifiStatus.ssid ?? '');
      if (changed) {
        lastWifiStatus = status;
        setCurrentSecurityState({ wifi: status });
        sendToRenderer('security:onEvent', 'wifi-status-changed', status);
      }
    } catch {
      // ignore poll errors
    }
  }, WIFI_POLL_INTERVAL_MS);

  wifi.getWifiStatus().then((status) => {
    lastWifiStatus = status;
    setCurrentSecurityState({ wifi: status });
    sendToRenderer('security:onEvent', 'wifi-status-changed', status);
  });

  // DNS: initial status and optional periodic refresh for dashboard
  dns.getDnsStatus().then((status) => {
    setCurrentSecurityState({ dns: status });
    sendToRenderer('security:onEvent', 'dns-status-changed', status);
  });
  const DNS_POLL_INTERVAL_MS = 60_000;
  setInterval(async () => {
    try {
      const status = await dns.getDnsStatus();
      setCurrentSecurityState({ dns: status });
      sendToRenderer('security:onEvent', 'dns-status-changed', status);
    } catch {
      // ignore
    }
  }, DNS_POLL_INTERVAL_MS);
}

export function getSendToRenderer(): ((channel: string, ...args: unknown[]) => void) | null {
  return (global as unknown as { sendSecurityEvent?: (channel: string, ...args: unknown[]) => void }).sendSecurityEvent ?? null;
}
