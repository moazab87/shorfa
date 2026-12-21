import { describe, expect, it } from 'vitest';
import { defaultLocale, dirFor, isLocale } from './i18n';

describe('i18n', () => {
  it('defaults to Arabic', () => {
    expect(defaultLocale).toBe('ar');
  });

  it('accepts only supported locales', () => {
    expect(isLocale('ar')).toBe(true);
    expect(isLocale('en')).toBe(true);
    expect(isLocale('fr')).toBe(false);
  });

  it('maps Arabic to RTL and English to LTR', () => {
    expect(dirFor('ar')).toBe('rtl');
    expect(dirFor('en')).toBe('ltr');
  });
});
