/**
 * Pemanggil opsional endpoint revalidate Web Sistem Informasi (CMS).
 * Aktif hanya jika CMS_REVALIDATE_URL dan CMS_REVALIDATE_SECRET diisi di .env.
 * Gagal jaringan tidak pernah membatalkan penyimpanan peluang di Portal Kompres.
 */
export async function notifyCmsRevalidate(slug?: string): Promise<void> {
  const url = process.env.CMS_REVALIDATE_URL?.trim();
  const secret = process.env.CMS_REVALIDATE_SECRET?.trim();
  if (!url || !secret) return;

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${secret}`,
        'x-revalidate-secret': secret,
      },
      body: JSON.stringify({
        source: 'kompres',
        scope: 'peluang',
        slug: slug ?? null,
      }),
      signal: AbortSignal.timeout(4000),
    });

    if (!res.ok) {
      console.warn(`[cms-revalidate] CMS merespons HTTP ${res.status}`);
    }
  } catch (err) {
    console.warn(
      '[cms-revalidate] Gagal memicu revalidate CMS (akan tersinkron lewat cache normal):',
      err instanceof Error ? err.message : err,
    );
  }
}
