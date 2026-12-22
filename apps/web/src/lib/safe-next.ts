import { type Locale } from './i18n';

/** Only same-site paths in a known locale, so `?next=` cannot redirect to another site. */
export function safeNext(next: string | null, locale: Locale): string {
  return next && /^\/(ar|en)(\/[\w\-/]*)?$/.test(next) && !next.includes('//')
    ? next
    : `/${locale}/account`;
}
