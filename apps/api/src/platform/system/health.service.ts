import { ListBucketsCommand, type S3Client } from '@aws-sdk/client-s3';
import { Injectable } from '@nestjs/common';
import { type Redis } from 'ioredis';
import { DatabaseService } from '../database/database.service.js';
import { InjectRedis } from '../redis/redis.module.js';
import { InjectS3 } from '../storage/storage.module.js';
import { type Readiness } from './health.schemas.js';

const CHECK_TIMEOUT_MS = 2_000;

async function probe(check: () => Promise<unknown>): Promise<'up' | 'down'> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('timeout')), CHECK_TIMEOUT_MS);
  });
  try {
    await Promise.race([check(), timeout]);
    return 'up';
  } catch {
    return 'down';
  } finally {
    clearTimeout(timer);
  }
}

/** Readiness of external dependencies. */
@Injectable()
export class HealthService {
  constructor(
    private readonly database: DatabaseService,
    @InjectRedis() private readonly redis: Redis,
    @InjectS3() private readonly s3: S3Client,
  ) {}

  async readiness(): Promise<Readiness> {
    const [database, redis, storage] = await Promise.all([
      probe(() => this.database.ping()),
      probe(() => this.redis.ping()),
      probe(() =>
        this.s3.send(new ListBucketsCommand({}), {
          abortSignal: AbortSignal.timeout(CHECK_TIMEOUT_MS),
        }),
      ),
    ]);
    const checks = { database, redis, storage };
    const status = Object.values(checks).every((state) => state === 'up') ? 'ok' : 'unavailable';
    return { status, checks };
  }
}
