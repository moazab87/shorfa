import { ListBucketsCommand, type S3Client } from '@aws-sdk/client-s3';
import { Injectable } from '@nestjs/common';
import { type Redis } from 'ioredis';
import { InjectRedis } from '../redis/redis.module.js';
import { InjectS3 } from '../storage/storage.module.js';
import { type Readiness } from './health.schemas.js';

const CHECK_TIMEOUT_MS = 2_000;

async function probe(check: () => Promise<unknown>): Promise<'up' | 'down'> {
  try {
    await check();
    return 'up';
  } catch {
    return 'down';
  }
}

/** Readiness of external dependencies. The database check is added with Prisma in slice F3. */
@Injectable()
export class HealthService {
  constructor(
    @InjectRedis() private readonly redis: Redis,
    @InjectS3() private readonly s3: S3Client,
  ) {}

  async readiness(): Promise<Readiness> {
    const [redis, storage] = await Promise.all([
      probe(() => this.redis.ping()),
      probe(() =>
        this.s3.send(new ListBucketsCommand({}), {
          abortSignal: AbortSignal.timeout(CHECK_TIMEOUT_MS),
        }),
      ),
    ]);
    const status = redis === 'up' && storage === 'up' ? 'ok' : 'unavailable';
    return { status, checks: { redis, storage } };
  }
}
