import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import * as nodemailer from 'nodemailer';
import { getEnv, isProd, isTest } from '@/environments';

export interface SendArgs {
  to: string;
  subject: string;
  html: string;
  text: string;
}

/**
 * Gmail-only mailer. Production must set GMAIL_APP_PASSWORD or boot fails.
 * In dev/test the transporter is left null and `send()` becomes a no-op so
 * a fresh checkout works without a Gmail app password.
 */
@Injectable()
export class MailService implements OnModuleInit {
  private readonly logger = new Logger(MailService.name);
  private transporter: nodemailer.Transporter | null = null;

  onModuleInit(): void {
    if (isTest()) return;
    const env = getEnv();
    if (!env.GMAIL_APP_PASSWORD) {
      if (isProd()) {
        throw new Error(
          'GMAIL_APP_PASSWORD is required in production. Generate one at https://myaccount.google.com/apppasswords (2FA must be enabled on the Google account).',
        );
      }
      this.logger.warn('GMAIL_APP_PASSWORD not set — outgoing mail will be skipped (dev mode).');
      return;
    }
    this.transporter = nodemailer.createTransport({
      service: 'gmail',
      auth: { user: env.GMAIL_USER, pass: env.GMAIL_APP_PASSWORD },
    });
  }

  async send(args: SendArgs): Promise<void> {
    if (isTest()) return;
    if (!this.transporter) {
      this.logger.warn(`Mail skipped (no transporter): to=${args.to} subject="${args.subject}"`);
      return;
    }
    const env = getEnv();
    const from = env.MAIL_FROM || `Flow <${env.GMAIL_USER}>`;
    await this.transporter.sendMail({
      from,
      to: args.to,
      subject: args.subject,
      text: args.text,
      html: args.html,
    });
    this.logger.log(`Sent mail to=${args.to} subject="${args.subject}"`);
  }
}
