# Perisai Kompres

Portal Kompetisi dan Prestasi UKM PERISAI UMI. Spesifikasi lengkap: `docs/perisai-kompres-web-spec.json`. Panduan pengguna (sumber buku panduan): `docs/panduan-pengguna-portal-kompres.json`.

## Stack Produksi

- **Runtime:** Cloudflare Workers via `vinext` (`@vinext/cloudflare` + `apps/kompres/wrangler.jsonc`, `apps/kompres/src/worker.ts`, `nodejs_compat`); alternatif Node.js 22+ / PM2 tetap didukung
- **Domain produksi:** `https://kompres.perisaiumi.web.id`
- **Framework:** Next.js 16.5.1 (App Router) + React 19.2 + TypeScript strict + Tailwind CSS v4
- **Database:** Turso libSQL bersama 3 sistem (53 tabel `M_`/`T_` + `_schema_migrations`), diakses lewat Prisma 7.10.1 + `@prisma/adapter-libsql/web` (`runtime = "workerd"`)
- **Penyimpanan berkas:** Backblaze B2 S3-compatible (`STORAGE_DRIVER=b2` default; alternatif Cloudflare R2 `r2` atau `local` di dev)
- **Email notifikasi:** Resend HTTP API (`MAIL_DRIVER=resend`, `MAIL_DAILY_CAP=90`; alternatif SMTP Gmail di Node via `MAIL_DRIVER=smtp`)
- **Rate limit:** Cloudflare Workers KV binding `RATE_LIMIT_KV` (otomatis fallback in-memory di lokal)

## Prasyarat

- Node.js 22+ (`nvm use`)
- pnpm (`corepack enable`) atau npm

## Mulai di Lokal

```bash
pnpm install                       # pasang dependensi monorepo

# Salin .env.example ke .env, isi TURSO_DATABASE_URL, TURSO_AUTH_TOKEN, dan STORAGE_DRIVER=local
npm run deploy:check -- --mode=local

npm run db:snapshot                # salinan SQLite lokal, khusus introspeksi
npm run db:pull                    # sinkronkan packages/db/prisma/schema.prisma
npm run db:generate

npm run dev                        # http://localhost:3000
```

## Perintah

| Perintah                                      | Fungsi                                                                     |
| :-------------------------------------------- | :------------------------------------------------------------------------- |
| `pnpm dev`                                    | Jalankan server lokal Next.js (`http://localhost:3000`)                    |
| `pnpm build`                                  | Jalankan `prisma generate` lalu build produksi Next.js                     |
| `pnpm build:vinext`                           | Jalankan `prisma generate` lalu build produksi Cloudflare Workers (vinext) |
| `pnpm start`                                  | Jalankan hasil build produksi di Node.js                                   |
| `pnpm --filter @perisai/kompres dev:vinext`   | Jalankan dev server Vite/vinext (`http://localhost:3001`)                  |
| `pnpm --filter @perisai/kompres start:vinext` | Pratinjau lokal hasil build Workers lewat Wrangler                         |
| `pnpm --filter @perisai/kompres deploy:vinext`| Deploy hasil build vinext ke Cloudflare Workers                            |
| `pnpm deploy:check`                           | Validasi kelengkapan `.env` produksi tanpa cetak rahasia                   |
| `pnpm lint`                                   | ESLint (termasuk aturan anti-slop dan a11y)                                |
| `pnpm typecheck`                              | TypeScript di semua paket                                                  |
| `pnpm format` / `pnpm format:check`           | Format / periksa format kode dengan Prettier                               |
| `pnpm test`                                   | Unit test Vitest                                                           |
| `pnpm e2e`                                    | Playwright di 360, 390, 1280 px + axe-core                                 |
| `pnpm db:migrate <path-sql>`                  | Terapkan migrasi SQL aditif ke Turso (menolak pernyataan destruktif)       |
| `pnpm db:assign-roles`                        | Tetapkan role awal modul `kompres` ke pengurus aktif secara idempoten      |
| `pnpm db:snapshot`                            | Ambil skema Turso ke SQLite lokal (`.local/snapshot.db`) untuk introspeksi |
| `pnpm db:pull` / `pnpm db:generate`           | Tarik skema ke Prisma dan generate Prisma Client (`workerd`)               |
| `pnpm db:seed-test`                           | Buat 3 akun uji staging (`PRNTEST1`–`PRNTEST3`)                            |
| `pnpm db:clean-test`                          | Hapus bersih seluruh akun uji staging sebelum rilis                        |

## Deploy Produksi

### Opsi A (Utama) — Cloudflare Workers (`vinext` + `wrangler.jsonc`)

