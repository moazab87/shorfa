'use client';

import { authLogin } from '@shorfa/api-client';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { type FormEvent } from 'react';
import { Alert, Field, PasswordField, SubmitButton } from '@/components/form';
import { browserApi, localeHeaders, rememberCsrf } from '@/lib/api-browser';
import { formText } from '@/lib/form-text';
import { type Locale } from '@/lib/i18n';
import { safeNext } from '@/lib/safe-next';
import { useSubmit } from '@/lib/use-submit';
import { messagesFor } from '@/messages';

export function LoginForm({ locale }: { locale: Locale }) {
  const t = messagesFor(locale);
  const router = useRouter();
  const params = useSearchParams();
  const { state, submit } = useSubmit(t);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const result = await submit(() =>
      authLogin({
        client: browserApi,
        headers: localeHeaders(locale),
        body: { email: formText(form, 'email'), password: formText(form, 'password') },
      }),
    );
    if (result && typeof result === 'object') {
      rememberCsrf(result.csrfToken);
      router.push(safeNext(params.get('next'), locale));
      router.refresh();
    }
  }

  return (
    <div className="card">
      <h1>{t.login.title}</h1>
      <form className="form" onSubmit={(e) => void onSubmit(e)} noValidate>
        {state.error && <Alert kind="error">{state.error}</Alert>}
        <Field
          label={t.common.email}
          name="email"
          type="email"
          autoComplete="email"
          required
          error={state.fields.email}
        />
        <PasswordField
          label={t.common.password}
          name="password"
          autoComplete="current-password"
          required
          error={state.fields.password}
          showLabel={t.common.show}
          hideLabel={t.common.hide}
        />
        <SubmitButton
          pending={state.pending}
          label={t.login.submit}
          workingLabel={t.common.working}
        />
        <p>
          <Link href={`/${locale}/forgot-password`}>{t.login.forgot}</Link>
        </p>
        <p className="muted">
          {t.login.noAccount} <Link href={`/${locale}/register`}>{t.nav.signUp}</Link>
        </p>
      </form>
    </div>
  );
}
