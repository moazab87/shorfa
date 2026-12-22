import { type Locale } from '@/lib/i18n';
import { ar } from './ar';
import { en, type Messages } from './en';

const catalogs: Record<Locale, Messages> = { ar, en };

export function messagesFor(locale: Locale): Messages {
  return catalogs[locale];
}

export type { Messages };
