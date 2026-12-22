import { describe, expect, it } from 'vitest';
import { cookieOptions, sessionCookieName } from './session-cookie.js';

describe('session cookie', () => {
  it('uses the __Host- prefix when Secure', () => {
    expect(sessionCookieName(true)).toBe('__Host-sid');
    expect(sessionCookieName(false)).toBe('sid');
  });

  it('is httpOnly, SameSite=Lax, Path=/ and has no Domain', () => {
    expect(cookieOptions(true, 1000)).toEqual({
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 1000,
    });
  });
});
