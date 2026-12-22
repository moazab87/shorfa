import { Injectable, Logger, type OnApplicationShutdown } from '@nestjs/common';
import { Queue } from 'bullmq';
import { Redis } from 'ioredis';
import { AppConfig } from '../config/app-config.js';
import { EMAIL_QUEUE, type EmailJob, Mailer } from './mail.types.js';

/**
 * Queues emails for the worker (ADR-0007): the request does not wait for SMTP, and failed
 * sends retry with exponential backoff. Completed jobs are removed at once because their
 * payload can hold a single-use link.
 */
@Injectable()
export class BullMqMailer extends Mailer implements OnApplicationShutdown {
  private readonly logger = new Logger('EmailQueue');
  private readonly connection: Redis;
  private readonly queue: Queue<EmailJob>;

  constructor(config: AppConfig) {
    super();
    this.connection = new Redis(config.get('REDIS_URL'), {
      lazyConnect: true,
      maxRetriesPerRequest: 1,
      connectTimeout: 2_000,
    });
    // Without a listener ioredis prints "Unhandled error event"; send() still rejects on failure.
    this.connection.on('error', (err: Error) =>
      this.logger.warn({ err: err.message }, 'Queue Redis error'),
    );
    this.queue = new Queue<EmailJob>(EMAIL_QUEUE, {
      connection: this.connection,
      defaultJobOptions: {
        attempts: 5, // ADR-0007: exponential backoff, at most 5 attempts
        backoff: { type: 'exponential', delay: 10_000 },
        removeOnComplete: true,
        removeOnFail: { age: 7 * 24 * 3600 },
      },
    });
  }

  async send(job: EmailJob): Promise<void> {
    await this.queue.add(job.template, job);
  }

  async onApplicationShutdown(): Promise<void> {
    await this.queue.close();
    if (this.connection.status !== 'wait' && this.connection.status !== 'end') {
      await this.connection.quit().catch(() => this.connection.disconnect());
    } else {
      this.connection.disconnect();
    }
  }
}
