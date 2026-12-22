/**
 * Arabic/English search normalization (architecture §8, ADR-0008). Must stay identical to the
 * SQL function `normalize_ar_en` (prisma/migrations/*_platform_baseline); a database test
 * compares both on the same inputs.
 */
const DIACRITICS_AND_TATWEEL = /[\u064B-\u065F\u0670\u0640]/g;
// Exactly JavaScript's \s set, spelled out so the SQL function can use the same class.
const WHITESPACE = /[\t\n\v\f\r \u00A0\u1680\u2000-\u200A\u2028\u2029\u202F\u205F\u3000\uFEFF]+/g;

const FROM = 'ABCDEFGHIJKLMNOPQRSTUVWXYZأإآٱىةؤئ٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹';
const TO = 'abcdefghijklmnopqrstuvwxyzاااايهوي01234567890123456789';
const MAP = new Map<string, string>(Array.from(FROM, (char, i) => [char, TO[i]!]));

export function normalizeArEn(input: string): string {
  let mapped = '';
  for (const char of input.replace(DIACRITICS_AND_TATWEEL, '')) mapped += MAP.get(char) ?? char;
  return mapped.replace(WHITESPACE, ' ').replace(/^ +| +$/g, '');
}
