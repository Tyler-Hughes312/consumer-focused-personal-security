/**
 * Link safety check module.
 * Uses heuristics only (no data sent to third parties). See docs/link-check-privacy.md.
 */

import type { LinkCheckResult } from '../../shared/types';
import { checkHeuristics } from './heuristics';

/**
 * Check a URL for safety. Returns a result suitable for display in the UI.
 * Respects that linkSafety.enabled is a UI hint; this still runs the check
 * so the UI can show "Link check is disabled in settings" when appropriate.
 */
export function checkLink(url: string): Promise<LinkCheckResult> {
  return Promise.resolve(checkHeuristics(url));
}
