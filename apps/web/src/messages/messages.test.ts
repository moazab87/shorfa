import { describe, expect, it } from 'vitest';
import { ar } from './ar';
import { en } from './en';

function keys(value: unknown, prefix = ''): string[] {
  if (typeof value !== 'object' || value === null) return [prefix];
  return Object.entries(value).flatMap(([k, v]) => keys(v, prefix ? `${prefix}.${k}` : k));
}

describe('message catalogs', () => {
  it('Arabic and English have the same keys', () => {
    expect(keys(ar).sort()).toEqual(keys(en).sort());
  });

  it('no Arabic string is left empty or in English only', () => {
    const latinOnly = keys(ar).filter((key) => {
      const value = key
        .split('.')
        .reduce<unknown>((node, part) => (node as Record<string, unknown>)[part], ar);
      return typeof value === 'string' && !/[\u0600-\u06FF]/.test(value) && value !== 'English';
    });
    expect(latinOnly).toEqual([]);
  });
});
