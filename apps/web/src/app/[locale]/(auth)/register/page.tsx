import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { RegisterForm } from '@/components/auth/register-form';
import { isLocale } from '@/lib/i18n';
import { messagesFor } from '@/messages';

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return isLocale(locale)
    ? {
        title: `${messagesFor(locale).register.title} | ${messagesFor(locale).brand}`,
        robots: { index: false },
      }
    : {};
}

export default async function Page({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return (
    <div className="page-narrow">
      <RegisterForm locale={locale} />
    </div>
  );
}
