import { useEffect, useState, useCallback, useMemo } from 'react';
import type { ConnectionEntry, AppSettings } from '@shared/types';
import { wouldBeBlocked } from '@shared/rules';

function formatTime(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleString(undefined, { dateStyle: 'short', timeStyle: 'medium' });
  } catch {
    return iso;
  }
}

const PAGE_SIZE = 50;

function escapeCsvCell(s: string): string {
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

function exportCsv(
  rows: ConnectionEntry[],
  rules: AppSettings['rules'] | null | undefined
): void {
  const hasRules = rules && (rules.allowlist.length > 0 || rules.blocklist.length > 0 || rules.blockByDefault);
  const headers = hasRules
    ? ['Process', 'Remote address', 'Port', 'Protocol', 'State', 'External', 'Rule', 'Time']
    : ['Process', 'Remote address', 'Port', 'Protocol', 'State', 'External', 'Time'];
  const lines = [
    headers.join(','),
    ...rows.map((r) => {
      const base = [
        escapeCsvCell(r.processName),
        escapeCsvCell(r.remoteAddress),
        r.remotePort,
        escapeCsvCell(r.protocol),
        escapeCsvCell(r.state),
        r.isExternal ? 'Yes' : 'No',
      ];
      if (hasRules && rules) {
        base.push(r.isExternal && wouldBeBlocked(r, rules) ? 'Would block' : 'Allowed');
      }
      base.push(escapeCsvCell(r.timestamp));
      return base.join(',');
    }),
  ];
  const blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `connections-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

const FILTER_DEBOUNCE_MS = 200;

export default function Connections() {
  const [connections, setConnections] = useState<ConnectionEntry[]>([]);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [externalOnly, setExternalOnly] = useState(false);
  const [processFilter, setProcessFilter] = useState('');
  const [processFilterDebounced, setProcessFilterDebounced] = useState('');
  const [page, setPage] = useState(0);
  const [selectedConnection, setSelectedConnection] = useState<ConnectionEntry | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setProcessFilterDebounced(processFilter), FILTER_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [processFilter]);

  const loadConnections = useCallback(() => {
    const api = window.electronAPI;
    if (!api) return;
    api.security.getState().then((state) => setConnections(state.connections ?? []));
  }, []);

  useEffect(() => {
    loadConnections();
    const api = window.electronAPI;
    if (!api) return;
    const remove = api.security.onEvent((event: string, payload: unknown) => {
      if (event === 'connections-updated' && Array.isArray(payload)) {
        setConnections(payload);
      }
    });
    return remove;
  }, [loadConnections]);

  useEffect(() => {
    window.electronAPI?.settings.load().then(setSettings);
  }, []);

  const filtered = useMemo(() => {
    let list = connections;
    if (externalOnly) list = list.filter((c) => c.isExternal);
    if (processFilterDebounced.trim()) {
      const q = processFilterDebounced.trim().toLowerCase();
      list = list.filter((c) => c.processName.toLowerCase().includes(q));
    }
    return list;
  }, [connections, externalOnly, processFilterDebounced]);

  const rules = settings?.rules ?? null;
  const hasRules = rules && (rules.allowlist.length > 0 || rules.blocklist.length > 0 || rules.blockByDefault);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages - 1);
  const paginated = useMemo(
    () => filtered.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE),
    [filtered, currentPage]
  );

  useEffect(() => {
    setPage((p) => Math.min(p, Math.max(0, totalPages - 1)));
  }, [totalPages]);

  return (
    <div>
      <h1 className="page-heading">Apps talking to the internet</h1>
      <p className="page-subtitle">
        Active network connections. “External” means the connection goes to the internet.
      </p>

      <div className="card card--compact">
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', alignItems: 'center' }}>
          <label className="form-row label-inline" style={{ marginBottom: 0 }}>
            <input
              type="checkbox"
              checked={externalOnly}
              onChange={(e) => {
                setExternalOnly(e.target.checked);
                setPage(0);
              }}
              aria-label="Show only external connections"
            />
            <span>External only</span>
          </label>
          <label className="form-row" style={{ marginBottom: 0 }}>
            <span>Process:</span>
            <input
              type="search"
              className="input"
              placeholder="Filter by app name"
              value={processFilter}
              onChange={(e) => {
                setProcessFilter(e.target.value);
                setPage(0);
              }}
              style={{ minWidth: '160px' }}
              aria-label="Filter by process name"
            />
          </label>
          <button type="button" className="btn" onClick={loadConnections}>
            Refresh
          </button>
          <button
            type="button"
            className="btn"
            style={{ background: 'var(--color-bg)' }}
            onClick={() => exportCsv(filtered, settings?.rules)}
          >
            Export CSV
          </button>
        </div>

        <div className="table-wrap">
          <table className="data-table" role="grid" aria-label="Network connections">
            <thead>
              <tr>
                <th>Process</th>
                <th>Remote address</th>
                <th>Port</th>
                <th>Protocol</th>
                <th>State</th>
                <th>External</th>
                {hasRules && <th>Rule</th>}
                <th>Time</th>
              </tr>
            </thead>
            <tbody>
              {paginated.length === 0 ? (
                <tr>
                  <td colSpan={hasRules ? 8 : 7} className="text-muted" style={{ textAlign: 'center' }}>
                    No connections match the filter.
                  </td>
                </tr>
              ) : (
                paginated.map((c, i) => {
                  const blocked = hasRules && rules && c.isExternal && wouldBeBlocked(c, rules);
                  const isSelected =
                    selectedConnection &&
                    selectedConnection.processName === c.processName &&
                    selectedConnection.remoteAddress === c.remoteAddress &&
                    selectedConnection.remotePort === c.remotePort &&
                    selectedConnection.protocol === c.protocol;
                  return (
                    <tr
                      key={`${c.remoteAddress}-${c.remotePort}-${c.processName}-${i}`}
                      className={blocked ? 'row--blocked' : undefined}
                      onClick={() => setSelectedConnection(isSelected ? null : c)}
                      style={{
                        cursor: 'pointer',
                        backgroundColor: isSelected ? 'var(--color-bg)' : undefined,
                        outline: isSelected ? '2px solid var(--color-primary, #2563eb)' : undefined,
                        outlineOffset: -1,
                      }}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelectedConnection(isSelected ? null : c);
                        }
                      }}
                      aria-pressed={isSelected}
                      aria-label={`View details for ${c.processName} to ${c.remoteAddress}:${c.remotePort}`}
                    >
                      <td>{c.processName}</td>
                      <td>{c.remoteAddress}</td>
                      <td>{c.remotePort}</td>
                      <td>{c.protocol}</td>
                      <td>{c.state}</td>
                      <td>{c.isExternal ? 'Yes' : 'No'}</td>
                      {hasRules && (
                        <td>
                          {c.isExternal ? (
                            blocked ? (
                              <span className="text-danger">Would block</span>
                            ) : (
                              <span className="text-success">Allowed</span>
                            )
                          ) : (
                            <span className="text-muted">—</span>
                          )}
                        </td>
                      )}
                      <td>{c.timestamp}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {totalPages > 1 && (
          <div
            style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginTop: '0.75rem', flexWrap: 'wrap' }}
          >
            <button
              type="button"
              className="btn"
              style={{ padding: '0.35rem 0.75rem' }}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              disabled={currentPage === 0}
              aria-label="Previous page"
            >
              Previous
            </button>
            <span className="text-muted">
              Page {currentPage + 1} of {totalPages} ({filtered.length} connection
              {filtered.length !== 1 ? 's' : ''})
            </span>
            <button
              type="button"
              className="btn"
              style={{ padding: '0.35rem 0.75rem' }}
              onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
              disabled={currentPage >= totalPages - 1}
              aria-label="Next page"
            >
              Next
            </button>
          </div>
        )}

        {selectedConnection && (
          <div
            className="card"
            style={{ marginTop: '1rem', padding: '1rem' }}
            role="region"
            aria-labelledby="connection-detail-heading"
          >
            <h2 id="connection-detail-heading" className="section-title" style={{ marginTop: 0 }}>
              Connection details
            </h2>
            <p style={{ fontSize: '0.875rem', color: '#6b7280', marginBottom: '0.75rem' }}>
              Click a row again or select another to change. Session activity is for this app run only.
            </p>
            <dl style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '0.35rem 1.5rem', margin: 0 }}>
              <dt style={{ color: '#6b7280', fontWeight: 500 }}>Process</dt>
              <dd style={{ margin: 0 }}>{selectedConnection.processName}</dd>
              <dt style={{ color: '#6b7280', fontWeight: 500 }}>Remote address</dt>
              <dd style={{ margin: 0 }}>{selectedConnection.remoteAddress}</dd>
              <dt style={{ color: '#6b7280', fontWeight: 500 }}>Port</dt>
              <dd style={{ margin: 0 }}>{selectedConnection.remotePort}</dd>
              <dt style={{ color: '#6b7280', fontWeight: 500 }}>Protocol</dt>
              <dd style={{ margin: 0 }}>{selectedConnection.protocol}</dd>
              <dt style={{ color: '#6b7280', fontWeight: 500 }}>State</dt>
              <dd style={{ margin: 0 }}>{selectedConnection.state}</dd>
              <dt style={{ color: '#6b7280', fontWeight: 500 }}>External</dt>
              <dd style={{ margin: 0 }}>{selectedConnection.isExternal ? 'Yes' : 'No'}</dd>
              <dt style={{ color: '#6b7280', fontWeight: 500 }}>Last seen (row)</dt>
              <dd style={{ margin: 0 }}>{selectedConnection.timestamp}</dd>
              {selectedConnection.sessionStats && (
                <>
                  <dt style={{ color: '#6b7280', fontWeight: 500 }}>Session activity</dt>
                  <dd style={{ margin: 0 }}>
                    Seen in <strong>{selectedConnection.sessionStats.pollCount}</strong> poll
                    {selectedConnection.sessionStats.pollCount !== 1 ? 's' : ''} this session. First seen:{' '}
                    {formatTime(selectedConnection.sessionStats.firstSeen)}. Last seen:{' '}
                    {formatTime(selectedConnection.sessionStats.lastSeen)}.
                  </dd>
                </>
              )}
            </dl>
            <p style={{ fontSize: '0.8125rem', color: '#6b7280', marginTop: '1rem', marginBottom: 0 }}>
              Packets and bytes sent/received are not shown: they would require packet capture (e.g. admin/root or
              a capture driver). This view shows connection metadata and session activity only.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
