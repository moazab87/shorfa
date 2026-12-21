import { Module } from '@nestjs/common';
import { SystemModule } from './platform/system/system.module.js';

/** Root module of the HTTP entrypoint. Domain modules are added slice by slice. */
@Module({ imports: [SystemModule] })
export class AppModule {}
