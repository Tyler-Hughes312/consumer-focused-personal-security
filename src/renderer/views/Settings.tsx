import { useEffect, useState, useCallback } from 'react';
import type { AppSettings, SslCheckResult, BreachCheckResult, RuleEntry } from '@shared/types';
import { DEFAULT_SETTINGS } from '@shared/types';

const HTTPS_PROXY_PORT = 8080;

function RulesList({
  title,
  list,
  onChange,
}: {
  title: string;
  list: RuleEntry[];
  onChange: (list: RuleEntry[]) => void;
}) {
  const [newType, setNewType] = useState<'process' | 'domain'>('process');
  const [newValue, setNewValue] = useState('');

  const add = () => {
    const v = newValue.trim();
    if (!v) return;
    onChange([...list, { type: newType, value: v }]);
    setNewValue('');
  };

  const remove = (index: number) => {
    onChange(list.filter((_, i) => i !== index));
  };

  return (
    <div style={{ marginBottom: '1.25rem' }}>
      <div className="section-title" style={{ marginBottom: '0.35rem' }}>{title}</div>
      <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
        {list.map((r, i) => (
          <li key={`${r.type}-${r.value}-${i}`} className="form-row">
            <span className="text-muted" style={{ minWidth: '4rem', fontSize: 'var(--text-sm)' }}>
              {r.type === 'process' ? 'Process' : 'Domain'}
            </span>
            <span style={{ flex: 1, fontSize: 'var(--text-sm)' }}>{r.value}</span>
            <button
              type="button"
              className="btn"
              style={{ padding: '0.25rem 0.5rem', fontSize: '0.8rem' }}
              onClick={() => remove(i)}
              aria-label={`Remove ${r.value}`}
            >
              Remove
            </button>
          </li>
        ))}
      </ul>
      <div className="form-row" style={{ flexWrap: 'wrap', gap: '0.5rem' }}>
        <select
          value={newType}
          onChange={(e) => setNewType(e.target.value as 'process' | 'domain')}
          className="input"
          aria-label="Rule type"
        >
          <option value="process">Process</option>
          <option value="domain">Domain/host</option>
        </select>
        <input
          type="text"
          className="input"
          placeholder={newType === 'process' ? 'e.g. chrome.exe' : 'e.g. example.com or 192.168.1.1'}
          value={newValue}
          onChange={(e) => setNewValue(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && add()}
          style={{ minWidth: '12rem' }}
          aria-label="Rule value"
        />
        <button type="button" className="btn" onClick={add}>
          Add
        </button>
      </div>
    </div>
  );
}

export default function Settings() {
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [e2eeEnabled, setE2eeEnabled] = useState(false);
  const [sslHost, setSslHost] = useState('');
  const [sslResult, setSslResult] = useState<SslCheckResult | null>(null);
  const [sslChecking, setSslChecking] = useState(false);
  const [breachEmail, setBreachEmail] = useState('');
  const [breachResult, setBreachResult] = useState<BreachCheckResult | null>(null);
  const [breachChecking, setBreachChecking] = useState(false);

  useEffect(() => {
    const api = window.electronAPI;
    if (!api) return;
    api.settings.load().then(setSettings);
    api.settings.isE2EEEnabled?.().then(setE2eeEnabled).catch(() => setE2eeEnabled(false));
  }, []);

  const update = useCallback((partial: Partial<AppSettings>) => {
    if (!settings || !window.electronAPI) return;
    const next = { ...settings, ...partial };
    setSettings(next);
    window.electronAPI.settings.save(partial);
  }, [settings]);

  const restoreDefaults = useCallback(() => {
    if (!window.electronAPI) return;
    setSettings(DEFAULT_SETTINGS);
    window.electronAPI.settings.save(DEFAULT_SETTINGS);
  }, []);

  const checkSsl = useCallback(() => {
    const host = sslHost.trim().replace(/^https?:\/\//, '').split('/')[0].split(':')[0];
    if (!host || !window.electronAPI?.https) return;
    setSslChecking(true);
    setSslResult(null);
    window.electronAPI.https
      .checkSsl(host)
      .then(setSslResult)
      .finally(() => setSslChecking(false));
  }, [sslHost]);

  const checkBreach = useCallback(() => {
    const email = breachEmail.trim();
    if (!email || !window.electronAPI?.passwords) return;
    setBreachChecking(true);
    setBreachResult(null);
    window.electronAPI.passwords
      .checkBreach(email)
      .then(setBreachResult)
      .finally(() => setBreachChecking(false));
  }, [breachEmail]);

  if (!settings) {
    return (
      <div>
        <h1 className="page-heading">Settings</h1>
        <p className="text-muted">Loading settings…</p>
      </div>
    );
  }

  const proxyPort = settings.https?.proxyPort ?? HTTPS_PROXY_PORT;

  return (
    <div className="max-w-form">
      <h1 className="page-heading">Settings</h1>
      <p className="page-subtitle">Configure VPN, HTTPS, rules, and privacy options.</p>

      <section className="card section" aria-labelledby="settings-vpn">
        <h2 id="settings-vpn" className="section-title">
          VPN
        </h2>
        <div className="form-row">
          <label className="label-inline">
            <input
              type="checkbox"
              checked={settings.vpn.enabled}
              onChange={(e) => update({ vpn: { ...settings.vpn, enabled: e.target.checked } })}
            />
            <span style={{ marginLeft: '0.35rem' }}>Enable VPN (use system default profile)</span>
          </label>
        </div>
        <button type="button" className="btn" onClick={() => window.electronAPI?.vpn?.openSettings()}>
          Open system VPN settings
        </button>
      </section>

      <section className="card section" aria-labelledby="settings-https">
        <h2 id="settings-https" className="section-title">
          HTTPS
        </h2>
        <div className="form-row">
          <label className="label-inline">
            <input
              type="checkbox"
              checked={settings.https.enforce}
              onChange={(e) => update({ https: { ...settings.https, enforce: e.target.checked } })}
            />
            <span style={{ marginLeft: '0.35rem' }}>Enforce HTTPS (block or redirect plain HTTP)</span>
          </label>
        </div>
        {settings.https.enforce && (
          <p className="text-muted" style={{ marginTop: '0.5rem' }}>
            Set your browser or system proxy to <strong>localhost:{proxyPort}</strong> to enforce HTTPS.
          </p>
        )}
        <div style={{ marginTop: '1rem' }}>
          <div className="section-title">SSL check</div>
          <p className="text-muted" style={{ marginBottom: '0.5rem' }}>
            Check certificate validity for a domain.
          </p>
          <div className="form-row" style={{ alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
            <input
              type="text"
              placeholder="example.com"
              value={sslHost}
              onChange={(e) => setSslHost(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && checkSsl()}
              className="input"
              style={{ minWidth: '12rem' }}
            />
            <button type="button" className="btn" onClick={checkSsl} disabled={sslChecking}>
              {sslChecking ? 'Checking…' : 'Check SSL'}
            </button>
          </div>
          {sslResult && (
            <div className={sslResult.valid ? 'result-box' : 'result-box result-box--danger'}>
              <div><strong>Valid:</strong> {sslResult.valid ? 'Yes' : 'No'}</div>
              {sslResult.expiry != null && <div><strong>Expiry:</strong> {sslResult.expiry}</div>}
              {sslResult.error != null && (
                <div className="text-danger"><strong>Error:</strong> {sslResult.error}</div>
              )}
            </div>
          )}
        </div>
      </section>

      <section className="card section" aria-labelledby="settings-rules">
        <h2 id="settings-rules" className="section-title">
          Rules (block / allow)
        </h2>
        <p className="text-muted" style={{ marginBottom: '0.75rem' }}>
          Optionally block or allow connections by app name or by domain/host. In the Connections view, we show which
          connections would be blocked by these rules (monitor-only; no firewall changes).
        </p>
        <div className="form-row">
          <label className="label-inline">
            <input
              type="checkbox"
              checked={settings.rules?.blockByDefault ?? false}
              onChange={(e) =>
                update({
                  rules: {
                    ...settings.rules,
                    allowlist: settings.rules?.allowlist ?? [],
                    blocklist: settings.rules?.blocklist ?? [],
                    blockByDefault: e.target.checked,
                  },
                })
              }
            />
            <span style={{ marginLeft: '0.35rem' }}>Block by default (only allowlisted apps/domains can connect)</span>
          </label>
        </div>
        {(settings.rules?.blockByDefault) && (
          <p className="alert alert--warning" style={{ marginTop: '0.35rem', marginBottom: '0.75rem' }} role="alert">
            Only allowlisted apps and domains can connect to the internet. Add entries to the allowlist below.
          </p>
        )}
        <RulesList
          title="Allowlist"
          list={settings.rules?.allowlist ?? []}
          onChange={(allowlist) =>
            update({
              rules: {
                ...settings.rules,
                allowlist,
                blocklist: settings.rules?.blocklist ?? [],
                blockByDefault: settings.rules?.blockByDefault ?? false,
              },
            })
          }
        />
        <RulesList
          title="Blocklist"
          list={settings.rules?.blocklist ?? []}
          onChange={(blocklist) =>
            update({
              rules: {
                ...settings.rules,
                allowlist: settings.rules?.allowlist ?? [],
                blocklist,
                blockByDefault: settings.rules?.blockByDefault ?? false,
              },
            })
          }
        />
      </section>

      <section className="card section" aria-labelledby="settings-connections">
        <h2 id="settings-connections" className="section-title">
          Connection monitor
        </h2>
        <div className="form-row">
          <label className="label-inline">
            <input
              type="checkbox"
              checked={settings.connections.monitorEnabled}
              onChange={(e) =>
                update({ connections: { ...settings.connections, monitorEnabled: e.target.checked } })
              }
            />
            <span style={{ marginLeft: '0.35rem' }}>Show apps talking to the internet</span>
          </label>
        </div>
        <div className="form-row"
          style={{ alignItems: 'center' }}>
          <label>
            <span style={{ marginRight: '0.5rem' }}>Refresh every</span>
            <select
              value={settings.connections.refreshIntervalSeconds ?? 5}
              onChange={(e) =>
                update({
                  connections: {
                    ...settings.connections,
                    refreshIntervalSeconds: Number(e.target.value),
                  },
                })
              }
              className="input"
            >
              <option value={3}>3 seconds</option>
              <option value={5}>5 seconds</option>
              <option value={10}>10 seconds</option>
              <option value={30}>30 seconds</option>
            </select>
          </label>
        </div>
      </section>

      <section className="card section" aria-labelledby="settings-link-safety">
        <h2 id="settings-link-safety" className="section-title">
          Link safety
        </h2>
        <div className="form-row">
          <label className="label-inline">
            <input
              type="checkbox"
              checked={settings.linkSafety.enabled}
              onChange={(e) =>
                update({ linkSafety: { ...settings.linkSafety, enabled: e.target.checked } })
              }
            />
            <span style={{ marginLeft: '0.35rem' }}>Check links for safety before you open them</span>
          </label>
        </div>
      </section>

      <section className="card section" aria-labelledby="settings-wifi">
        <h2 id="settings-wifi" className="section-title">
          Wi‑Fi
        </h2>
        <div className="form-row">
          <label className="label-inline">
            <input
              type="checkbox"
              checked={settings.wifi.remindVpnOnPublic}
              onChange={(e) =>
                update({ wifi: { ...settings.wifi, remindVpnOnPublic: e.target.checked } })
              }
            />
            <span style={{ marginLeft: '0.35rem' }}>Remind me to use VPN on public Wi‑Fi</span>
          </label>
        </div>
      </section>

      <section className="card section" aria-labelledby="settings-dns">
        <h2 id="settings-dns" className="section-title">
          DNS
        </h2>
        <p className="text-muted" style={{ marginBottom: '0.5rem' }}>
          Use encrypted DNS (e.g. in your router or system) for better privacy.
        </p>
        <div className="form-row">
          <label className="label-inline">
            <input
              type="checkbox"
              checked={settings.dns.showGuidance}
              onChange={(e) =>
                update({ dns: { ...settings.dns, showGuidance: e.target.checked } })
              }
            />
            <span style={{ marginLeft: '0.35rem' }}>Show encrypted DNS guidance</span>
          </label>
        </div>
        <div className="form-row">
          <label className="label-inline">
            <input
              type="checkbox"
              checked={settings.dns.blockAdsTrackers}
              onChange={(e) =>
                update({ dns: { ...settings.dns, blockAdsTrackers: e.target.checked } })
              }
            />
            <span style={{ marginLeft: '0.35rem' }}>Block ads and trackers (if your DNS supports it)</span>
          </label>
        </div>
      </section>

      <section className="card section" aria-labelledby="settings-privacy">
        <h2 id="settings-privacy" className="section-title">
          Privacy (camera & microphone)
        </h2>
        <div className="form-row">
          <label className="label-inline">
            <input
              type="checkbox"
              checked={settings.privacy.camMicAlerts}
              onChange={(e) =>
                update({ privacy: { ...settings.privacy, camMicAlerts: e.target.checked } })
              }
            />
            <span style={{ marginLeft: '0.35rem' }}>Notify when an app uses camera or microphone</span>
          </label>
        </div>
      </section>

      <section className="card section" aria-labelledby="settings-updates">
        <h2 id="settings-updates" className="section-title">
          Updates
        </h2>
        <div className="form-row">
          <label>
            <span style={{ marginRight: '0.5rem' }}>Check for OS updates</span>
            <select
              value={settings.updates.checkFrequencyHours}
              onChange={(e) =>
                update({
                  updates: { ...settings.updates, checkFrequencyHours: Number(e.target.value) },
                })
              }
              className="input"
            >
              <option value={12}>Every 12 hours</option>
              <option value={24}>Every 24 hours</option>
              <option value={168}>Every week</option>
            </select>
          </label>
        </div>
        <button
          type="button"
          className="btn"
          style={{ marginTop: '0.5rem' }}
          onClick={() => window.electronAPI?.updates?.openSettings?.()}
        >
          Open update settings
        </button>
      </section>

      <section className="card section" aria-labelledby="settings-passwords">
        <h2 id="settings-passwords" className="section-title">
          Passwords
        </h2>
        <div className="form-row">
          <label className="label-inline">
            <input
              type="checkbox"
              checked={settings.passwords.breachCheckEnabled}
              onChange={(e) =>
                update({
                  passwords: { ...settings.passwords, breachCheckEnabled: e.target.checked },
                })
              }
            />
            <span style={{ marginLeft: '0.35rem' }}>Check for known password breaches</span>
          </label>
        </div>
        <p className="text-muted" style={{ marginBottom: '0.5rem' }}>
          Check if your email appeared in known data breaches. We only send a small part of a hash of
          your email; your full email is never sent.
        </p>
        <div className="form-row"
          style={{ alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', marginTop: '0.5rem' }}>
          <input
            type="email"
            placeholder="you@example.com"
            value={breachEmail}
            onChange={(e) => setBreachEmail(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && checkBreach()}
            className="input"
            style={{ minWidth: '14rem' }}
            aria-label="Email to check for breaches"
          />
          <button
            type="button"
            className="btn"
            onClick={checkBreach}
            disabled={breachChecking || !settings.passwords.breachCheckEnabled}
          >
            {breachChecking ? 'Checking…' : 'Check if my email was in a breach'}
          </button>
        </div>
        {breachResult && (
          <div className={breachResult.count && breachResult.count > 0 ? 'result-box result-box--danger' : 'result-box'}>
            {breachResult.message}
          </div>
        )}
        <p className="text-muted" style={{ marginTop: '1rem', marginBottom: '0.35rem' }}>
          Use a password manager for unique, strong passwords:
        </p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem 1rem' }}>
          <a
            href="https://bitwarden.com"
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn--link"
          >
            Bitwarden
          </a>
          <a
            href="https://1password.com"
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn--link"
          >
            1Password
          </a>
          <a
            href="https://support.google.com/accounts/answer/61416"
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn--link"
          >
            Google Password Manager
          </a>
        </div>
      </section>

      <section className="card section" aria-labelledby="settings-notifications">
        <h2 id="settings-notifications" className="section-title">
          Notifications
        </h2>
        <div className="form-row">
          <label className="label-inline">
            <input
              type="checkbox"
              checked={settings.notifications.onHttp}
              onChange={(e) =>
                update({
                  notifications: { ...settings.notifications, onHttp: e.target.checked },
                })
              }
            />
            <span style={{ marginLeft: '0.35rem' }}>Toast when we block an HTTP request</span>
          </label>
        </div>
        <div className="form-row">
          <label className="label-inline">
            <input
              type="checkbox"
              checked={settings.notifications.onVpnDrop}
              onChange={(e) =>
                update({
                  notifications: { ...settings.notifications, onVpnDrop: e.target.checked },
                })
              }
            />
            <span style={{ marginLeft: '0.35rem' }}>Toast when VPN disconnects</span>
          </label>
        </div>
      </section>

      <section className="card section" style={{ marginTop: '2rem' }}>
        <button type="button" className="btn" onClick={restoreDefaults}>
          Restore defaults
        </button>
        <p className="text-muted" style={{ marginTop: '0.5rem' }}>
          Resets all settings above to safe defaults and saves.
        </p>
        {e2eeEnabled && (
          <p className="text-success" style={{ fontSize: '0.8125rem', marginTop: '0.5rem' }} role="status">
            Settings are stored with end-to-end encryption (OS keychain).
          </p>
        )}
      </section>
    </div>
  );
}
