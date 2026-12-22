'use client';

import { authLogout, meMe, type Me } from '@shorfa/api-client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { browserApi, csrfHeaders, rememberCsrf } from '@/lib/api-browser';
import { type Locale } from '@/lib/i18n';
import { messagesFor } from '@/messages';

/**
 * Signed-in state for the header, loaded in the browser so public pages stay static.
 * Only improves UX: every protection is enforced by the API (architecture §11).
 */
export function UserMenu({ locale }: { locale: Locale }) {
  const t = messagesFor(locale);
  const router = useRouter();
  const [me, setMe] = useState<Me | null | undefined>(undefined);

  useEffect(() => {
    let active = true;
    void meMe({ client: browserApi }).then(({ data }) => {
      if (active) setMe(data ?? null);
    });
    return () => {
      active = false;
    };
  }, []);

  async function signOut() {
    await authLogout({ client: browserApi, headers: await csrfHeaders() });
    rememberCsrf(undefined);
    setMe(null);
    router.push(`/${locale}`);
    router.refresh();
  }

  if (me === undefined) return null;
  if (me === null) {
    return (
      <>
        <Link href={`/${locale}/login`}>{t.nav.signIn}</Link>
        <Link href={`/${locale}/register`} className="button">
          {t.nav.signUp}
        </Link>
      </>
    );
  }
  return (
    <>
      <Link href={`/${locale}/account`}>{t.nav.account}</Link>
      <button type="button" className="link-button" onClick={() => void signOut()}>
        {t.nav.signOut}
      </button>
    </>
  );
}
