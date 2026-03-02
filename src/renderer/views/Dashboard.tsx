import { useEffect, useState, useCallback } from 'react';
import type { ViewId } from '../App';
import type { SecurityState, AppSettings, WifiStatus, UpdateStatus } from '@shared/types';

interface DashboardProps {
  onNavigate?: (view: ViewId) => void;
}

export default function Dashboard({ onNavigate }: DashboardProps) {
  const [state, setState] = useState<SecurityState | null>(null);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [wifi, setWifi] = useState<WifiStatus | null>(null);
  const [updates, setUpdates] = useState<UpdateStatus | null>(null);
  const [httpEventCount, setHttpEventCount] = useState(0);
  const [httpEventLog, setHttpEventLog] = useState<{ event: string; at: number }[]>([]);
  const [privacySummary, setPrivacySummary] = useState<string | null>(null);

  const loadState = useCallback(() => {
    const api = window.electronAPI;
    if (!api) return;
    api.security.getState().then(setState);
  }, []);

  useEffect(() => {
    loadState();
    const api = window.electronAPI;
    if (!api) return;
    api.settings.load().then(setSettings);
    api.wifi.getStatus().then(setWifi);
    api.updates.getStatus().then(setUpdates);
    api.privacy.getCamMic().then(({ camera, microphone }) => {
      const recent = [...camera, ...microphone].sort(
        (a, b) => new Date(b.at).getTime() - new Date(a.at).getTime()
      )[0];
      if (recent) {
        setPrivacySummary(`${recent.appName} used ${recent.device} recently`);
      } else {
        setPrivacySummary(null);
      }
    });
  }, [loadState]);

  useEffect(() => {
    const api = window.electronAPI;
    if (!api) return;
    const remove = api.security.onEvent((event: string, payload: unknown) => {
      if (event === 'wifi-status-changed') {
        setWifi(payload as WifiStatus);
        return;
      }
      if (event === 'updates-status-changed' && payload != null) {
        setUpdates(payload as UpdateStatus);
        return;
      }
      if (event === 'vpn-status-changed' && payload != null) {
        setState((s) => (s ? { ...s, vpn: payload as SecurityState['vpn'] } : null));
        return;
      }
      if (event === 'connections-updated' && Array.isArray(payload)) {
        setState((s) => (s ? { ...s, connections: payload } : null));
        return;
      }
      if (event === 'http-blocked' || event === 'http-redirected') {
        const at = Date.now();
        setHttpEventLog((prev) => [...prev.filter((e) => at - e.at < 3600000), { event, at }]);
        setHttpEventCount((c) => c + 1);
        return;
      }
      // Only refetch full state for other events (e.g. dns-status-changed)
      loadState();
    });
    return remove;
  }, [loadState]);

  const handleHttpsToggle = useCallback(() => {
    if (!settings || !window.electronAPI) return;
    const next = !settings.https.enforce;
    setSettings({ ...settings, https: { ...settings.https, enforce: next } });
    window.electronAPI.settings.save({ https: { enforce: next } });
    setState((s) => (s ? { ...s, httpsEnforced: next } : null));
  }, [settings]);

  const externalCount = state?.connections?.filter((c) => c.isExternal).length ?? 0;
  const httpLastHour = httpEventLog.length;
  const isPublicWifi = wifi?.security === 'weak' || wifi?.security === 'unknown';
  const showVpnBanner =
    settings?.wifi?.remindVpnOnPublic && isPublicWifi && !state?.vpn?.connected;

  if (!state || !settings) {
    return (
      <div>
        <h1 className="page-heading">Dashboard</h1>
        <p className="text-muted">Loading…</p>
      </div>
    );
  }

  return (
    <div className="max-w-content">
      <h1 className="page-heading">Dashboard</h1>
      <p className="page-subtitle">Your security at a glance. Everything looks good when it’s green.</p>

      {showVpnBanner && (
        <div
          className="card alert alert--warning"
          style={{ marginBottom: '1rem' }}
          role="alert"
        >
          <strong>You’re on public Wi‑Fi.</strong> Turn on VPN for safer browsing?
          {window.electronAPI?.vpn && (
            <button
              type="button"
              className="btn btn--primary"
              style={{ marginLeft: '0.5rem', marginTop: '0.5rem' }}
              onClick={() => window.electronAPI!.vpn.connect()}
            >
              Turn on VPN
            </button>
          )}
        </div>
      )}

      <section className="card" aria-labelledby="vpn-heading">
        <h2 id="vpn-heading" className="section-title">
          VPN
        </h2>
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)', flexWrap: 'wrap', marginBottom: 'var(--space-3)' }}>
          <span className={state.vpn.connected ? 'status-pill status-pill--success' : 'status-pill status-pill--neutral'}>
            {state.vpn.connected ? 'Connected' : 'Disconnected'}
            {state.vpn.name ? ` · ${state.vpn.name}` : ''}
          </span>
        </div>
        {window.electronAPI?.vpn ? (
          <div style={{ display: 'flex', gap: 'var(--space-2)', flexWrap: 'wrap' }}>
            {state.vpn.connected ? (
              <>
                <button type="button" className="btn" onClick={() => window.electronAPI!.vpn!.disconnect()}>
                  Disconnect
                </button>
                <button type="button" className="btn" onClick={() => window.electronAPI!.vpn!.refresh()} title="Re-check VPN status">
                  Refresh
                </button>
              </>
            ) : (
              <>
                <button type="button" className="btn btn--primary" onClick={() => window.electronAPI!.vpn!.connect()}>
                  Connect
                </button>
                <button type="button" className="btn" onClick={() => window.electronAPI!.vpn!.refresh()} title="Re-check VPN status">
                  Refresh
                </button>
                <button type="button" className="btn" onClick={() => window.electronAPI!.vpn!.openSettings()}>
                  Open VPN settings
                </button>
              </>
            )}
          </div>
        ) : (
          <button type="button" className="btn" onClick={() => {}}>
            Open VPN settings
          </button>
        )}
      </section>

      <section className="card" aria-labelledby="https-heading">
        <h2 id="https-heading" className="section-title">
          Secure browsing
        </h2>
        <label className="form-row label-inline" style={{ marginBottom: 0 }}>
          <input
            type="checkbox"
            checked={settings.https.enforce}
            onChange={handleHttpsToggle}
            aria-describedby="https-desc"
          />
          <span>Enforce HTTPS</span>
        </label>
        <p id="https-desc" className="text-muted" style={{ margin: '0.25rem 0 0 0' }}>
          Block or redirect plain HTTP when possible.
        </p>
        {httpLastHour > 0 && (
          <p className="text-muted" style={{ marginTop: '0.75rem' }}>
            We blocked {httpLastHour} HTTP request{httpLastHour !== 1 ? 's' : ''} in the last hour.
            {onNavigate && (
              <button
                type="button"
                className="btn btn--link"
                onClick={() => onNavigate('connections')}
              >
                See details
              </button>
            )}
          </p>
        )}
      </section>

      <section className="card" aria-labelledby="connections-heading">
        <h2 id="connections-heading" className="section-title">
          Apps talking to the internet
        </h2>
        <p style={{ margin: '0 0 var(--space-3) 0' }}>
          <strong>{externalCount}</strong> external connection{externalCount !== 1 ? 's' : ''} right now.
        </p>
        {onNavigate && (
          <button type="button" className="btn btn--primary" onClick={() => onNavigate('connections')}>
            View all connections
          </button>
        )}
      </section>

      <section className="card" aria-labelledby="wifi-heading">
        <h2 id="wifi-heading" className="section-title">
          Wi‑Fi
        </h2>
        <p style={{ margin: 0 }}>
          {wifi?.ssid
            ? `You’re on ${wifi.ssid} — ${wifi.security === 'secure' ? 'Secure' : 'Public Wi‑Fi — consider VPN'}`
            : wifi?.security === 'secure'
              ? 'You’re on a secure network'
              : wifi !== null
                ? 'Not on Wi‑Fi or wired (no SSID detected)'
                : 'Detecting network…'}
        </p>
      </section>

      <section className="card" aria-labelledby="updates-heading">
        <h2 id="updates-heading" className="section-title">
          Updates
        </h2>
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', flexWrap: 'wrap', marginBottom: 'var(--space-2)' }}>
          <span className={updates?.upToDate ? 'status-pill status-pill--success' : 'status-pill status-pill--warning'}>
            {updates?.upToDate
              ? 'Up to date'
              : updates?.pendingCount != null
                ? `${updates.pendingCount} update${updates.pendingCount !== 1 ? 's' : ''} available`
                : updates?.message ?? 'Checking…'}
          </span>
        </div>
        <button
          type="button"
          className="btn btn--link"
          onClick={() => window.electronAPI?.updates?.openSettings?.()}
        >
          Open update settings
        </button>
      </section>

      <section className="card" aria-labelledby="link-check-heading">
        <h2 id="link-check-heading" className="section-title">
          Check a link
        </h2>
        <p style={{ margin: '0 0 0.5rem 0' }}>
          Paste a URL to see if it’s safe before you open it.
        </p>
        {onNavigate && (
          <button type="button" className="btn btn--primary" onClick={() => onNavigate('check-link')}>
            Check a link
          </button>
        )}
      </section>

      <section className="card" aria-labelledby="privacy-heading">
        <h2 id="privacy-heading" className="section-title">
          Camera & microphone
        </h2>
        <p style={{ margin: '0 0 var(--space-2) 0' }}>
          {privacySummary ?? 'No recent camera or microphone use.'}
        </p>
        {onNavigate && (
          <button type="button" className="btn btn--link" onClick={() => onNavigate('settings')}>
            Camera & mic settings
          </button>
        )}
      </section>
    </div>
  );
}
