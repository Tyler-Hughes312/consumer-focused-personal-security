import { useEffect, useState, useCallback } from 'react';
import type { AppSettings, LinkCheckResult } from '@shared/types';

export default function CheckLink() {
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [url, setUrl] = useState('');
  const [result, setResult] = useState<LinkCheckResult | null>(null);
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    const api = window.electronAPI;
    if (!api) return;
    api.settings.load().then(setSettings);
  }, []);

  const runCheck = useCallback(() => {
    const toCheck = url.trim();
    if (!toCheck || !window.electronAPI?.link) return;
    setChecking(true);
    setResult(null);
    window.electronAPI.link
      .check(toCheck)
      .then(setResult)
      .finally(() => setChecking(false));
  }, [url]);

  return (
    <div className="max-w-form">
      <h1 className="page-heading">Check link</h1>
      <p className="page-subtitle">
        Paste or type a URL to check for suspicious patterns. No data is sent to third parties.
      </p>

      {settings && !settings.linkSafety.enabled && (
        <p className="alert alert--warning" style={{ marginBottom: '1rem' }}>
          Link check is disabled in settings. You can still run a check below; enable it in Settings → Link safety to use this feature by default.
        </p>
      )}

      <section className="section">
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center' }}>
          <input
            type="text"
            className="input"
            placeholder="https://example.com or paste a link"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && runCheck()}
            style={{ minWidth: '20rem', padding: '0.5rem 0.75rem' }}
            aria-label="URL to check"
          />
          <button type="button" className="btn btn--primary" onClick={runCheck} disabled={checking}>
            {checking ? 'Checking…' : 'Check link'}
          </button>
        </div>

        {result && (
          <div
            className={result.safe ? 'alert alert--success' : 'alert alert--danger'}
            style={{ marginTop: '1rem' }}
            role="status"
          >
            <div style={{ fontWeight: 600, marginBottom: '0.35rem' }}>
              {result.safe ? 'Looks safe' : result.suspicious ? 'Suspicious' : 'Not safe'}
            </div>
            <div>{result.reason ?? (result.safe ? 'No suspicious patterns detected.' : 'See reason below.')}</div>
            <div className="text-muted" style={{ marginTop: '0.5rem', fontSize: '0.8rem' }}>
              Checked: {result.url}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
