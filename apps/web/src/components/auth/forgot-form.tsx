'use client';

import { authForgot } from '@shorfa/api-client';
import Link from 'next/link';
import { type FormEvent, useState } from 'react';
import { Alert, Field, SubmitButton } from '@/components/form';
import { browserApi, localeHeaders } from '@/lib/api-browser';
import { formText } from '@/lib/form-text';
import { type Locale } from '@/lib/i18n';
import { useSubmit } from '@/lib/use-submit';
import { messagesFor } from '@/messages';

export function ForgotForm({ locale }: { locale: Locale }) {
  const t = messagesFor(locale);
  const { state, submit } = useSubmit(t);
  const [done, setDone] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const email = formText(new FormData(event.currentTarget), 'email');
    if (
      await submit(() =>
        authForgot({ client: browserApi, headers: localeHeaders(locale), body: { email } }),
      )
    ) {
      setDone(true);
    }
  }

  return (
    <div className="card">
      <h1>{t.forgot.title}</h1>
      {done ? (
        <Alert kind="success">{t.forgot.done}</Alert>
      ) : (
        <form className="form" onSubmit={(e) => void onSubmit(e)} noValidate>
          <p className="muted">{t.forgot.body}</p>
          {state.error && <Alert kind="error">{state.error}</Alert>}
          <Field
            label={t.common.email}
            name="email"
            type="email"
            autoComplete="email"
            required
            error={state.fields.email}
          />
          <SubmitButton
            pending={state.pending}
            label={t.forgot.submit}
            workingLabel={t.common.working}
          />
        </form>
      )}
      <p>
        <Link href={`/${locale}/login`}>{t.common.backToSignIn}</Link>
      </p>
    </div>
  );
}
