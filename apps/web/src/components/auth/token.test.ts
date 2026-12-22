import { describe, expect, it } from 'vitest';
import { tokenFromHash } from './token';

describe('tokenFromHash', () => {
  it.each([
    [
      '#token=abcdefghijklmnopqrstuvwxyz0123456789_-ABCDEFG',
      'abcdefghijklmnopqrstuvwxyz0123456789_-ABCDEFG',
    ],
    ['', null],
    ['#token=', null],
    ['#token=short', null],
    ['#token=<script>alert(1)</script>aaaaaaaaaaaaa', null],
    ['#other=abcdefghijklmnopqrstuvwxyz', null],
  ])('%j', (hash, expected) => {
    expect(tokenFromHash(hash)).toBe(expected);
  });
});
