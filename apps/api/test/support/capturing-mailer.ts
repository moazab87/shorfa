import { type EmailJob, Mailer } from '../../src/platform/mail/mail.types.js';

/** Collects emails instead of queueing them, so tests can read links and assert recipients. */
export class CapturingMailer extends Mailer {
  readonly sent: EmailJob[] = [];

  send(job: EmailJob): Promise<void> {
    this.sent.push(job);
    return Promise.resolve();
  }

  /** The latest email of `template` to `to`, if any. */
  last(template: EmailJob['template'], to?: string): EmailJob | undefined {
    return this.sent.filter((m) => m.template === template && (!to || m.to === to)).at(-1);
  }

  /** The token in the latest link of `template` to `to` (`…#token=…`). */
  token(template: EmailJob['template'], to?: string): string {
    const job = this.last(template, to);
    const link = job && 'link' in job.params ? job.params.link : undefined;
    const token = link?.split('#token=')[1];
    if (!token) throw new Error(`No ${template} link sent${to ? ` to ${to}` : ''}`);
    return token;
  }

  clear(): void {
    this.sent.length = 0;
  }
}
