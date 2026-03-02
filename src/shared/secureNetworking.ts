/**
 * Secure networking policy: TLS 1.3, HSTS, certificate validation.
 * Used by main process for all outbound HTTPS. Do not change without documenting
 * for other agents (see README IPC / Secure networking).
 */

/** Minimum TLS version for all outbound HTTPS. */
export const TLS_MIN_VERSION = 'TLSv1.3' as const;

/** HSTS: we only connect to HTTPS; prefer servers that send Strict-Transport-Security. */
export const HSTS_HEADER = 'Strict-Transport-Security';

/**
 * Secure networking policy summary (for docs/README).
 * - TLS 1.3: latest secure HTTP encryption.
 * - HSTS: HTTP Strict Transport Security — we only use HTTPS for outbound requests.
 * - Certificates: validated by default (rejectUnauthorized: true); no custom CAs unless documented.
 */

export const SECURE_NETWORKING_POLICY = {
  tlsMinVersion: TLS_MIN_VERSION,
  hsts: 'Only HTTPS for outbound traffic; HSTS respected where servers send it.',
  certificateValidation: 'Required by default for all data requests.',
} as const;
