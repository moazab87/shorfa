'use client';

import { authCsrf, createClient, type ErrorEnvelope } from '@shorfa/api-client';
import { type Locale } from './i18n';

/**
 * Browser-side API client. Calls go to the same origin (`/api/v1/…`, proxied to the API by
 * Next.js), so the session cookie stays first-party (D01.e).
 */
export const browserApi = createClient({ baseUrl: '', credentials: 'same-origin' });

let csrfToken: string | undefined;

export function rememberCsrf(token: string | undefined): void {
  csrfToken = token;
}

/** The synchronizer token for state-changing calls (architecture §12); fetched once if missing. */
export async function csrfHeaders(): Promise<Record<string, string>> {
  if (!csrfToken) {
    const { data } = await authCsrf({ client: browserApi });
    csrfToken = data?.csrfToken;
  }
  return csrfToken ? { 'X-CSRF-Token': csrfToken } : {};
}

export function localeHeaders(locale: Locale): Record<string, string> {
  return { 'Accept-Language': locale };
}

export type ApiError = ErrorEnvelope['error'];

export function isErrorEnvelope(value: unknown): value is ErrorEnvelope {
  return (
    typeof value === 'object' &&
    value !== null &&
    'error' in value &&
    typeof (value as { error: { code?: unknown } }).error.code === 'string'
  );
}
