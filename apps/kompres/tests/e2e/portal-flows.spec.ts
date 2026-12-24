import { execFileSync } from 'node:child_process';
import path from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const repoRoot = path.resolve(process.cwd(), '../..');
const fixtureScript = path.join(repoRoot, 'packages/db/scripts/e2e-fixture.mjs');

const TEST_PASSWORD = 'E2eKompresPassword2027!';
const PRN_PENGURUS = 'PRNE2EP1';
const PRN_TEAMMATE = 'PRNE2EP2';
const PRN_ADMIN = 'PRNE2EA1';
const PRN_INACTIVE = 'PRNE2EX1';

// Minimal valid 1x1 PNG bytes & minimal valid PDF bytes
const VALID_PNG_BUFFER = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
);
const VALID_PDF_BUFFER = Buffer.from(
  '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/MediaBox[0 0 100 100]/Parent 2 0 R>>endobj\nxref\n0 4\n0000000000 65535 f \n0000000009 00000 n \n0000000054 00000 n \n0000000105 00000 n \ntrailer<</Size 4/Root 1 0 R>>\nstartxref\n170\n%%EOF\n',
  'utf8',
);

function runFixture(command: 'setup' | 'cleanup' | 'verify', arg?: string): string {
  const args = arg ? [fixtureScript, command, arg] : [fixtureScript, command];
  return execFileSync('node', args, {
    cwd: path.join(repoRoot, 'packages/db'),
    encoding: 'utf8',
  }).trim();
}

async function checkNoSeriousA11y(page: Page) {
  const results = await new AxeBuilder({ page }).analyze();
  const serious = results.violations.filter(
    (v) => v.impact === 'serious' || v.impact === 'critical',
  );
  expect(serious).toEqual([]);
}

