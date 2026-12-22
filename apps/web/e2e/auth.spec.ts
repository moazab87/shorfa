import { expect, test } from '@playwright/test';
import { expectAccessible, linkIn, PASSWORD, readEmail, uniqueEmail } from './support';

test.describe('identity journeys (M01-F01–F04, F07)', () => {
  test('Arabic: sign up, confirm email, sign in, edit profile, sign out', async ({ page }) => {
    const email = uniqueEmail('ar');

    await page.goto('/ar/register');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
    await expectAccessible(page);

    await page.getByLabel('الاسم بالكامل').fill('منى عادل');
    await page.getByLabel('البريد الإلكتروني').fill(email);
    await page.getByLabel('كلمة المرور', { exact: true }).fill(PASSWORD);
    await page.getByLabel('أملك عقاراً').check();

    // Terms not ticked → field error from the API (M01-F01.AC3).
    await page.getByRole('button', { name: 'إنشاء الحساب' }).click();
    await expect(page.locator('.alert-error')).toBeVisible();
    await page.getByLabel('أوافق على شروط الاستخدام وسياسة الخصوصية').check();
    await page.getByRole('button', { name: 'إنشاء الحساب' }).click();
    await expect(page.getByRole('heading', { name: 'راجع بريدك الإلكتروني' })).toBeVisible();

    const verification = await readEmail(email, 'verify-email#token=');
    await page.goto(linkIn(verification, 'ar/verify-email'));
    await expect(page.getByText('تم تأكيد بريدك الإلكتروني.')).toBeVisible();
    await expect(page).not.toHaveURL(/token=/); // removed from the address bar

    await page.goto('/ar/login');
    await page.getByLabel('البريد الإلكتروني').fill(email);
    await page.getByLabel('كلمة المرور').fill(PASSWORD);
    await page.getByRole('button', { name: 'دخول' }).click();
    await expect(page.getByRole('heading', { name: 'حسابي' })).toBeVisible();
    await expectAccessible(page);

    await page.getByLabel('الاسم بالكامل').fill('منى أحمد عادل');
    await page.getByRole('button', { name: 'حفظ التغييرات' }).click();
    await expect(page.getByText('تم الحفظ.')).toBeVisible();
    await page.reload();
    await expect(page.getByLabel('الاسم بالكامل')).toHaveValue('منى أحمد عادل');

    await page.getByRole('button', { name: 'تسجيل الخروج', exact: true }).click();
    await expect(page.getByRole('link', { name: 'تسجيل الدخول' })).toBeVisible();
    await page.goto('/ar/account');
    await expect(page).toHaveURL(/\/ar\/login\?next=/);
  });

  test('English: wrong password, password reset, sign in with the new password', async ({
    page,
    request,
  }) => {
    const email = uniqueEmail('en');
    const register = await request.post('/api/v1/auth/register', {
      data: {
        fullName: 'Omar Fathy',
        email,
        password: PASSWORD,
        locale: 'en',
        intent: 'SEEKER',
        acceptTerms: true,
      },
    });
    expect(register.status()).toBe(202);

    await page.goto('/en/login');
    await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Password').fill('not-my-password-1');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.locator('.alert-error')).toHaveText('The email or password is incorrect.');
    await expectAccessible(page);

    await page.getByRole('link', { name: 'Forgot your password?' }).click();
    await page.getByLabel('Email').fill(email);
    await page.getByRole('button', { name: 'Send reset link' }).click();
    await expect(page.getByText(/a reset link is on its way/)).toBeVisible();

    const reset = await readEmail(email, 'reset-password#token=');
    await page.goto(linkIn(reset, 'en/reset-password'));
    await page.getByLabel('New password').fill('password1234');
    await page.getByRole('button', { name: 'Save password' }).click();
    await expect(
      page.getByText('This password is too common. Choose a less predictable one.'),
    ).toBeVisible();
    await page.getByLabel('New password').fill('brand-new-lantern-77');
    await page.getByRole('button', { name: 'Save password' }).click();
    await expect(page.getByText(/Your password is changed/)).toBeVisible();

    await page.goto('/en/login');
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Password').fill('brand-new-lantern-77');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByRole('heading', { name: 'My account' })).toBeVisible();
    // Reset proved the address, so the unverified banner is gone.
    await expect(page.getByText(/Confirm your email to unlock/)).toHaveCount(0);
  });

  test('language switch keeps the page and flips direction', async ({ page }) => {
    await page.goto('/ar/forgot-password');
    await page.getByRole('link', { name: 'English' }).click();
    await expect(page).toHaveURL(/\/en\/forgot-password$/);
    await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
    await expectAccessible(page);
  });
});
