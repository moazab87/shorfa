'use client';

import { authResend, authVerifyEmail } from '@shorfa/api-client';
import Link from 'next/link';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import { Alert, Field, SubmitButton } from '@/components/form';
import { browserApi, localeHeaders } from '@/lib/api-browser';
import { formText } from '@/lib/form-text';
import { type Locale } from '@/lib/i18n';
import { useSubmit } from '@/lib/use-submit';
import { messagesFor } from '@/messages';
import { tokenFromHash } from './token';

type Status = 'working' | 'done' | 'failed';

export function VerifyEmail({ locale }: { locale: Locale }) {
  const t = messagesFor(locale);
  const [status, setStatus] = useState<Status>('working');
  const started = useRef(false);
  const resend = useSubmit(t);
  const [resent, setResent] = useState(false);

  useEffect(() => {
    if (started.current) return; // strict mode runs effects twice; the token is single use
    started.current = true;
    const token = tokenFromHash(window.location.hash);
    // Drop the token from the address bar and history.
    window.history.replaceState(null, '', window.location.pathname);
    async function verify(): Promise<Status> {
      if (!token) return 'failed';
      try {
        const { error } = await authVerifyEmail({
          client: browserApi,
          headers: localeHeaders(locale),
          body: { token },
        });
        return error ? 'failed' : 'done';
      } catch {
        return 'failed';
      }
    }
    void verify().then(setStatus);
  }, [locale]);

  async function onResend(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const email = formText(new FormData(event.currentTarget), 'email');
    const ok = await resend.submit(() =>
      authResend({ client: browserApi, headers: localeHeaders(locale), body: { email } }),
    );
    if (ok) setResent(true);
  }

  return (
    <div className="card">
      <h1>{t.verify.title}</h1>
      {status === 'working' && <Alert kind="info">{t.verify.working}</Alert>}
      {status === 'done' && (
        <>
          <Alert kind="success">{t.verify.done}</Alert>
          <p>
            <Link href={`/${locale}/account`}>{t.nav.account}</Link>
          </p>
        </>
      )}
      {status === 'failed' && (
        <>
          <Alert kind="error">{t.verify.failed}</Alert>
          <h2>{t.verify.resendTitle}</h2>
          {resent ? (
            <Alert kind="success">{t.verify.resendDone}</Alert>
          ) : (
            <form className="form" onSubmit={(e) => void onResend(e)} noValidate>
              {resend.state.error && <Alert kind="error">{resend.state.error}</Alert>}
              <Field
                label={t.common.email}
                name="email"
                type="email"
                autoComplete="email"
                required
                error={resend.state.fields.email}
              />
              <SubmitButton
                pending={resend.state.pending}
                label={t.verify.resend}
                workingLabel={t.common.working}
              />
            </form>
          )}
        </>
      )}
    </div>
  );
}
