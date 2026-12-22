import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { AccountForms } from '@/components/account/account-forms';
import { currentSession } from '@/lib/api-server';
import { isLocale } from '@/lib/i18n';
import { messagesFor } from '@/messages';

type Props = { params: Promise<{ locale: string }> };

export const metadata: Metadata = { robots: { index: false } };

/** Rendered per request with the visitor's cookie; the API decides who is signed in. */
export default async function AccountPage({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const session = await currentSession();
  if (!session) redirect(`/${locale}/login?next=/${locale}/account`);
  const t = messagesFor(locale);
  return (
    <div className="page">
      <h1>{t.account.title}</h1>
      <AccountForms locale={locale} me={session.me} csrfToken={session.csrfToken} />
    </div>
  );
}
