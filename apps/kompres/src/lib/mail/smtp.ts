import nodemailer, { type Transporter } from 'nodemailer';
import type { MailMessage, MailResult, MailSender } from './types';

export function isSmtpConfigured(): boolean {
  return Boolean(process.env.SMTP_USER?.trim() && process.env.SMTP_PASS?.trim());
}

export class SmtpMailSender implements MailSender {
  private transporter: Transporter | null = null;

  private getTransporter(): Transporter {
    if (this.transporter) return this.transporter;

    const host = process.env.SMTP_HOST?.trim() || 'smtp.gmail.com';
    const port = Number.parseInt(process.env.SMTP_PORT?.trim() || '587', 10) || 587;
    const user = process.env.SMTP_USER?.trim();
    const pass = process.env.SMTP_PASS?.trim();

    if (!user || !pass) {
      throw new Error('SMTP_USER atau SMTP_PASS belum diisi di .env');
    }

    this.transporter = nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: { user, pass },
    });

    return this.transporter;
  }

  async send(message: MailMessage): Promise<MailResult> {
    if (!isSmtpConfigured()) {
      return {
        ok: false,
        error: 'Konfigurasi SMTP belum lengkap (SMTP_USER/SMTP_PASS kosong).',
      };
    }

    try {
      const transporter = this.getTransporter();
      const fromName = process.env.MAIL_FROM_NAME?.trim() || 'Kompres PERISAI';
      const fromEmail = process.env.SMTP_USER!.trim();
      const replyTo = message.replyTo ?? (process.env.MAIL_REPLY_TO?.trim() || undefined);

      const info = await transporter.sendMail({
        from: `"${fromName}" <${fromEmail}>`,
        to: message.to,
        replyTo,
        subject: message.subject,
        text: message.text,
        html: message.html,
      });

      return { ok: true, messageId: info.messageId };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal mengirim email lewat SMTP.';
      return { ok: false, error: msg.slice(0, 400) };
    }
  }
}