1. **Siapkan kredensial layanan produksi** (lihat daftar lengkap di `.env.example` dan `apps/kompres/wrangler.jsonc`):
   - **Turso:** `TURSO_DATABASE_URL` (DB final), `TURSO_AUTH_TOKEN`
   - **Aplikasi:** `APP_ORIGIN` (`https://kompres.perisaiumi.web.id`), `TZ=Asia/Makassar`, `SESSION_COOKIE_NAME=kompres_session_id`
   - **Turnstile (opsional, aktif jika `TURNSTILE_ENABLED=true`):** `TURNSTILE_ENABLED`, `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`
   - **Backblaze B2:** `STORAGE_DRIVER=b2`, `B2_ENDPOINT`, `B2_REGION`, `B2_KEY_ID`, `B2_APPLICATION_KEY`, `B2_BUCKET`, `B2_BUCKET_PRIVATE`, dan opsional `B2_PUBLIC_BASE_URL`
   - **Resend & Cron:** `MAIL_DRIVER=resend`, `RESEND_API_KEY`, `MAIL_FROM_EMAIL`, `MAIL_FROM_NAME`, `MAIL_DAILY_CAP=90`, `CRON_SECRET`
   - **Revalidate dua arah (opsional):** `REVALIDATE_SECRET`, `CMS_REVALIDATE_URL`, `CMS_REVALIDATE_SECRET`

2. **Pasang secret ke Cloudflare Workers** lewat `npx wrangler secret put <NAMA>` (binding `kv_namespaces` `RATE_LIMIT_KV`, custom domain `kompres.perisaiumi.web.id`, `limits.cpu_ms: 30000`, dan Cron Trigger `*/5 * * * *` sudah dikonfigurasi di `apps/kompres/wrangler.jsonc`).

3. **Validasi env, bersihkan akun uji, dan build** sebelum rilis:

```bash
pnpm deploy:check
pnpm db:clean-test
pnpm build:vinext
```

4. **Deploy ke Workers** lewat `pnpm --filter @perisai/kompres deploy:vinext` (`vinext-cloudflare deploy --config dist/server/wrangler.json`), lalu pastikan:
   - `GET https://kompres.perisaiumi.web.id/api/health` mengembalikan `{"ok":true,"db":"up"}`
   - Cron Trigger `*/5 * * * *` (handler `scheduled()` di `apps/kompres/src/worker.ts`) memanggil `POST /api/cron/notifikasi` dengan `Authorization: Bearer <CRON_SECRET>` (mengirim antrean email Resend sekaligus mengevaluasi Treatment H+14)

### Opsi B (Alternatif) — VPS Linux Non-Docker (Node.js 22 + PM2 + Caddy + Cron)

```bash
cp .env.example .env
npm run deploy:check
pnpm install --frozen-lockfile
npm run db:generate
npm run build
mkdir -p logs
pm2 start deploy/ecosystem.config.cjs
```

Pasang reverse proxy HTTPS menggunakan `deploy/Caddyfile` dan cron 5 menitan sesuai `deploy/cron.example`.

## Struktur

```
docs/
  perisai-kompres-web-spec.json           spesifikasi v2 (sumber kebenaran)
  panduan-pengguna-portal-kompres.json    dokumentasi aksi & peran (bahan buku panduan)
  briefs/                                 brief integrasi tim Portal PSDM & Sistem Informasi
  erd/                                    ERD lengkap + rencana fase 2-3 (Mermaid)
apps/kompres/
  wrangler.jsonc                          konfigurasi Cloudflare Workers (vinext) + Cron Trigger
  vite.config.ts                          konfigurasi Vite + Cloudflare/vinext
  src/
    worker.ts                             entrypoint Workers (`fetch` + `scheduled` cron)
    app/
      (auth)/masuk                        login
      (pengurus)/                         / peluang lapor lomba-saya poin monev mentoring notifikasi profil ...
      (kompres)/kompres/                  verifikasi peluang monev rapor-merah pj-departemen mentoring capaian kategori notifikasi ...
      (psdm)/psdm/                        penetapan-poin
      api/                                health, auth, media, berkas, cron, notifikasi/terbaru, revalidate
    features/<domain>/                    schema.ts · queries.ts · actions.ts · components/
    components/{ui,icons}/                primitif berbasis token; ikon hanya lewat icons/
    lib/{mail,storage,auth,...}/          Resend/SMTP, B2/R2/local, rate-limit KV, sesi
    styles/tokens.css                     satu-satunya tempat warna, font, radius
packages/{db,auth,permissions}/           dipakai bersama (@prisma/adapter-libsql/web)
db/migrations/                            SQL aditif (Fase 1 & Fase 2)
deploy/                                   Caddyfile, ecosystem.config.cjs, cron.example (alternatif VPS)
scripts/                                  check-prod-env.mjs, setup.sh, db-snapshot.sh
```

Halaman Fase 3 (bantuan administrasi, bimtek, peringkat publik, rekap lintas periode) memakai komponen `Placeholder` dan dijadwalkan pada rilis V3.
