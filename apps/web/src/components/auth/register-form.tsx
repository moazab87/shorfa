'use client';

import { authRegister } from '@shorfa/api-client';
import Link from 'next/link';
import { type FormEvent, useState } from 'react';
import { Alert, Field, PasswordField, SubmitButton } from '@/components/form';
import { browserApi, localeHeaders } from '@/lib/api-browser';
import { formText } from '@/lib/form-text';
import { type Locale } from '@/lib/i18n';
import { useSubmit } from '@/lib/use-submit';
import { messagesFor } from '@/messages';

const INTENTS = ['SEEKER', 'OWNER', 'BROKER', 'COMPANY'] as const;

export function RegisterForm({ locale }: { locale: Locale }) {
  const t = messagesFor(locale);
  const { state, submit } = useSubmit(t);
  const [done, setDone] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const phone = formText(form, 'phone').trim();
    const result = await submit(() =>
      authRegister({
        client: browserApi,
        headers: localeHeaders(locale),
        body: {
          fullName: formText(form, 'fullName'),
          email: formText(form, 'email'),
          password: formText(form, 'password'),
          ...(phone && { phone }),
          locale: form.get('locale') === 'en' ? 'en' : 'ar',
          intent: formText(form, 'intent') as (typeof INTENTS)[number],
          // Sent as-is: when unticked the API answers with the field error (M01-F01.AC3).
          acceptTerms: (form.get('acceptTerms') === 'on') as true,
          marketingOptIn: form.get('marketingOptIn') === 'on',
        },
      }),
    );
    if (result) setDone(true);
  }

  if (done) {
    return (
      <div className="card">
        <h1>{t.register.doneTitle}</h1>
        <Alert kind="success">{t.register.doneBody}</Alert>
        <p>
          <Link href={`/${locale}/login`}>{t.nav.signIn}</Link>
        </p>
      </div>
    );
  }

  return (
    <div className="card">
      <h1>{t.register.title}</h1>
      <form className="form" onSubmit={(e) => void onSubmit(e)} noValidate>
        {state.error && <Alert kind="error">{state.error}</Alert>}
        <Field
          label={t.register.fullName}
          name="fullName"
          autoComplete="name"
          required
          error={state.fields.fullName}
        />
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
          autoComplete="new-password"
          required
          hint={t.register.passwordHint}
          error={state.fields.password}
          showLabel={t.common.show}
          hideLabel={t.common.hide}
        />
        <Field
          label={`${t.register.phone} (${t.common.optional})`}
          name="phone"
          type="tel"
          autoComplete="tel"
          error={state.fields.phone}
        />
        <div className="field">
          <label htmlFor="locale">{t.register.language}</label>
          <select id="locale" name="locale" defaultValue={locale}>
            <option value="ar">{t.languages.ar}</option>
            <option value="en">{t.languages.en}</option>
          </select>
        </div>
        <fieldset className="field">
          <legend>{t.register.intent}</legend>
          <div className="radio-group">
            {INTENTS.map((intent, i) => (
              <label key={intent} className="checkbox">
                <input type="radio" name="intent" value={intent} defaultChecked={i === 0} />
                {t.register.intents[intent]}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="field">
          <label className="checkbox">
            <input
              type="checkbox"
              name="acceptTerms"
              aria-invalid={state.fields.acceptTerms ? true : undefined}
            />
            {t.register.terms}
          </label>
          {state.fields.acceptTerms && (
            <span className="field-error">{state.fields.acceptTerms}</span>
          )}
        </div>
        <label className="checkbox">
          <input type="checkbox" name="marketingOptIn" />
          {t.register.marketing}
        </label>
        <SubmitButton
          pending={state.pending}
          label={t.register.submit}
          workingLabel={t.common.working}
        />
        <p className="muted">
          {t.register.haveAccount} <Link href={`/${locale}/login`}>{t.nav.signIn}</Link>
        </p>
      </form>
    </div>
  );
}
