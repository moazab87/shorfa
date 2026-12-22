import { z } from 'zod';
import { PASSWORD_MAX_LENGTH } from './password-policy.js';

const email = z.string().trim().toLowerCase().pipe(z.email().max(254));
/** Length and common-password checks run in the service (they need context and the list). */
const password = z
  .string()
  .min(1)
  .max(PASSWORD_MAX_LENGTH * 4);
const fullName = z.string().trim().min(2).max(120);
/** Digits with an optional leading +, 8–15 digits (E.164 length); stored unverified (D01.c). */
const phone = z
  .string()
  .trim()
  .transform((value) => value.replace(/[\s-]/g, ''))
  .pipe(z.string().regex(/^\+?\d{8,15}$/));
export const localeSchema = z.enum(['ar', 'en']);
const token = z.string().min(20).max(200);

export const registerSchema = z
  .strictObject({
    fullName,
    email,
    password,
    phone: phone.optional(),
    locale: localeSchema,
    intent: z.enum(['SEEKER', 'OWNER', 'BROKER', 'COMPANY']),
    acceptTerms: z.literal(true),
    marketingOptIn: z.boolean().default(false),
  })
  .meta({ id: 'RegisterRequest' });

export const loginSchema = z.strictObject({ email, password }).meta({ id: 'LoginRequest' });

export const emailOnlySchema = z.strictObject({ email }).meta({ id: 'EmailRequest' });

export const tokenSchema = z.strictObject({ token }).meta({ id: 'TokenRequest' });

export const resetPasswordSchema = z
  .strictObject({ token, password })
  .meta({ id: 'ResetPasswordRequest' });

export const updateProfileSchema = z
  .strictObject({
    fullName: fullName.optional(),
    phone: phone.nullable().optional(),
    locale: localeSchema.optional(),
    marketingOptIn: z.boolean().optional(),
  })
  .refine((body) => Object.keys(body).length > 0, { message: 'Nothing to update' })
  .meta({ id: 'UpdateProfileRequest' });

export const changePasswordSchema = z
  .strictObject({ currentPassword: password, newPassword: password })
  .meta({ id: 'ChangePasswordRequest' });

export const changeEmailSchema = z
  .strictObject({ newEmail: email, currentPassword: password })
  .meta({ id: 'ChangeEmailRequest' });

export const meSchema = z
  .object({
    id: z.uuid(),
    email: z.email(),
    emailVerified: z.boolean(),
    fullName: z.string(),
    phone: z.string().nullable(),
    locale: localeSchema,
    intent: z.enum(['SEEKER', 'OWNER', 'BROKER', 'COMPANY']),
    marketingOptIn: z.boolean(),
    createdAt: z.iso.datetime(),
  })
  .meta({ id: 'Me' });

export const sessionResponseSchema = z
  .object({ user: meSchema, csrfToken: z.string() })
  .meta({ id: 'SessionResponse' });

export const csrfResponseSchema = z.object({ csrfToken: z.string() }).meta({ id: 'CsrfResponse' });

export const acceptedSchema = z.object({ status: z.literal('accepted') }).meta({
  id: 'Accepted',
  description: 'Request accepted; the result is sent by email if it applies.',
});

export const verifiedSchema = z.object({ status: z.literal('verified') }).meta({ id: 'Verified' });

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
export type Me = z.infer<typeof meSchema>;
