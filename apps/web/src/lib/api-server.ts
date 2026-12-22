import 'server-only';
import { authCsrf, createClient, meMe, type Me } from '@shorfa/api-client';
import { cookies, headers } from 'next/headers';

/** Server-side API base URL (inside the deployment network; never exposed to the browser). */
export function apiInternalUrl(): string {
  return process.env.API_INTERNAL_URL ?? 'http://127.0.0.1:3001';
}

/** A client that forwards the visitor's cookies, so server components act as the visitor. */
async function serverApi() {
  const cookieHeader = (await cookies()).toString();
  const language = (await headers()).get('accept-language') ?? undefined;
  return createClient({
    baseUrl: apiInternalUrl(),
    headers: { cookie: cookieHeader, ...(language && { 'accept-language': language }) },
    cache: 'no-store',
  });
}

/** The signed-in user with their CSRF token, or null (no or expired session). */
export async function currentSession(): Promise<{ me: Me; csrfToken: string } | null> {
  const client = await serverApi();
  const [me, csrf] = await Promise.all([meMe({ client }), authCsrf({ client })]);
  if (!me.data || !csrf.data) return null;
  return { me: me.data, csrfToken: csrf.data.csrfToken };
}
