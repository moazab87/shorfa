import { Global, Module } from '@nestjs/common';
import { BullMqMailer } from './bullmq-mailer.js';
import { Mailer } from './mail.types.js';

@Global()
@Module({ providers: [{ provide: Mailer, useClass: BullMqMailer }], exports: [Mailer] })
export class MailModule {}