async function loginAs(page: Page, identifier: string, password = TEST_PASSWORD) {
  await page.goto('/masuk');
  await page.getByLabel('ID PERISAI atau email').fill(identifier);
  await page.getByLabel('Kata sandi', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Masuk' }).click();
}

test.describe('Alur E2E inti Portal Kompres (Login, RBAC, Lapor Tim, Tolak, Kirim Ulang, Verifikasi)', () => {
  test.beforeAll(() => {
    runFixture('setup');
  });

  test.afterAll(() => {
    runFixture('cleanup');
  });

  test('menolak login akun nonaktif dan memblokir non-Kompres mengakses ruang kelola dokumen', async ({
    page,
  }) => {
    // 1. Akun nonaktif ditolak
    await loginAs(page, PRN_INACTIVE);
    await expect(page.getByText(/Akun atau status keanggotaan tidak aktif/i)).toBeVisible();
    await expect(page).toHaveURL(/\/masuk$/);

    // 2. Pengurus biasa berhasil masuk ke Beranda
    await loginAs(page, PRN_PENGURUS);
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole('heading', { name: /Halo, E2E/ })).toBeVisible();
    await checkNoSeriousA11y(page);

    // 3. Pengurus biasa ditolak saat membuka /kompres & /kompres/verifikasi
    await page.goto('/kompres');
    await expect(page.getByRole('heading', { name: 'Akses terbatas untuk Kompres' })).toBeVisible();

    await page.goto('/kompres/verifikasi');
    await expect(page.getByRole('heading', { name: 'Akses terbatas untuk Kompres' })).toBeVisible();

    // 4. Pengurus biasa ditolak menghapus dokumen (403)
    const delRes = await page.request.delete('/api/berkas/tidak-ada');
    expect(delRes.status()).toBe(403);
  });

  test('lapor tim (PRN + non-PERISAI) → tolak → kirim ulang → setujui → cek poin & prestasi', async ({
    browser,
  }) => {
    test.setTimeout(240_000);
    const pengurusCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const adminCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const pengurusPage = await pengurusCtx.newPage();
    const adminPage = await adminCtx.newPage();

    const competitionTitle = '[E2E] LKTIN Nasional Pengujian 2027';

    try {
      // 1. Pengurus login dan buka wizard /lapor/baru
      await loginAs(pengurusPage, PRN_PENGURUS);
      await expect(pengurusPage).toHaveURL(/\/$/);

      await pengurusPage.goto('/lapor/baru');
      await expect(pengurusPage.getByRole('heading', { name: 'Lapor lomba' })).toBeVisible();

      // Langkah 1: Pilih lomba (manual)
      await pengurusPage.getByLabel('Judul kompetisi').fill(competitionTitle);
      await pengurusPage.getByLabel('Penyelenggara').fill('Universitas E2E Makassar');
      await pengurusPage.getByLabel('Tingkat lomba').click();
      await pengurusPage.getByRole('option', { name: 'Nasional' }).click();
      await pengurusPage.getByRole('button', { name: 'Lanjut' }).click();

      // Langkah 2: Peserta (Tim: 1 rekan PERISAI aktif + 1 rekan non-PERISAI)
      await pengurusPage.getByRole('radio', { name: /Tim/ }).click();
      await pengurusPage.getByRole('button', { name: 'Tambah anggota tim' }).click();
      await pengurusPage.getByLabel('Cari anggota PERISAI aktif').fill('E2E Rekan Tim Aktif');
      await pengurusPage.getByRole('button', { name: /E2E Rekan Tim Aktif/ }).click();
      await pengurusPage
        .getByLabel('Tambah rekan non-PERISAI')
        .fill('Budi Non-PERISAI');
      await pengurusPage.getByRole('button', { name: 'Tambah', exact: true }).click();
      await pengurusPage.getByRole('button', { name: /Selesai memilih/ }).click();
      await pengurusPage.getByRole('button', { name: 'Lanjut' }).click();

      // Langkah 3: Tahap (langsung Pemenang - Juara 1)
      await pengurusPage.getByRole('radio', { name: /Pemenang/ }).click();
      await pengurusPage.getByLabel('Kategori peringkat').click();
      await pengurusPage.getByRole('option', { name: 'Juara 1' }).click();
      await pengurusPage.getByLabel('Label peringkat tampilan').fill('Juara 1');
      await pengurusPage.getByRole('button', { name: 'Lanjut' }).click();

      // Langkah 4: Unggah sertifikat PDF + foto dokumentasi PNG
      const certInput = pengurusPage.getByLabel('Sertifikat penyelenggara');
      await certInput.setInputFiles({
        name: 'sertifikat-e2e.pdf',
        mimeType: 'application/pdf',
        buffer: VALID_PDF_BUFFER,
      });
      await expect(pengurusPage.getByText('sertifikat-e2e.pdf')).toBeVisible({ timeout: 15_000 });

      const docInput = pengurusPage.getByLabel('Foto dokumentasi kegiatan');
      await docInput.setInputFiles({
        name: 'dokumentasi-e2e.png',
        mimeType: 'image/png',
        buffer: VALID_PNG_BUFFER,
      });
      await expect(pengurusPage.getByText('dokumentasi-e2e.png')).toBeVisible({ timeout: 15_000 });

      await pengurusPage.getByRole('button', { name: 'Lanjut' }).click();

      // Langkah 5: Tinjau dan kirim
      await expect(pengurusPage.getByText(competitionTitle)).toBeVisible();
      await pengurusPage.getByRole('button', { name: 'Kirim laporan' }).click();

      await expect(pengurusPage).toHaveURL(/\/lomba-saya\/\d+$/);
      const detailUrl = pengurusPage.url();
      await expect(pengurusPage.getByText('Menunggu').first()).toBeVisible();

      // 2. Admin Kompres login, buka antrean verifikasi, lalu tolak dengan catatan
      await loginAs(adminPage, PRN_ADMIN);
      await expect(adminPage).toHaveURL(/\/$/);

      await adminPage.goto('/kompres/verifikasi');
      await expect(adminPage.getByRole('table').getByText(competitionTitle)).toBeVisible();
      const row = adminPage.locator('tr', { hasText: competitionTitle });
      await row.getByRole('link', { name: 'Tinjau' }).click();

      await expect(adminPage).toHaveURL(/\/kompres\/verifikasi\/\d+$/);
      const verifyUrl = adminPage.url();
      await checkNoSeriousA11y(adminPage);

      await adminPage.getByRole('button', { name: 'Tolak dan beri catatan' }).click();
      await adminPage
        .getByLabel('Catatan penolakan')
        .fill('Mohon pastikan nama lomba pada sertifikat terbaca dengan jelas.');
      await adminPage
        .getByRole('dialog')
        .getByRole('button', { name: 'Tolak dan beri catatan' })
        .click();

      await expect(adminPage).toHaveURL(/\/kompres\/verifikasi$/);

      // 3. Pengurus melihat catatan penolakan dan mengirim ulang
      await pengurusPage.goto(detailUrl);
      await expect(
        pengurusPage.getByText('Mohon pastikan nama lomba pada sertifikat terbaca dengan jelas.'),
      ).toBeVisible();
      await pengurusPage.getByRole('button', { name: 'Perbaiki dan kirim ulang' }).click();
      await pengurusPage.getByRole('button', { name: 'Kirim ulang' }).click();
      await expect(pengurusPage.getByText('Menunggu').first()).toBeVisible({ timeout: 15_000 });

      // 4. Admin Kompres menyetujui tahap pemenang (Juara Nasional +25)
      await adminPage.goto(verifyUrl);
      await expect(adminPage.getByText('Pratinjau poin yang akan diberikan')).toBeVisible();
      await adminPage.getByRole('button', { name: 'Setujui' }).click();
      await expect(adminPage).toHaveURL(/\/kompres\/verifikasi$/);

      // 5. Verifikasi poin (+35 untuk Ketua Tim, +25 untuk anggota PRN, 0 untuk non-PERISAI) & T_Prestasi
      const verified = JSON.parse(runFixture('verify', competitionTitle)) as {
        tahap_tertinggi: string;
        poinRows: Array<{ id_perisai: string; jenis_poin: string; poin_didapat: number }>;
        prestasiOwner: string | null;
        prestasiMembersCount: number;
      };

      expect(verified.tahap_tertinggi).toBe('pemenang');
      const leaderPoints = verified.poinRows
        .filter((p) => p.id_perisai === PRN_PENGURUS)
        .reduce((sum, p) => sum + p.poin_didapat, 0);
      const teammatePoints = verified.poinRows
        .filter((p) => p.id_perisai === PRN_TEAMMATE)
        .reduce((sum, p) => sum + p.poin_didapat, 0);

      expect(leaderPoints).toBe(35); // 25 capaian + 10 bonus Ketua Tim
      expect(teammatePoints).toBe(25); // 25 capaian penuh
      expect(verified.poinRows).toHaveLength(3); // non-PERISAI tidak dapat baris poin
      expect(verified.prestasiOwner).toBe(PRN_PENGURUS);
      expect(verified.prestasiMembersCount).toBe(3);

      // 6. Cek halaman /poin dan /notifikasi pengurus + aksesibilitas
      await pengurusPage.goto('/poin?sumber=Lomba');
      await expect(pengurusPage.getByText(competitionTitle).first()).toBeVisible();
      await checkNoSeriousA11y(pengurusPage);

      await pengurusPage.goto('/notifikasi');
      await expect(pengurusPage.getByText(/disetujui/i).first()).toBeVisible();
      await checkNoSeriousA11y(pengurusPage);
    } finally {
      await pengurusCtx.close().catch(() => {});
      await adminCtx.close().catch(() => {});
    }
  });
});
