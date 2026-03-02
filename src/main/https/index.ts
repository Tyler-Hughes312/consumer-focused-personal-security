/**
 * HTTPS enforcement and SSL check module.
 * - Proxy: start/stop based on settings.https.enforce; emit http-blocked / http-redirected.
 * - SSL: checkSsl(host) with cache; expose via IPC.
 */

import type { AppSettings } from '../../shared/types';
import type { HttpEnforcementEvent } from '../../shared/types';
import * as proxy from './proxy';

export type ProxyEventType = proxy.ProxyEventType;
export type OnProxyEvent = (type: ProxyEventType, payload: HttpEnforcementEvent) => void;

let currentSend: OnProxyEvent | null = null;

function onProxyEvent(type: ProxyEventType, payload: HttpEnforcementEvent): void {
  currentSend?.(type, payload);
}

export function applyEnforcement(settings: AppSettings, sendEvent: OnProxyEvent): void {
  currentSend = sendEvent;
  if (settings.https.enforce) {
    proxy.startProxy(proxy.getProxyPort(), onProxyEvent).catch(() => {
      // Port in use or other error; proxy stays stopped
    });
  } else {
    proxy.stopProxy();
  }
}

export function startEnforcement(sendEvent: OnProxyEvent): Promise<number> {
  currentSend = sendEvent;
  return proxy.startProxy(proxy.getProxyPort(), onProxyEvent);
}

export function stopEnforcement(): Promise<void> {
  currentSend = null;
  return proxy.stopProxy();
}

export function isEnforcementRunning(): boolean {
  return proxy.isProxyRunning();
}

export function getProxyPort(): number {
  return proxy.getProxyPort();
}

export { checkSsl, clearSslCache } from './sslCheck';
