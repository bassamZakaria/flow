import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import * as nodemailer from 'nodemailer';
import { getEnv, isTest } from '@/environments';

export interface SendArgs {
  to: string;
  subject: string;
  html: string;
  text: string;
}

/**
 * Gmail-only mailer. Uses Gmail SMTP with an app password (requires 2FA on the
 * Google account). No dry-run, no fallback transports — boot fails loudly if
 * GMAIL_APP_PASSWORD is missing outside of tests.
 */
@Injectable()
export class MailService implements OnModuleInit {
  private readonly logger = new Logger(MailService.name);
  private transporter: nodemailer.Transporter | null = null;

  onModuleInit(): void {
    if (isTest()) {
      // Tests stub `send()` directly via jest.spyOn — no real transport needed.
      return;
    }
    const env = getEnv();
    if (!env.GMAIL_APP_PASSWORD) {
      throw new Error(
        'GMAIL_APP_PASSWORD is required. Generate one at https://myaccount.google.com/apppasswords (2FA must be enabled on the Google account).',
      );
    }
    this.transporter = nodemailer.createTransport({
      service: 'gmail',
      auth: { user: env.GMAIL_USER, pass: env.GMAIL_APP_PASSWORD },
    });
  }

  async send(args: SendArgs): Promise<void> {
    if (isTest()) {
      // Test env: no real transport. Suites that care assert via jest.spyOn(mail, 'send').
      return;
    }
    if (!this.transporter) {
      throw new Error('MailService transporter not initialised');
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
