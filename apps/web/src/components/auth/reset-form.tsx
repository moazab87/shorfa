'use client';

import { authReset } from '@shorfa/api-client';
import Link from 'next/link';
import { type FormEvent, useEffect, useState } from 'react';
import { Alert, PasswordField, SubmitButton } from '@/components/form';
import { browserApi, localeHeaders } from '@/lib/api-browser';
import { formText } from '@/lib/form-text';
import { type Locale } from '@/lib/i18n';
import { useSubmit } from '@/lib/use-submit';
import { messagesFor } from '@/messages';
import { tokenFromHash } from './token';

export function ResetForm({ locale }: { locale: Locale }) {
  const t = messagesFor(locale);
  const { state, submit } = useSubmit(t);
  const [token, setToken] = useState<string | null | undefined>(undefined);
  const [done, setDone] = useState(false);

  useEffect(() => {
    // Keep the token in memory only and remove it from the address bar. The fragment exists
    // only in the browser, so it is read after hydration.
    const token = tokenFromHash(window.location.hash);
    window.history.replaceState(null, '', window.location.pathname);
    queueMicrotask(() => setToken(token));
  }, []);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token) return;
    const password = formText(new FormData(event.currentTarget), 'password');
    if (
      await submit(() =>
        authReset({
          client: browserApi,
          headers: localeHeaders(locale),
          body: { token, password },
        }),
      )
    ) {
      setDone(true);
    }
  }

  return (
    <div className="card">
      <h1>{t.reset.title}</h1>
      {token === null && (
        <Alert kind="error">
          {t.reset.missingToken} <Link href={`/${locale}/forgot-password`}>{t.forgot.title}</Link>
        </Alert>
      )}
      {done && (
        <>
          <Alert kind="success">{t.reset.done}</Alert>
          <p>
            <Link href={`/${locale}/login`}>{t.nav.signIn}</Link>
          </p>
        </>
      )}
      {token && !done && (
        <form className="form" onSubmit={(e) => void onSubmit(e)} noValidate>
          {state.error && <Alert kind="error">{state.error}</Alert>}
          <PasswordField
            label={t.reset.newPassword}
            name="password"
            autoComplete="new-password"
            required
            hint={t.register.passwordHint}
            error={state.fields.password}
            showLabel={t.common.show}
            hideLabel={t.common.hide}
          />
          <SubmitButton
            pending={state.pending}
            label={t.reset.submit}
            workingLabel={t.common.working}
          />
        </form>
      )}
    </div>
  );
}
