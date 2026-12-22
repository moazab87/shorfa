import { describe, expect, it } from 'vitest';
import { safeNext } from './safe-next';

describe('safeNext', () => {
  it.each([
    ['/en/account', '/en/account'],
    ['/ar', '/ar'],
    [null, '/ar/account'],
    ['https://evil.example', '/ar/account'],
    ['//evil.example', '/ar/account'],
    ['/ar//evil.example', '/ar/account'],
    ['/fr/account', '/ar/account'],
    ['/ar/account?x=1', '/ar/account'],
    ['javascript:alert(1)', '/ar/account'],
  ])('%j → %j', (next, expected) => {
    expect(safeNext(next, 'ar')).toBe(expected);
  });
});
