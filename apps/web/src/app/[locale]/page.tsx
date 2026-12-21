import Link from 'next/link';
import { notFound } from 'next/navigation';
import { isLocale, type Locale } from '@/lib/i18n';

const copy: Record<Locale, { title: string; body: string; switchLabel: string; other: Locale }> = {
  ar: {
    title: 'شُرفة',
    body: 'منصة عقارات وإدارة أملاك. قيد الإنشاء.',
    switchLabel: 'English',
    other: 'en',
  },
  en: {
    title: 'Shorfa',
    body: 'Real estate marketplace and property management. Under construction.',
    switchLabel: 'العربية',
    other: 'ar',
  },
};

export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = copy[locale];

  return (
    <main className="page">
      <h1>{t.title}</h1>
      <p>{t.body}</p>
      <Link href={`/${t.other}`} lang={t.other}>
        {t.switchLabel}
      </Link>
    </main>
  );
}
