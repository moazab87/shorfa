import { type ApiLocale } from '../i18n/locale.js';

/**
 * Transactional email templates (plain text). Original Shorfa wording in Arabic and English.
 * Admin-editable templates (notification_templates) replace these with the notifications slice.
 */
export interface TemplateParams {
  verify_email: { name: string; link: string };
  registration_attempt: { name: string; resetLink: string };
  password_reset: { name: string; link: string };
  password_changed: { name: string };
  email_change_requested: { name: string; newEmail: string };
  email_changed: { name: string };
}

export type TemplateCode = keyof TemplateParams;

type Renderer<P> = (p: P) => { subject: string; text: string };

const SIGNATURE: Record<ApiLocale, string> = { ar: '— فريق شُرفة', en: '— The Shorfa team' };
const IGNORE: Record<ApiLocale, string> = {
  ar: 'إذا لم تطلب ذلك، تجاهل هذه الرسالة.',
  en: 'If you did not ask for this, you can ignore this email.',
};
const CONTACT: Record<ApiLocale, string> = {
  ar: 'إذا لم تكن أنت، غيّر كلمة المرور فوراً وتواصل معنا.',
  en: 'If this was not you, change your password now and contact us.',
};

const templates: { [C in TemplateCode]: Record<ApiLocale, Renderer<TemplateParams[C]>> } = {
  verify_email: {
    ar: (p) => ({
      subject: 'أكّد بريدك الإلكتروني في شُرفة',
      text: `مرحباً ${p.name}،\n\nلتأكيد بريدك الإلكتروني افتح الرابط التالي (صالح لمدة 24 ساعة):\n${p.link}\n\n${IGNORE.ar}\n\n${SIGNATURE.ar}`,
    }),
    en: (p) => ({
      subject: 'Confirm your email for Shorfa',
      text: `Hi ${p.name},\n\nOpen this link to confirm your email address (valid for 24 hours):\n${p.link}\n\n${IGNORE.en}\n\n${SIGNATURE.en}`,
    }),
  },
  registration_attempt: {
    ar: (p) => ({
      subject: 'محاولة تسجيل ببريدك الإلكتروني',
      text: `مرحباً ${p.name}،\n\nحاول أحدهم إنشاء حساب جديد في شُرفة ببريدك الإلكتروني، ولديك حساب بالفعل. لم نُنشئ حساباً جديداً.\n\nإذا نسيت كلمة المرور يمكنك تعيينها من هنا:\n${p.resetLink}\n\n${IGNORE.ar}\n\n${SIGNATURE.ar}`,
    }),
    en: (p) => ({
      subject: 'Someone tried to sign up with your email',
      text: `Hi ${p.name},\n\nSomeone tried to create a new Shorfa account with your email address, but you already have one. No new account was created.\n\nIf you forgot your password, you can reset it here:\n${p.resetLink}\n\n${IGNORE.en}\n\n${SIGNATURE.en}`,
    }),
  },
  password_reset: {
    ar: (p) => ({
      subject: 'إعادة تعيين كلمة المرور في شُرفة',
      text: `مرحباً ${p.name}،\n\nلتعيين كلمة مرور جديدة افتح الرابط التالي (صالح لمدة 30 دقيقة، ولمرة واحدة):\n${p.link}\n\n${IGNORE.ar}\n\n${SIGNATURE.ar}`,
    }),
    en: (p) => ({
      subject: 'Reset your Shorfa password',
      text: `Hi ${p.name},\n\nOpen this link to set a new password (valid for 30 minutes, single use):\n${p.link}\n\n${IGNORE.en}\n\n${SIGNATURE.en}`,
    }),
  },
  password_changed: {
    ar: (p) => ({
      subject: 'تم تغيير كلمة المرور',
      text: `مرحباً ${p.name}،\n\nتم تغيير كلمة مرور حسابك في شُرفة وتسجيل الخروج من الأجهزة الأخرى.\n\n${CONTACT.ar}\n\n${SIGNATURE.ar}`,
    }),
    en: (p) => ({
      subject: 'Your password was changed',
      text: `Hi ${p.name},\n\nThe password of your Shorfa account was changed and other devices were signed out.\n\n${CONTACT.en}\n\n${SIGNATURE.en}`,
    }),
  },
  email_change_requested: {
    ar: (p) => ({
      subject: 'طلب تغيير البريد الإلكتروني',
      text: `مرحباً ${p.name}،\n\nطُلب تغيير البريد الإلكتروني لحسابك في شُرفة إلى ${p.newEmail}. سيبقى بريدك الحالي فعّالاً حتى يتم تأكيد البريد الجديد.\n\n${CONTACT.ar}\n\n${SIGNATURE.ar}`,
    }),
    en: (p) => ({
      subject: 'Email change requested',
      text: `Hi ${p.name},\n\nA change of your Shorfa account email to ${p.newEmail} was requested. Your current email stays active until the new one is confirmed.\n\n${CONTACT.en}\n\n${SIGNATURE.en}`,
    }),
  },
  email_changed: {
    ar: (p) => ({
      subject: 'تم تغيير البريد الإلكتروني',
      text: `مرحباً ${p.name}،\n\nتم تغيير البريد الإلكتروني لحسابك في شُرفة. لن تصلك رسائل الحساب على هذا العنوان بعد الآن.\n\n${CONTACT.ar}\n\n${SIGNATURE.ar}`,
    }),
    en: (p) => ({
      subject: 'Your email was changed',
      text: `Hi ${p.name},\n\nThe email address of your Shorfa account was changed. Account emails will no longer be sent to this address.\n\n${CONTACT.en}\n\n${SIGNATURE.en}`,
    }),
  },
};

export function renderTemplate<C extends TemplateCode>(
  code: C,
  locale: ApiLocale,
  params: TemplateParams[C],
): { subject: string; text: string } {
  return templates[code][locale](params);
}
