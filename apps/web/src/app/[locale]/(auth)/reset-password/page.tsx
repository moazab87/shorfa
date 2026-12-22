import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ResetForm } from '@/components/auth/reset-form';
import { isLocale } from '@/lib/i18n';
import { messagesFor } from '@/messages';

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return isLocale(locale)
    ? {
        title: `${messagesFor(locale).reset.title} | ${messagesFor(locale).brand}`,
        robots: { index: false },
      }
    : {};
}

export default async function Page({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return (
    <div className="page-narrow">
      <ResetForm locale={locale} />
    </div>
  );
}
