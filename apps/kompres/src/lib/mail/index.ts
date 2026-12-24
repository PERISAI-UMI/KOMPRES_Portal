import { isResendConfigured, ResendMailSender } from './resend';
import type { MailSender } from './types';

export * from './types';
export * from './template';
export { isResendConfigured } from './resend';

export function getMailDriver(): 'resend' | 'smtp' {
  return process.env.MAIL_DRIVER?.trim().toLowerCase() === 'smtp' ? 'smtp' : 'resend';
}

export function isMailConfigured(): boolean {
  if (getMailDriver() === 'smtp') {
    return Boolean(process.env.SMTP_USER?.trim() && process.env.SMTP_PASS?.trim());
  }
  return isResendConfigured();
}

/** Alias kompatibilitas untuk pemanggil lama. */
export const isSmtpConfigured = isMailConfigured;

let cachedSender: { driver: 'resend' | 'smtp'; instance: MailSender } | undefined;

export function getMailSender(): MailSender {
  const driver = getMailDriver();
  if (cachedSender && cachedSender.driver === driver) {
    return cachedSender.instance;
  }

  if (driver === 'smtp') {
    // Lazy wrapper supaya nodemailer tidak dimuat secara statis pada runtime Cloudflare Workers.
    const lazySmtp: MailSender = {
      async send(message) {
        const { SmtpMailSender } = await import('./smtp');
        return new SmtpMailSender().send(message);
      },
    };
    cachedSender = { driver, instance: lazySmtp };
    return lazySmtp;
  }

  const instance = new ResendMailSender();
  cachedSender = { driver, instance };
  return instance;
}
