import { SmtpMailSender } from './smtp';
import type { MailSender } from './types';

export * from './types';
export * from './template';
export { isSmtpConfigured } from './smtp';

let cachedSender: MailSender | undefined;

export function getMailSender(): MailSender {
  cachedSender ??= new SmtpMailSender();
  return cachedSender;
}
