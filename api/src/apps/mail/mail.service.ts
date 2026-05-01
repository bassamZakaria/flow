import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { google, gmail_v1 } from 'googleapis';
import { JWT } from 'google-auth-library';
import MailComposer from 'nodemailer/lib/mail-composer';
import { getEnv, isProd, isTest } from '@/environments';

export interface SendArgs {
  to: string;
  subject: string;
  html: string;
  text: string;
}

const GMAIL_SEND_SCOPE = 'https://www.googleapis.com/auth/gmail.send';

/** Sends mail via Gmail API using a Workspace service account with domain-wide delegation. */
@Injectable()
export class MailService implements OnModuleInit {
  private readonly logger = new Logger(MailService.name);
  private gmail: gmail_v1.Gmail | null = null;

  onModuleInit(): void {
    if (isTest()) return;
    const env = getEnv();

    if (!env.GOOGLE_SERVICE_ACCOUNT_JSON || !env.MAIL_FROM) {
      if (isProd()) {
        throw new Error(
          'Mail is not configured. Set GOOGLE_SERVICE_ACCOUNT_JSON and MAIL_FROM in production.',
        );
      }
      this.logger.warn('Mail not configured — outgoing mail will be skipped (dev mode).');
      return;
    }

    const { client_email, private_key } = JSON.parse(env.GOOGLE_SERVICE_ACCOUNT_JSON);
    const auth = new JWT({
      email: client_email,
      key: private_key,
      scopes: [GMAIL_SEND_SCOPE],
      subject: env.MAIL_FROM,
    });
    this.gmail = google.gmail({ version: 'v1', auth });
    this.logger.log(`Mail: Gmail API (impersonating ${env.MAIL_FROM})`);
  }

  async send(args: SendArgs): Promise<void> {
    if (isTest()) return;
    if (!this.gmail) {
      this.logger.warn(`Mail skipped: to=${args.to} subject="${args.subject}"`);
      return;
    }
    const from = getEnv().MAIL_FROM;
    const built = await new MailComposer({ from, ...args }).compile().build();
    const raw = built
      .toString('base64')
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
    await this.gmail.users.messages.send({ userId: 'me', requestBody: { raw } });
    this.logger.log(`Sent mail to=${args.to} subject="${args.subject}"`);
  }
}
