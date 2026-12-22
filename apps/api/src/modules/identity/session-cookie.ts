import { type CookieOptions, type Response } from 'express';

/** `__Host-` requires Secure, Path=/ and no Domain: the cookie cannot be set by a subdomain. */
export const sessionCookieName = (secure: boolean) => (secure ? '__Host-sid' : 'sid');

export function cookieOptions(secure: boolean, maxAgeMs: number): CookieOptions {
  return { httpOnly: true, secure, sameSite: 'lax', path: '/', maxAge: maxAgeMs };
}

export function setSessionCookie(res: Response, secure: boolean, sid: string, maxAgeMs: number) {
  res.cookie(sessionCookieName(secure), sid, cookieOptions(secure, maxAgeMs));
}

export function clearSessionCookie(res: Response, secure: boolean) {
  const { maxAge: _maxAge, ...options } = cookieOptions(secure, 0);
  res.clearCookie(sessionCookieName(secure), options);
}
