import Link from 'next/link';
import { type ReactNode } from 'react';
import { type Locale } from '@/lib/i18n';
import { messagesFor } from '@/messages';
import { LocaleSwitch } from './locale-switch';
import { UserMenu } from './user-menu';

export function Shell({ locale, children }: { locale: Locale; children: ReactNode }) {
  const t = messagesFor(locale);
  return (
    <>
      <a href="#main" className="skip-link">
        {t.nav.skip}
      </a>
      <header className="shell-header">
        <Link href={`/${locale}`} className="brand">
          <span className="brand-mark" aria-hidden="true">
            ◠{' '}
          </span>
          {t.brand}
        </Link>
        <nav className="shell-nav" aria-label={t.nav.menu}>
          <LocaleSwitch locale={locale} />
          <UserMenu locale={locale} />
        </nav>
      </header>
      <main id="main" className="shell-main">
        {children}
      </main>
    </>
  );
}
