/**
 * SSL/TLS health check for a host (port 443).
 * Uses Node tls.connect with TLS 1.3 minimum; caches results for 5 minutes.
 * rejectUnauthorized: false is used only for this probe so we can report cert
 * validity (authorized vs not); no user data is sent over this connection.
 */

import tls from 'tls';
import { TLS_MIN_VERSION } from '../../shared/secureNetworking';
import type { SslCheckResult } from '../../shared/types';

const CACHE_MS = 5 * 60 * 1000; // 5 minutes

const cache = new Map<string, { result: SslCheckResult; at: number }>();

function isExpired(entry: { at: number }): boolean {
  return Date.now() - entry.at > CACHE_MS;
}

export async function checkSsl(host: string): Promise<SslCheckResult> {
  const normalized = host.replace(/^https?:\/\//, '').split('/')[0].split(':')[0].toLowerCase();
  if (!normalized) {
    return { ok: false, valid: false, error: 'Invalid host' };
  }

  const cached = cache.get(normalized);
  if (cached && !isExpired(cached)) {
    return cached.result;
  }

  return new Promise((resolve) => {
    const socket = tls.connect(
      {
        host: normalized,
        port: 443,
        servername: normalized,
        minVersion: TLS_MIN_VERSION,
        maxVersion: 'TLSv1.3',
        rejectUnauthorized: false, // probe only: we report validity via socket.authorized; no data transferred
      },
      () => {
        const cert = socket.authorized !== undefined ? (socket as tls.TLSSocket).getPeerCertificate() : undefined;
        let expiry: string | undefined;
        let valid = socket.authorized === true;

        if (cert && cert.valid_to) {
          expiry = cert.valid_to;
          const end = new Date(cert.valid_to).getTime();
          if (end < Date.now()) valid = false;
        }

        const result: SslCheckResult = {
          ok: valid && (socket as tls.TLSSocket).getProtocol() !== undefined,
          valid,
          expiry,
          error: socket.authorized === false ? 'Certificate invalid or untrusted' : undefined,
        };
        cache.set(normalized, { result, at: Date.now() });
        socket.destroy();
        resolve(result);
      }
    );

    socket.on('error', (err) => {
      const result: SslCheckResult = {
        ok: false,
        valid: false,
        error: err.message ?? 'Connection failed',
      };
      cache.set(normalized, { result, at: Date.now() });
      resolve(result);
    });

    socket.setTimeout(10000, () => {
      socket.destroy(new Error('Timeout'));
    });
  });
}

export function clearSslCache(): void {
  cache.clear();
}
