/**
 * Secure networking: TLS 1.3, HSTS, certificate validation.
 * All outbound HTTPS from main process should use secureFetch.
 */

export { secureFetch } from './secureFetch';
export type { SecureFetchOptions } from './secureFetch';
