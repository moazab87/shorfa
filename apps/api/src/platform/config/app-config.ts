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

  get sessionCookieSecure(): boolean {
    return this.get('SESSION_COOKIE_SECURE') ?? this.isProduction;
  }

  /** Origins allowed to send state-changing requests with cookies (CSRF Origin check). */
  get allowedOrigins(): string[] {
    return [new URL(this.get('WEB_BASE_URL')).origin, ...this.get('CSRF_EXTRA_ORIGINS')];
  }

  /** Swagger UI is off in production unless explicitly enabled (it is public to anyone who can reach the app). */
  get openApiUiEnabled(): boolean {
    return this.get('OPENAPI_UI_ENABLED') ?? !this.isProduction;
  }
}
