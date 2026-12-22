import { S3Client } from '@aws-sdk/client-s3';
import { Global, Inject, Module, type OnApplicationShutdown } from '@nestjs/common';
import { AppConfig } from '../config/app-config.js';

export const S3 = Symbol('S3');

export const InjectS3 = (): ParameterDecorator => Inject(S3);

class StorageLifecycle implements OnApplicationShutdown {
  constructor(@Inject(S3) private readonly s3: S3Client) {}

  onApplicationShutdown(): void {
    this.s3.destroy();
  }
}

/** S3-compatible object storage client (ADR-0009). Buckets and the media pipeline arrive in F7. */
@Global()
@Module({
  providers: [
    {
      provide: S3,
      inject: [AppConfig],
      useFactory: (config: AppConfig) =>
        new S3Client({
          endpoint: config.get('S3_ENDPOINT'),
          region: config.get('S3_REGION'),
          forcePathStyle: config.get('S3_FORCE_PATH_STYLE'),
          credentials: {
            accessKeyId: config.get('S3_ACCESS_KEY_ID'),
            secretAccessKey: config.get('S3_SECRET_ACCESS_KEY'),
          },
        }),
    },
    StorageLifecycle,
  ],
  exports: [S3],
})
export class StorageModule {}
