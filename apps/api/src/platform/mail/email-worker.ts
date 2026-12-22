import { Injectable, Logger, type OnApplicationShutdown, type OnModuleInit } from '@nestjs/common';
import { type Job, Worker } from 'bullmq';
import { Redis } from 'ioredis';
import nodemailer, { type Transporter } from 'nodemailer';
import { AppConfig } from '../config/app-config.js';
import { EMAIL_QUEUE, type EmailJob } from './mail.types.js';
import { renderTemplate } from './templates.js';

/** Worker side of the email queue: renders the template and sends it over SMTP. */
@Injectable()
export class EmailWorker implements OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger('EmailWorker');
  private worker?: Worker<EmailJob>;
  private readonly transport: Transporter;

  constructor(private readonly config: AppConfig) {
    const user = config.get('SMTP_USER');
    const pass = config.get('SMTP_PASSWORD');
    this.transport = nodemailer.createTransport({
      host: config.get('SMTP_HOST'),
      port: config.get('SMTP_PORT'),
      secure: config.get('SMTP_SECURE'),
      auth: user ? { user, pass } : undefined,
    });
  }

  onModuleInit(): void {
    // BullMQ requires maxRetriesPerRequest: null on worker connections.
    const connection = new Redis(this.config.get('REDIS_URL'), { maxRetriesPerRequest: null });
    connection.on('error', (err: Error) =>
      this.logger.warn({ err: err.message }, 'Worker Redis error'),
    );
    this.worker = new Worker<EmailJob>(EMAIL_QUEUE, (job) => this.process(job), {
      connection,
      concurrency: 5,
    });
    // Log the template and attempt only: the payload can contain a single-use link.
    this.worker.on('failed', (job, err) =>
      this.logger.warn(
        { template: job?.data.template, attempt: job?.attemptsMade, err: err.message },
        'Email send failed',
      ),
    );
  }

  async process(job: Job<EmailJob>): Promise<void> {
    const { template, to, locale, params } = job.data;
    const { subject, text } = renderTemplate(template, locale, params as never);
    await this.transport.sendMail({ from: this.config.get('MAIL_FROM'), to, subject, text });
    this.logger.log({ template, jobId: job.id }, 'Email sent');
  }

  async onApplicationShutdown(): Promise<void> {
    await this.worker?.close();
    this.transport.close();
  }
}
