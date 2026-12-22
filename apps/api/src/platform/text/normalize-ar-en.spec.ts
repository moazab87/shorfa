import { describe, expect, it } from 'vitest';
import { normalizeArEn } from './normalize-ar-en.js';

describe('normalizeArEn', () => {
  it.each([
    ['أحمد', 'احمد'],
    ['إبراهيم', 'ابراهيم'],
    ['آمنة', 'امنه'],
    ['ٱلقاهرة', 'القاهره'],
    ['مستشفى', 'مستشفي'],
    ['مؤسسة', 'موسسه'],
    ['شاطئ', 'شاطي'],
    ['مُحَمَّـــد', 'محمد'],
    ['شقة ٣ غرف ۲', 'شقه 3 غرف 2'],
    ['  New   CAIRO\u00A0Villa\t', 'new cairo villa'],
    ['ÉCOLE İstanbul', 'École İstanbul'],
    ['', ''],
  ])('%j → %j', (input, expected) => {
    expect(normalizeArEn(input)).toBe(expected);
  });

  it('only lower-cases A–Z (no locale-dependent rules)', () => {
    expect(normalizeArEn('ÄÖÜ ẞ')).toBe('ÄÖÜ ẞ');
  });
});
