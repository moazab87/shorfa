import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { VerifyEmail } from '@/components/auth/verify-email';
import { isLocale } from '@/lib/i18n';
import { messagesFor } from '@/messages';

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return isLocale(locale)
    ? {
        title: `${messagesFor(locale).verify.title} | ${messagesFor(locale).brand}`,
        robots: { index: false },
      }
    : {};
}

export default async function Page({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return (
    <div className="page-narrow">
      <VerifyEmail locale={locale} />
    </div>
  );
}
