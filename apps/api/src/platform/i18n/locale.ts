export const SUPPORTED_LOCALES = ['ar', 'en'] as const;
export type ApiLocale = (typeof SUPPORTED_LOCALES)[number];

/** Arabic is the default language (D16.a). */
export const DEFAULT_LOCALE: ApiLocale = 'ar';

/**
 * Picks `ar` or `en` from an Accept-Language header, honouring q-values.
 * Region subtags are ignored (`en-GB` → `en`). Falls back to Arabic.
 */
export function resolveLocale(acceptLanguage: string | undefined): ApiLocale {
  if (!acceptLanguage) return DEFAULT_LOCALE;

  const ranked = acceptLanguage
    .split(',')
    .map((part, index) => {
      const [tag = '', ...params] = part.trim().split(';');
      const qParam = params.map((p) => p.trim()).find((p) => p.startsWith('q='));
      const q = qParam ? Number(qParam.slice(2)) : 1;
      return { lang: tag.toLowerCase().split('-')[0] ?? '', q: Number.isFinite(q) ? q : 0, index };
    })
    .filter((entry) => entry.q > 0)
    .sort((a, b) => b.q - a.q || a.index - b.index);

  const match = ranked.find((entry) =>
    (SUPPORTED_LOCALES as readonly string[]).includes(entry.lang),
  );
  return (match?.lang as ApiLocale | undefined) ?? DEFAULT_LOCALE;
}
