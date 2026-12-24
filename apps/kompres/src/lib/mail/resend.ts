import type { MailMessage, MailResult, MailSender } from './types';

const RESEND_ENDPOINT = 'https://api.resend.com/emails';

export function isResendConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY?.trim() && process.env.MAIL_FROM_EMAIL?.trim());
}

/**
 * Pengirim email berbasis HTTP API Resend (menggunakan fetch native).
 * 100% kompatibel dengan Cloudflare Workers tanpa socket TCP SMTP / nodemailer.
 */
export class ResendMailSender implements MailSender {
  async send(message: MailMessage): Promise<MailResult> {
    const apiKey = process.env.RESEND_API_KEY?.trim();
    const fromEmail = process.env.MAIL_FROM_EMAIL?.trim();
    if (!apiKey || !fromEmail) {
      return {
        ok: false,
        error: 'Konfigurasi Resend belum lengkap (RESEND_API_KEY/MAIL_FROM_EMAIL kosong).',
      };
    }

    const fromName = process.env.MAIL_FROM_NAME?.trim() || 'Kompres PERISAI';
    const replyTo = message.replyTo ?? (process.env.MAIL_REPLY_TO?.trim() || undefined);

    const payload: Record<string, unknown> = {
      from: `${fromName} <${fromEmail}>`,
      to: [message.to],
      subject: message.subject,
      text: message.text,
    };
    if (message.html) payload.html = message.html;
    if (replyTo) payload.reply_to = replyTo;

    try {
      const response = await fetch(RESEND_ENDPOINT, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        const errorBody = await response.text().catch(() => '');
        const detail = errorBody.trim() ? `: ${errorBody.trim()}` : '';
        return {
          ok: false,
          error: `Resend HTTP ${response.status}${detail}`.slice(0, 400),
        };
      }

      const data = (await response.json().catch(() => null)) as { id?: string } | null;
      return { ok: true, messageId: data?.id };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal mengirim email lewat Resend API.';
      return { ok: false, error: msg.slice(0, 400) };
    }
  }
}
