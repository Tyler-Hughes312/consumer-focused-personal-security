/**
 * Local HTTP/HTTPS proxy for HTTPS enforcement.
 * - HTTPS: CONNECT tunnel through (pass-through).
 * - HTTP: redirect to https:// if host supports it (valid TLS 1.3 + cert), otherwise block and emit event.
 */

import net from 'net';
import http from 'http';
import https from 'https';
import { TLS_MIN_VERSION } from '../../shared/secureNetworking';
import type { HttpEnforcementEvent } from '../../shared/types';

const DEFAULT_PORT = 8080;

const secureAgent = new https.Agent({
  minVersion: TLS_MIN_VERSION,
  maxVersion: 'TLSv1.3',
  rejectUnauthorized: true,
});

export type ProxyEventType = 'http-blocked' | 'http-redirected';

export type OnProxyEvent = (type: ProxyEventType, payload: HttpEnforcementEvent) => void;

let server: http.Server | null = null;
let onEvent: OnProxyEvent | null = null;

function emit(type: ProxyEventType, payload: HttpEnforcementEvent): void {
  onEvent?.(type, payload);
}

/** Try HEAD https://host with TLS 1.3 and cert validation; resolve true if 2xx or redirect. */
function hostSupportsHttps(host: string): Promise<boolean> {
  return new Promise((resolve) => {
    const req = https.request(
      {
        host,
        port: 443,
        path: '/',
        method: 'HEAD',
        timeout: 3000,
        agent: secureAgent,
        rejectUnauthorized: true,
      },
      (res) => {
        resolve(res.statusCode !== undefined && res.statusCode >= 200 && res.statusCode < 400);
      }
    );
    req.on('error', () => resolve(false));
    req.on('timeout', () => {
      req.destroy();
      resolve(false);
    });
    req.end();
  });
}

/** Handle CONNECT (HTTPS): tunnel through. */
function handleConnect(req: http.IncomingMessage, socket: net.Socket, head: Buffer): void {
  const [host, portStr] = (req.url ?? '').split(':');
  const port = parseInt(portStr, 10) || 443;

  const serverSocket = net.connect(port, host, () => {
    socket.write('HTTP/1.1 200 Connection Established\r\n\r\n');
    serverSocket.pipe(socket);
    socket.pipe(serverSocket);
    if (head.length > 0) serverSocket.write(head);
  });

  serverSocket.on('error', () => {
    socket.end();
  });
  socket.on('error', () => {
    serverSocket.end();
  });
}

/** Handle plain HTTP request (non-CONNECT). */
function handleRequest(req: http.IncomingMessage, res: http.ServerResponse): void {
  const host = req.headers.host ?? '';
  const [hostname] = host.split(':');
  const url = req.url ?? '/';

  const fullUrl = `http://${host}${url}`;
  hostSupportsHttps(hostname).then((supportsHttps) => {
    if (supportsHttps) {
      const location = `https://${host}${url}`;
      emit('http-redirected', { url: fullUrl, host: hostname });
      res.writeHead(302, { Location: location });
      res.end(`Redirecting to <a href="${location}">${location}</a>`);
    } else {
      emit('http-blocked', { url: fullUrl, host: hostname });
      res.writeHead(403, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(
        '<html><body><h1>Blocked: HTTP not allowed</h1><p>This app is enforcing HTTPS. Plain HTTP is blocked.</p></body></html>'
      );
    }
  });
}

export function startProxy(port: number = DEFAULT_PORT, onProxyEvent: OnProxyEvent): Promise<number> {
  if (server) {
    return Promise.resolve(port);
  }
  onEvent = onProxyEvent;

  return new Promise((resolve, reject) => {
    server = http.createServer(handleRequest);

    server.on('connect', (req, socket, head) => {
      handleConnect(req, socket as net.Socket, head);
    });

    server.on('error', (err) => {
      server = null;
      onEvent = null;
      reject(err);
    });

    server.listen(port, '127.0.0.1', () => {
      resolve(port);
    });
  });
}

export function stopProxy(): Promise<void> {
  return new Promise((resolve) => {
    if (!server) {
      resolve();
      return;
    }
    server.close(() => {
      server = null;
      onEvent = null;
      resolve();
    });
  });
}

export function isProxyRunning(): boolean {
  return server != null;
}

export function getProxyPort(): number {
  return DEFAULT_PORT;
}
