import { type DynamicModule, Global, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AppConfig } from './app-config.js';
import { envSchema } from './env.schema.js';

@Global()
@Module({})
export class AppConfigModule {
  /**
   * Reads `process.env` (plus `.env` / `../../.env` outside production) and validates it.
   * Call after the environment is final, so tests can set variables first.
   */
  static forRoot(): DynamicModule {
    const isProduction = process.env.NODE_ENV === 'production';
    return {
      module: AppConfigModule,
      imports: [
        ConfigModule.forRoot({
          ignoreEnvFile: isProduction || process.env.NODE_ENV === 'test',
          envFilePath: ['.env', '../../.env'],
          validationSchema: envSchema,
          cache: true,
        }),
      ],
      providers: [AppConfig],
      exports: [AppConfig],
    };
  }
}
