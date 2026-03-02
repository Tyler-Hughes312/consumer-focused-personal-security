/**
 * Secure HTTP client for main process: TLS 1.3 only, certificate validation required.
 * Use this for all outbound HTTPS (breach check, update checks, etc.) so traffic
 * is never sent over weaker TLS or with disabled cert validation.
 */

import https from 'https';
import { TLS_MIN_VERSION } from '../../shared/secureNetworking';

const secureAgent = new https.Agent({
  minVersion: TLS_MIN_VERSION,
  maxVersion: 'TLSv1.3',
  rejectUnauthorized: true,
});

export interface SecureFetchOptions {
  method?: string;
  headers?: Record<string, string>;
  body?: string;
  timeoutMs?: number;
}

/**
 * Fetch a URL over HTTPS with TLS 1.3 and certificate validation.
 * Only HTTPS URLs are allowed. Returns a Response (Node 18+).
 */
export async function secureFetch(
  url: string,
  options: SecureFetchOptions = {}
): Promise<Response> {
  const parsed = new URL(url);
  if (parsed.protocol !== 'https:') {
    throw new Error(`secureFetch only allows HTTPS; got ${parsed.protocol}`);
  }

  const { method = 'GET', headers = {}, body, timeoutMs = 15000 } = options;

  return new Promise((resolve, reject) => {
    const req = https.request(
      {
        hostname: parsed.hostname,
        port: parsed.port || 443,
        path: parsed.pathname + parsed.search,
        method,
        headers: headers as Record<string, string>,
        agent: secureAgent,
        rejectUnauthorized: true,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => {
          const bodyBuffer = Buffer.concat(chunks);
          const resHeaders = new Headers();
          for (const [k, v] of Object.entries(res.headers)) {
            if (v !== undefined) {
              resHeaders.set(k.toLowerCase(), Array.isArray(v) ? v.join(', ') : v);
            }
          }
          resolve(
            new Response(bodyBuffer, {
              status: res.statusCode ?? 0,
              statusText: res.statusMessage ?? '',
              headers: resHeaders,
            })
          );
        });
        res.on('error', reject);
      }
    );

    req.on('error', reject);
    req.setTimeout(timeoutMs, () => {
      req.destroy(new Error('Request timeout'));
    });
    if (body !== undefined) req.write(body);
    req.end();
  });
}
