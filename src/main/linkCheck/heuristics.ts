/**
 * Heuristic checks for link safety (Option C).
 * No external API calls; no data is sent off-device.
 */

import type { LinkCheckResult } from '../../shared/types';

/** TLDs often used in phishing (free/cheap domains). */
const RISKY_TLDS = new Set([
  'tk', 'ml', 'ga', 'cf', 'gq', 'xyz', 'top', 'work', 'click', 'link',
  'info', 'biz', 'cc', 'ws', 'ru', 'cn', 'pw', 'review', 'download',
]);

/** Max subdomain parts before we flag (e.g. a.b.c.d.e = 5 parts). */
const MAX_SUBDOMAIN_PARTS = 4;

/** Hostname length threshold (often used with random-looking domains). */
const LONG_HOSTNAME_THRESHOLD = 40;

/**
 * Check a URL with heuristics only. Does not block; returns safe: false
 * with reason when patterns are suspicious so the user can double-check.
 */
export function checkHeuristics(url: string): LinkCheckResult {
  const normalized = url.trim();
  if (!normalized) {
    return { url: normalized, safe: false, reason: 'No URL provided.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(normalized.startsWith('http') ? normalized : `https://${normalized}`);
  } catch {
    return { url: normalized, safe: false, reason: 'Invalid URL; could not parse.' };
  }

  const hostname = parsed.hostname.toLowerCase();
  const parts = hostname.split('.').filter(Boolean);
  const reasons: string[] = [];

  // IP as hostname — common in phishing
  if (isLikelyIpHostname(hostname)) {
    reasons.push('URL points to an IP address instead of a domain name.');
  }

  // Too many subdomains
  if (parts.length > MAX_SUBDOMAIN_PARTS) {
    reasons.push('Unusually many subdomains.');
  }

  // Risky TLD
  const tld = parts[parts.length - 1] ?? '';
  if (RISKY_TLDS.has(tld)) {
    reasons.push('Domain uses a TLD often associated with phishing.');
  }

  // Very long hostname
  if (hostname.length > LONG_HOSTNAME_THRESHOLD) {
    reasons.push('Unusually long domain name.');
  }

  // Non-ASCII (potential homograph / punycode abuse)
  if (/[^\x00-\x7F]/.test(hostname)) {
    reasons.push('Domain contains non-ASCII characters (possible homograph).');
  }

  if (reasons.length === 0) {
    return {
      url: normalized,
      safe: true,
      reason: 'Looks safe',
      suspicious: false,
    };
  }

  return {
    url: normalized,
    safe: false,
    reason: `Suspicious pattern; double-check before clicking. ${reasons.join(' ')}`,
    suspicious: true,
  };
}

function isLikelyIpHostname(host: string): boolean {
  if (/^\[.*\]$/.test(host)) return true; // IPv6
  const segments = host.split('.');
  if (segments.length !== 4) return false;
  return segments.every((s) => /^\d+$/.test(s) && Number(s) >= 0 && Number(s) <= 255);
}
