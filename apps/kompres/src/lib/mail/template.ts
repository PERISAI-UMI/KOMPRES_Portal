const SUBJECT_PREFIX = '[Kompres]';
export const EMAIL_SECURITY_FOOTER =
  'Jangan balas dengan kata sandi. Kompres tidak pernah meminta kata sandi lewat email.';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatEmailSubject(title: string): string {
  const clean = title.trim();
  if (clean.toLowerCase().startsWith(SUBJECT_PREFIX.toLowerCase())) {
    return clean;
  }
  return `${SUBJECT_PREFIX} ${clean}`;
}

export function resolvePortalUrl(tautan: string | null | undefined): string | null {
  if (!tautan || !tautan.trim()) return null;
  const trimmed = tautan.trim();
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    return trimmed;
  }
  const origin = (process.env.APP_ORIGIN?.trim() || '').replace(/\/+$/, '');
  if (!origin) return null;
  const cleanPath = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  return `${origin}${cleanPath}`;
}

/**
 * Format email sesuai copywriting.email:
 * nama penerima, satu paragraf inti, satu tombol ke portal, tanpa lampiran, footer keamanan.
 */
export function buildNotificationEmail(params: {
  recipientName: string;
  title: string;
  body: string;
  tautan?: string | null;
}): { subject: string; text: string; html: string } {
  const subject = formatEmailSubject(params.title);
  const fullUrl = resolvePortalUrl(params.tautan);
  const greeting = `Halo ${params.recipientName.trim() || 'Pengurus'},`;

  const textLines = [greeting, '', params.body.trim()];
  if (fullUrl) {
    textLines.push('', `Buka di Portal Kompres: ${fullUrl}`);
  }
  textLines.push('', '---', EMAIL_SECURITY_FOOTER);

  const safeGreeting = escapeHtml(greeting);
  const safeBody = escapeHtml(params.body.trim()).replace(/\r?\n/g, '<br />');
  const safeFooter = escapeHtml(EMAIL_SECURITY_FOOTER);
  const buttonHtml = fullUrl
    ? `<p style="margin:24px 0;"><a href="${escapeHtml(fullUrl)}" style="display:inline-block;padding:12px 20px;background:#FFC400;color:#000000;font-weight:700;text-decoration:none;border-radius:10px;">Buka Portal Kompres</a></p>`
    : '';

  const html = `<!doctype html>
<html lang="id">
  <body style="margin:0;padding:24px;background:#000000;color:#F2F2EE;font-family:system-ui,-apple-system,sans-serif;font-size:16px;line-height:1.5;">
    <div style="max-width:560px;margin:0 auto;padding:24px;background:#121212;border:1px solid #333333;border-radius:14px;">
      <p style="margin:0 0 12px 0;font-weight:700;color:#FFC400;">Kompres PERISAI UMI</p>
      <p style="margin:0 0 12px 0;">${safeGreeting}</p>
      <p style="margin:0 0 16px 0;color:#F2F2EE;">${safeBody}</p>
      ${buttonHtml}
      <hr style="border:none;border-top:1px solid #333333;margin:20px 0;" />
      <p style="margin:0;font-size:12px;color:#A8A8A0;">${safeFooter}</p>
    </div>
  </body>
</html>`;

  return { subject, text: textLines.join('\n'), html };
}
