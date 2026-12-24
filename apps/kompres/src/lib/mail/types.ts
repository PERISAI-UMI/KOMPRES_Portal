// Pengirim email diabstraksi agar bisa pindah dari SMTP Gmail ke layanan lain hanya lewat konfigurasi.
// Spesifikasi: notifications dan stack.email
export type MailMessage = {
  to: string;
  subject: string;
  text: string;
  html?: string;
  replyTo?: string;
};

export type MailResult = { ok: true; messageId?: string } | { ok: false; error: string };

export interface MailSender {
  send(message: MailMessage): Promise<MailResult>;
}
