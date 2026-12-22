import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { notFound } from 'next/navigation';
import { Shell } from '@/components/shell';
import { dirFor, isLocale, locales } from '@/lib/i18n';
import './globals.css';

export const dynamicParams = false;

export function generateStaticParams() {
  return locales.map((locale) => ({ locale }));
}

export const metadata: Metadata = {
  title: 'Shorfa | شُرفة',
  description: 'Real estate marketplace and property management for Egypt.',
};

export default async function LocaleLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();

  return (
    <html lang={locale} dir={dirFor(locale)}>
      <body>
        <Shell locale={locale}>{children}</Shell>
      </body>
    </html>
  );
}
