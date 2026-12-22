import Link from 'next/link';
import { notFound } from 'next/navigation';
import { isLocale } from '@/lib/i18n';
import { messagesFor } from '@/messages';

export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = messagesFor(locale);

  return (
    <div className="page hero">
      <h1>{t.home.title}</h1>
      <p className="lead">{t.home.body}</p>
      <Link href={`/${locale}/register`} className="button">
        {t.home.cta}
      </Link>
    </div>
  );
}
