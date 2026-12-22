'use client';

import {
  authLogoutAll,
  meChangeEmail,
  meChangePassword,
  meUpdate,
  type Me,
} from '@shorfa/api-client';
import { useRouter } from 'next/navigation';
import { type FormEvent, useEffect, useState } from 'react';
import { Alert, Field, PasswordField, SubmitButton } from '@/components/form';
import { browserApi, localeHeaders, rememberCsrf } from '@/lib/api-browser';
import { formText } from '@/lib/form-text';
import { type Locale } from '@/lib/i18n';
import { useSubmit } from '@/lib/use-submit';
import { messagesFor } from '@/messages';

interface Props {
  locale: Locale;
  me: Me;
  csrfToken: string;
}

export function AccountForms({ locale, me, csrfToken }: Props) {
  const t = messagesFor(locale);
  const router = useRouter();
  const headers = { ...localeHeaders(locale), 'X-CSRF-Token': csrfToken };
  useEffect(() => rememberCsrf(csrfToken), [csrfToken]);

  const profile = useSubmit(t);
  const [profileSaved, setProfileSaved] = useState(false);
  const email = useSubmit(t);
  const [emailSent, setEmailSent] = useState(false);
  const password = useSubmit(t);
  const [passwordChanged, setPasswordChanged] = useState(false);
  const sessions = useSubmit(t);

  async function onProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setProfileSaved(false);
    const form = new FormData(event.currentTarget);
    const phone = formText(form, 'phone').trim();
    const nextLocale: Locale = form.get('locale') === 'en' ? 'en' : 'ar';
    const updated = await profile.submit(() =>
      meUpdate({
        client: browserApi,
        headers,
        body: {
          fullName: formText(form, 'fullName'),
          phone: phone || null,
          locale: nextLocale,
          marketingOptIn: form.get('marketingOptIn') === 'on',
        },
      }),
    );
    if (!updated) return;
    setProfileSaved(true);
    if (nextLocale !== locale) router.push(`/${nextLocale}/account`);
    router.refresh();
  }

  async function onEmail(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const ok = await email.submit(() =>
      meChangeEmail({
        client: browserApi,
        headers,
        body: {
          newEmail: formText(form, 'newEmail'),
          currentPassword: formText(form, 'currentPassword'),
        },
      }),
    );
    if (ok) {
      setEmailSent(true);
      formElement.reset();
    }
  }

  async function onPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const ok = await password.submit(() =>
      meChangePassword({
        client: browserApi,
        headers,
        body: {
          currentPassword: formText(form, 'currentPassword'),
          newPassword: formText(form, 'newPassword'),
        },
      }),
    );
    if (ok) {
      setPasswordChanged(true);
      formElement.reset();
    }
  }

  async function onSignOutAll() {
    if (await sessions.submit(() => authLogoutAll({ client: browserApi, headers }))) {
      rememberCsrf(undefined);
      router.push(`/${locale}/login`);
      router.refresh();
    }
  }

  return (
    <>
      {!me.emailVerified && <Alert kind="info">{t.verify.unverifiedBanner}</Alert>}

      <section className="card" aria-labelledby="profile-heading">
        <h2 id="profile-heading">{t.account.profile}</h2>
        <form className="form" onSubmit={(e) => void onProfile(e)} noValidate>
          {profile.state.error && <Alert kind="error">{profile.state.error}</Alert>}
          {profileSaved && <Alert kind="success">{t.common.saved}</Alert>}
          <Field
            label={t.register.fullName}
            name="fullName"
            defaultValue={me.fullName}
            autoComplete="name"
            error={profile.state.fields.fullName}
          />
          <Field
            label={`${t.register.phone} (${t.common.optional})`}
            name="phone"
            type="tel"
            defaultValue={me.phone ?? ''}
            autoComplete="tel"
            error={profile.state.fields.phone}
          />
          <div className="field">
            <label htmlFor="account-locale">{t.account.language}</label>
            <select id="account-locale" name="locale" defaultValue={me.locale}>
              <option value="ar">{t.languages.ar}</option>
              <option value="en">{t.languages.en}</option>
            </select>
          </div>
          <label className="checkbox">
            <input type="checkbox" name="marketingOptIn" defaultChecked={me.marketingOptIn} />
            {t.account.marketing}
          </label>
          <SubmitButton
            pending={profile.state.pending}
            label={t.account.save}
            workingLabel={t.common.working}
          />
        </form>
      </section>

      <section className="card" aria-labelledby="email-heading">
        <h2 id="email-heading">{t.account.emailSection}</h2>
        <p>
          {t.account.currentEmail}: <span className="ltr">{me.email}</span>
          {!me.emailVerified && <span className="muted"> ({t.account.unverified})</span>}
        </p>
        <form className="form" onSubmit={(e) => void onEmail(e)} noValidate>
          {email.state.error && <Alert kind="error">{email.state.error}</Alert>}
          {emailSent && <Alert kind="success">{t.account.emailChangeDone}</Alert>}
          <Field
            label={t.account.newEmail}
            name="newEmail"
            type="email"
            autoComplete="email"
            error={email.state.fields.newEmail}
          />
          <PasswordField
            label={t.account.currentPassword}
            name="currentPassword"
            autoComplete="current-password"
            error={email.state.fields.currentPassword}
            showLabel={t.common.show}
            hideLabel={t.common.hide}
          />
          <SubmitButton
            pending={email.state.pending}
            label={t.account.changeEmail}
            workingLabel={t.common.working}
          />
        </form>
      </section>

      <section className="card" aria-labelledby="password-heading">
        <h2 id="password-heading">{t.account.passwordSection}</h2>
        <form className="form" onSubmit={(e) => void onPassword(e)} noValidate>
          {password.state.error && <Alert kind="error">{password.state.error}</Alert>}
          {passwordChanged && <Alert kind="success">{t.account.passwordChanged}</Alert>}
          <PasswordField
            label={t.account.currentPassword}
            name="currentPassword"
            autoComplete="current-password"
            error={password.state.fields.currentPassword}
            showLabel={t.common.show}
            hideLabel={t.common.hide}
          />
          <PasswordField
            label={t.account.newPassword}
            name="newPassword"
            autoComplete="new-password"
            hint={t.register.passwordHint}
            error={password.state.fields.newPassword}
            showLabel={t.common.show}
            hideLabel={t.common.hide}
          />
          <SubmitButton
            pending={password.state.pending}
            label={t.account.changePassword}
            workingLabel={t.common.working}
          />
        </form>
      </section>

      <section className="card" aria-labelledby="sessions-heading">
        <h2 id="sessions-heading">{t.account.sessions}</h2>
        {sessions.state.error && <Alert kind="error">{sessions.state.error}</Alert>}
        <button
          type="button"
          className="button button-secondary"
          onClick={() => void onSignOutAll()}
          disabled={sessions.state.pending}
        >
          {t.account.signOutAll}
        </button>
      </section>
    </>
  );
}
