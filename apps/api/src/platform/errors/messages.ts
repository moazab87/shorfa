import { type ApiLocale } from '../i18n/locale.js';
import { type ErrorCode } from './error-codes.js';

/** User-facing message per error code and language. Every code must have both languages. */
export const errorMessages: Record<ErrorCode, Record<ApiLocale, string>> = {
  VALIDATION_FAILED: {
    ar: 'بعض البيانات المُدخلة غير صحيحة.',
    en: 'Some of the submitted data is invalid.',
  },
  BAD_REQUEST: { ar: 'الطلب غير صالح.', en: 'The request is invalid.' },
  UNAUTHENTICATED: { ar: 'يجب تسجيل الدخول أولاً.', en: 'You need to sign in first.' },
  FORBIDDEN: {
    ar: 'ليس لديك صلاحية لتنفيذ هذا الإجراء.',
    en: 'You do not have permission to do this.',
  },
  NOT_FOUND: { ar: 'العنصر المطلوب غير موجود.', en: 'The requested item was not found.' },
  METHOD_NOT_ALLOWED: {
    ar: 'هذا الإجراء غير مسموح على هذا العنوان.',
    en: 'This method is not allowed here.',
  },
  CONFLICT: {
    ar: 'تعذّر تنفيذ الطلب بسبب تعارض مع الحالة الحالية.',
    en: 'The request conflicts with the current state.',
  },
  PAYLOAD_TOO_LARGE: { ar: 'حجم الطلب أكبر من المسموح.', en: 'The request is too large.' },
  UNSUPPORTED_MEDIA_TYPE: {
    ar: 'نوع المحتوى غير مدعوم.',
    en: 'The content type is not supported.',
  },
  BUSINESS_RULE_VIOLATION: {
    ar: 'لا يمكن تنفيذ هذا الإجراء حالياً.',
    en: 'This action cannot be completed right now.',
  },
  RATE_LIMITED: {
    ar: 'محاولات كثيرة. حاول مرة أخرى بعد قليل.',
    en: 'Too many attempts. Please try again shortly.',
  },
  INVALID_CREDENTIALS: {
    ar: 'البريد الإلكتروني أو كلمة المرور غير صحيحة.',
    en: 'The email or password is incorrect.',
  },
  EMAIL_NOT_VERIFIED: {
    ar: 'أكّد بريدك الإلكتروني أولاً لتنفيذ هذا الإجراء.',
    en: 'Verify your email address first to do this.',
  },
  CSRF_FAILED: {
    ar: 'انتهت صلاحية الصفحة. حدّث الصفحة وحاول مرة أخرى.',
    en: 'This page has expired. Refresh it and try again.',
  },
  TOKEN_INVALID: {
    ar: 'الرابط غير صالح أو انتهت صلاحيته.',
    en: 'This link is invalid or has expired.',
  },
  IDEMPOTENCY_KEY_REQUIRED: {
    ar: 'هذا الطلب يتطلب ترويسة Idempotency-Key.',
    en: 'This request requires an Idempotency-Key header.',
  },
  IDEMPOTENCY_KEY_REUSED: {
    ar: 'مفتاح Idempotency-Key مستخدم بالفعل لطلب مختلف.',
    en: 'This Idempotency-Key was already used for a different request.',
  },
  IDEMPOTENCY_REQUEST_IN_PROGRESS: {
    ar: 'طلب بنفس المفتاح قيد التنفيذ. حاول مرة أخرى بعد قليل.',
    en: 'A request with this key is still being processed. Try again shortly.',
  },
  INTERNAL_ERROR: {
    ar: 'حدث خطأ غير متوقع. حاول مرة أخرى.',
    en: 'Something went wrong. Please try again.',
  },
  SERVICE_UNAVAILABLE: {
    ar: 'الخدمة غير متاحة مؤقتاً.',
    en: 'The service is temporarily unavailable.',
  },
};
