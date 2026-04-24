import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import * as nodemailer from 'nodemailer';
import { getEnv } from '@/environments';

export interface SendArgs {
  to: string;
  subject: string;
  html: string;
  text: string;
}

@Injectable()
export class MailService implements OnModuleInit {
  private readonly logger = new Logger(MailService.name);
  private transporter: nodemailer.Transporter | null = null;

  onModuleInit(): void {
    const env = getEnv();
    if (!env.SMTP_HOST || !env.SMTP_USER || !env.SMTP_PASS) {
      this.logger.warn('SMTP not configured — MailService will log emails instead of sending');
      return;
    }
    this.transporter = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT ?? 465,
      secure: env.SMTP_SECURE ?? true,
      auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
    });
  }

  async send(args: SendArgs): Promise<void> {
    const env = getEnv();
    const from = env.SMTP_FROM ?? env.SMTP_USER ?? 'no-reply@flow.local';
    if (!this.transporter) {
      this.logger.log(`[mail:dry-run] to=${args.to} subject="${args.subject}"`);
      return;
    }
    await this.transporter.sendMail({
      from,
      to: args.to,
      subject: args.subject,
      text: args.text,
      html: args.html,
    });
  }
}
