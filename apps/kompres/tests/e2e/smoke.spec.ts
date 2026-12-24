import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test.describe('Smoke, redirect portal & aksesibilitas lintas viewport', () => {
  test('GET /api/health merespons sehat dengan database aktif', async ({ request }) => {
    const res = await request.get('/api/health');
    expect(res.status()).toBe(200);
    const body = (await res.json()) as { ok: boolean; db: string };
    expect(body.ok).toBe(true);
    expect(body.db).toBe('up');
  });

  test('mengakses / tanpa sesi langsung diarahkan ke /masuk tanpa overflow horizontal dan pelanggaran a11y serius', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page).toHaveURL(/\/masuk$/);
    await expect(page.getByRole('heading', { name: 'Masuk ke Portal Kompres' })).toBeVisible();

    const hasHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(hasHorizontalOverflow).toBe(false);

    const results = await new AxeBuilder({ page }).analyze();
    const serious = results.violations.filter(
      (v) => v.impact === 'serious' || v.impact === 'critical',
    );
    expect(serious).toEqual([]);
  });

  test('rute terlindungi dan API privat menolak akses tanpa sesi', async ({ page, request }) => {
    for (const protectedPath of ['/kompres', '/kompres/verifikasi', '/lapor/baru', '/peluang']) {
      await page.goto(protectedPath);
      await expect(page).toHaveURL(/\/masuk$/);
    }

    const berkasRes = await request.get('/api/berkas/tidak-ada');
    expect(berkasRes.status()).toBe(401);

    const mediaRes = await request.post('/api/media');
    expect(mediaRes.status()).toBe(401);

    const cronRes = await request.post('/api/cron/notifikasi');
    expect([401, 403, 503]).toContain(cronRes.status());
  });
});
