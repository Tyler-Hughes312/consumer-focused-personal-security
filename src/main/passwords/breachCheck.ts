/**
 * Privacy-safe breach check using HIBP-style k-anonymity.
 * We hash the email with SHA-1 and send only the first 5 characters of the hash
 * to the API; the full email is never sent.
 *
 * HIBP breached-account range API (used by Firefox Monitor):
 * https://blog.mozilla.org/security/2018/06/25/scanning-breached-accounts-k-anonymity/
 * We send only the first 6 characters of the SHA-1 hash (k-anonymity).
 *
 * Outbound request uses secure fetch (TLS 1.3, certificate validation).
 */

import { createHash } from 'crypto';
import { secureFetch } from '../secureNetworking';
import type { BreachCheckResult } from '../../shared/types';

const HIBP_RANGE_PREFIX_LEN = 6;
const HIBP_RANGE_URL = 'https://haveibeenpwned.com/api/breachedaccount/range';

function sha1Hex(text: string): string {
  return createHash('sha1').update(text, 'utf8').digest('hex').toUpperCase();
}

/**
 * Check if an email appears in known breaches using k-anonymity.
 * Only the first 6 characters of the SHA-1 hash of the email are sent to the API.
 */
export async function checkBreach(email: string): Promise<BreachCheckResult> {
  const normalized = email.trim().toLowerCase();
  if (!normalized) {
    return { checked: false, message: 'Please enter an email address.' };
  }

  const fullHash = sha1Hex(normalized);
  const prefix = fullHash.slice(0, HIBP_RANGE_PREFIX_LEN);

  let res: Response;
  try {
    res = await secureFetch(`${HIBP_RANGE_URL}/${prefix}`, {
      headers: { 'User-Agent': 'PersonalSecurity-App/1.0 (k-anonymity breach check)' },
      timeoutMs: 15000,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Network error';
    return { checked: true, count: 0, message: `Could not check breaches: ${msg}. Try again later.` };
  }

  if (!res.ok) {
    if (res.status === 404) {
      return { checked: true, count: 0, message: 'No known breaches for this email.' };
    }
    return {
      checked: true,
      count: 0,
      message: `Breach check service returned ${res.status}. Try again later.`,
    };
  }

  type RangeEntry = { HashSuffix?: string; Websites?: string[] };
  let list: RangeEntry[];
  try {
    list = (await res.json()) as RangeEntry[];
  } catch {
    return { checked: true, count: 0, message: 'Invalid response from breach check. Try again later.' };
  }

  const suffix = fullHash.slice(HIBP_RANGE_PREFIX_LEN);
  const match = Array.isArray(list)
    ? list.find((e) => (e.HashSuffix ?? '').toUpperCase() === suffix)
    : undefined;

  if (!match) {
    return { checked: true, count: 0, message: 'No known breaches for this email.' };
  }

  const sites = match.Websites ?? [];
  const count = sites.length;
  const siteList = count > 0 ? sites.join(', ') : 'unknown';
  return {
    checked: true,
    count,
    message: `Found in ${count} known breach(es): ${siteList}. Change your password on those sites.`,
  };
}
