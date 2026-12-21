import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { type Env } from './env.schema.js';

/** Typed read access to the validated environment. Inject this instead of `ConfigService`. */
@Injectable()
export class AppConfig {
  constructor(private readonly config: ConfigService<Env, true>) {}

  get<K extends keyof Env>(key: K): Env[K] {
    return this.config.get(key, { infer: true });
  }

  get isProduction(): boolean {
    return this.get('NODE_ENV') === 'production';
  }

  /** Swagger UI is off in production unless explicitly enabled (it is public to anyone who can reach the app). */
  get openApiUiEnabled(): boolean {
    return this.get('OPENAPI_UI_ENABLED') ?? !this.isProduction;
  }
}
