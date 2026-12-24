/**
 * Verifikasi token Cloudflare Turnstile di server.
 * Di pengembangan lokal, jika TURNSTILE_SECRET_KEY kosong, verifikasi dilewati.
 */
export async function verifyTurnstileToken(
  token: string | undefined,
  remoteIp: string,
): Promise<{ ok: boolean; error?: string }> {
  // Turnstile dinonaktifkan kecuali TURNSTILE_ENABLED=true diatur secara eksplisit.
  if (process.env.TURNSTILE_ENABLED?.trim().toLowerCase() !== 'true') {
    return { ok: true };
  }

  const secret = process.env.TURNSTILE_SECRET_KEY?.trim();
  if (!secret) {
    if (process.env.NODE_ENV === 'production') {
      return {
        ok: false,
        error: 'Verifikasi keamanan belum dikonfigurasi di server. Hubungi admin Kompres.',
      };
    }
    return { ok: true };
  }

  if (!token || token.trim().length === 0) {
    return {
      ok: false,
      error: 'Selesaikan verifikasi keamanan terlebih dahulu sebelum masuk.',
    };
  }

  try {
    const body = new URLSearchParams({
      secret,
      response: token,
      remoteip: remoteIp,
    });
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
    });
    if (!res.ok) {
      return {
        ok: false,
        error: 'Gagal menghubungi layanan verifikasi keamanan. Coba lagi beberapa saat.',
      };
    }
    const data = (await res.json()) as { success?: boolean };
    if (!data.success) {
      return {
        ok: false,
        error: 'Verifikasi keamanan tidak valid atau kedaluwarsa. Muat ulang dan coba lagi.',
      };
    }
    return { ok: true };
  } catch {
    return {
      ok: false,
      error: 'Koneksi ke layanan verifikasi keamanan gagal. Coba lagi beberapa saat.',
    };
  }
}
