'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { type Locale } from '@/lib/i18n';
import { messagesFor } from '@/messages';

/** Same page in the other language; `lang` tells assistive technology how to read the label. */
export function LocaleSwitch({ locale }: { locale: Locale }) {
  const pathname = usePathname();
  const other: Locale = locale === 'ar' ? 'en' : 'ar';
  const target = pathname.replace(/^\/(ar|en)(?=\/|$)/, `/${other}`);
  return (
    <Link href={target} lang={other} hrefLang={other}>
      {messagesFor(locale).nav.switchLanguage}
    </Link>
  );
}
