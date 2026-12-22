import { describe, expect, it } from 'vitest';
import { renderTemplate, type TemplateCode, type TemplateParams } from './templates.js';

const samples: { [C in TemplateCode]: TemplateParams[C] } = {
  verify_email: { name: 'Mona', link: 'https://web.test/en/verify-email#token=abc' },
  registration_attempt: { name: 'Mona', resetLink: 'https://web.test/en/forgot-password' },
  password_reset: { name: 'Mona', link: 'https://web.test/en/reset-password#token=abc' },
  password_changed: { name: 'Mona' },
  email_change_requested: { name: 'Mona', newEmail: 'new@example.test' },
  email_changed: { name: 'Mona' },
};

describe('email templates', () => {
  it.each(Object.keys(samples) as TemplateCode[])('%s renders in Arabic and English', (code) => {
    for (const locale of ['ar', 'en'] as const) {
      const { subject, text } = renderTemplate(code, locale, samples[code] as never);
      expect(subject.length).toBeGreaterThan(5);
      expect(subject).not.toMatch(/[\r\n]/); // no header injection
      expect(text).toContain('Mona');
      for (const value of Object.values(samples[code])) expect(text).toContain(value);
    }
  });

  it('Arabic templates are in Arabic', () => {
    expect(renderTemplate('verify_email', 'ar', samples.verify_email).subject).toMatch(
      /[\u0600-\u06FF]/,
    );
  });
});
