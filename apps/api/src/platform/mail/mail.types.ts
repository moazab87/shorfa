import { type ApiLocale } from '../i18n/locale.js';
import { type TemplateCode, type TemplateParams } from './templates.js';

export const EMAIL_QUEUE = 'email';

export type EmailJob = {
  [C in TemplateCode]: { template: C; to: string; locale: ApiLocale; params: TemplateParams[C] };
}[TemplateCode];

/** Where the API hands emails off. The HTTP app queues them; tests capture them. */
export abstract class Mailer {
  abstract send(job: EmailJob): Promise<void>;
}
