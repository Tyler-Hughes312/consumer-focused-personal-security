/**
 * DNS security: encrypted DNS guidance and optional detection.
 * - Guidance: how to enable DoH/DoT per OS and browsers; optional ad/tracker blocking via recommended providers (Option B).
 * - Detection: best-effort check if system DNS looks like a known DoH/DoT provider.
 * Settings dns.showGuidance and dns.blockAdsTrackers are respected by the IPC layer.
 */

import { getGuidance } from './guidance';
import { getDnsStatus } from './detection';

export type { DnsGuidance, DnsStatus } from './types';
export { getGuidance, getDnsStatus };
