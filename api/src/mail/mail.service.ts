import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createTransport } from 'nodemailer';
import type { Environment } from '../config/environment.js';

export type Mail = { to: string; subject: string; text: string; html: string };

/** Any SMTP server: Mailpit in development, the one of an e-mail provider in production. */
@Injectable()
export class MailService {
  private readonly from: string;
  private readonly transport: ReturnType<typeof createTransport>;

  constructor(config: ConfigService<Environment, true>) {
    this.from = config.get('MAIL_FROM', { infer: true });
    this.transport = createTransport({
      url: config.get('SMTP_URL', { infer: true }),
      // The website waits 10 seconds for an answer of the API.
      connectionTimeout: 4_000,
      greetingTimeout: 4_000,
      socketTimeout: 8_000,
    });
  }

  async send(mail: Mail): Promise<void> {
    await this.transport.sendMail({ ...mail, from: this.from });
  }
}
