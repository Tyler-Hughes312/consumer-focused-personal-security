/**
 * Shared types used by both main process and renderer.
 */

/** DNS guidance for enabling encrypted DNS (DoH/DoT). */
export interface DnsGuidance {
  steps: string[];
  links: { name: string; url: string }[];
}

/** Best-effort encrypted DNS detection for dashboard. */
export interface DnsStatus {
  /** 'enabled' = likely using DoH/DoT; 'consider' = suggest enabling; 'unknown' = could not determine. */
  encryptedDns: 'enabled' | 'consider' | 'unknown';
}

export interface SecurityState {
  connections: ConnectionEntry[];
  vpn: VpnStatus;
  httpsEnforced: boolean;
  lastHttpBlocked?: { url: string; host: string };
  wifi?: WifiStatus;
  dns?: DnsStatus;
  updateStatus?: UpdateStatus;
}

/** Session-scoped activity for a connection (this app run). */
export interface ConnectionSessionStats {
  firstSeen: string;
  lastSeen: string;
  pollCount: number;
}

export interface ConnectionEntry {
  processName: string;
  remoteAddress: string;
  remotePort: number;
  protocol: string;
  state: string;
  timestamp: string;
  isExternal: boolean;
  /** Present when connection monitor tracks session activity for this run. */
  sessionStats?: ConnectionSessionStats;
}

export interface VpnStatus {
  connected: boolean;
  name?: string;
  /** When multiple VPNs are connected, all names (optional). */
  names?: string[];
}

export interface WifiStatus {
  ssid?: string;
  security: 'secure' | 'weak' | 'unknown';
}

export interface LinkCheckResult {
  url: string;
  safe: boolean;
  reason?: string;
  /** Heuristic warning only (e.g. misleading domain); not a block. */
  suspicious?: boolean;
}

export interface CamMicEntry {
  appName: string;
  device: 'camera' | 'microphone';
  at: string;
}

export interface UpdateStatus {
  upToDate: boolean;
  pendingCount?: number;
  lastCheck?: string;
  message?: string;
}

export interface BreachCheckResult {
  checked: boolean;
  count?: number;
  message?: string;
}

/** Result of an SSL/TLS health check for a host. */
export interface SslCheckResult {
  ok: boolean;
  valid: boolean;
  expiry?: string;
  error?: string;
}

/** Payload for http-blocked / http-redirected events from the HTTPS proxy. */
export interface HttpEnforcementEvent {
  url: string;
  host: string;
}

/** A single allowlist or blocklist rule: process name or domain/host. */
export interface RuleEntry {
  type: 'process' | 'domain';
  value: string;
}

/** Block/allow rules: process and domain lists; block by default = only allowlist allowed for external. */
export interface RulesConfig {
  allowlist: RuleEntry[];
  blocklist: RuleEntry[];
  /** When true, only allowlisted processes/domains may make external connections (advanced). */
  blockByDefault: boolean;
}

/** Persisted settings schema. */
export interface AppSettings {
  vpn: { enabled: boolean };
  https: { enforce: boolean; proxyPort?: number };
  connections: { monitorEnabled: boolean; refreshIntervalSeconds?: number };
  rules: RulesConfig;
  linkSafety: { enabled: boolean };
  wifi: { remindVpnOnPublic: boolean };
  dns: { showGuidance: boolean; blockAdsTrackers: boolean };
  privacy: { camMicAlerts: boolean };
  updates: { checkFrequencyHours: number };
  passwords: { breachCheckEnabled: boolean };
  notifications: { onHttp: boolean; onVpnDrop: boolean };
}

export const DEFAULT_SETTINGS: AppSettings = {
  vpn: { enabled: false },
  https: { enforce: false },
  connections: { monitorEnabled: true, refreshIntervalSeconds: 5 },
  rules: {
    allowlist: [],
    blocklist: [],
    blockByDefault: false,
  },
  linkSafety: { enabled: true },
  wifi: { remindVpnOnPublic: true },
  dns: { showGuidance: true, blockAdsTrackers: false },
  privacy: { camMicAlerts: true },
  updates: { checkFrequencyHours: 24 },
  passwords: { breachCheckEnabled: true },
  notifications: { onHttp: true, onVpnDrop: true },
};
