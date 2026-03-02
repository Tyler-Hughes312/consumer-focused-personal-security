/**
 * Block/allow rules evaluation (Level A: monitor-only "would block").
 * Process rules: substring match on process name (case-insensitive).
 * Domain rules: substring match on remote address/host (case-insensitive).
 */

import type { ConnectionEntry, RuleEntry, RulesConfig } from './types';

function ruleMatches(rule: RuleEntry, conn: ConnectionEntry): boolean {
  const v = rule.value.trim().toLowerCase();
  if (!v) return false;
  if (rule.type === 'process') {
    return conn.processName.toLowerCase().includes(v);
  }
  // domain: match remote address (IP or hostname)
  return conn.remoteAddress.toLowerCase().includes(v);
}

function allowlistMatches(conn: ConnectionEntry, list: RuleEntry[]): boolean {
  return list.some((r) => ruleMatches(r, conn));
}

function blocklistMatches(conn: ConnectionEntry, list: RuleEntry[]): boolean {
  return list.some((r) => ruleMatches(r, conn));
}

/**
 * Returns true if this connection would be blocked by the current rules.
 * Only external connections are evaluated; local connections are never "would block".
 */
export function wouldBeBlocked(conn: ConnectionEntry, rules: RulesConfig): boolean {
  if (!conn.isExternal) return false;

  if (rules.blockByDefault) {
    return !allowlistMatches(conn, rules.allowlist);
  }

  return blocklistMatches(conn, rules.blocklist);
}
