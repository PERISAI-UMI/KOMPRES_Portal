# Perisai Kompres

Portal Kompetisi dan Prestasi UKM PERISAI UMI. Spesifikasi lengkap: `docs/perisai-kompres-web-spec.json`.

## Prasyarat

- Node.js 22+ (`nvm use`)
- pnpm (`corepack enable`) atau npm
- Turso CLI dan `sqlite3` (hanya untuk sinkronisasi skema Prisma)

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

| Perintah               | Fungsi                                                |
| :--------------------- | :---------------------------------------------------- |
| `npm run dev`          | Jalankan server lokal (`http://localhost:3000`)       |
| `npm run build`        | Build produksi Next.js                                |
| `npm run start`        | Jalankan hasil build produksi (tanpa Docker)          |
| `npm run deploy:check` | Validasi kelengkapan `.env` produksi tanpa cetak rahasia |
| `npm run lint`         | ESLint (termasuk aturan anti-slop dan a11y)           |
| `npm run typecheck`    | TypeScript di semua paket                             |
| `npm run test`         | Unit test Vitest                                      |
| `npm run e2e`          | Playwright di 360, 390, 1280 px + axe-core            |
| `npm run db:seed-test` | Buat 3 akun uji staging (`PRNTEST1`–`PRNTEST3`)       |
| `npm run db:clean-test`| Hapus bersih seluruh akun uji staging sebelum rilis   |

## Deploy Produksi (Tanpa Docker)

Aplikasi ini berjalan langsung di atas Node.js 22+ tanpa Docker. Ada dua jalur utama:

### Opsi A — VPS Linux (Node.js 22 + PM2 + Caddy + Cron)

1. **Siapkan `.env` produksi** dari `.env.example`, lalu pastikan seluruh variabel wajib terisi:
   - **Database Turso:** `TURSO_DATABASE_URL` (DB final), `TURSO_AUTH_TOKEN`
   - **Aplikasi:** `APP_ORIGIN` (`https://...`), `APP_DOMAIN`, `TZ=Asia/Makassar`
   - **Cloudflare Turnstile:** `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`
   - **Cloudflare R2:** `STORAGE_DRIVER=r2`, `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`, `R2_BUCKET_PRIVATE`, `R2_PUBLIC_BASE_URL`
   - **Email & Cron:** `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM_NAME`, `MAIL_DAILY_CAP=400`, `CRON_SECRET`

2. **Validasi env dan bersihkan akun uji** (jika sebelumnya memakai database yang sama untuk uji coba):

```bash
npm run deploy:check
npm run db:clean-test
```

3. **Pasang dependensi, generate Prisma Client, dan build produksi:**

```bash
pnpm install --frozen-lockfile
npm run db:generate
npm run build
```

4. **Jalankan dengan PM2** (memakai `deploy/ecosystem.config.cjs`, mendengarkan `127.0.0.1:3000`):

```bash
mkdir -p logs
pm2 start deploy/ecosystem.config.cjs
pm2 save
pm2 startup
```

5. **Pasang reverse proxy HTTPS (Caddy)** menggunakan `deploy/Caddyfile` dengan `APP_DOMAIN` yang sesuai, lalu verifikasi `GET https://<APP_DOMAIN>/api/health` mengembalikan `{"ok":true,"db":"up"}`.

6. **Aktifkan cron pekerja notifikasi email** tiap 5 menit sesuai `deploy/cron.example` (`POST https://<APP_DOMAIN>/api/cron/notifikasi` dengan header `Authorization: Bearer <CRON_SECRET>`).

### Opsi B — Platform Managed (mis. Vercel / Railway / Render)

- Root directory: `apps/kompres` (atau monorepo root dengan build command `npm run db:generate && npm run build`).
- Masukkan seluruh variabel `.env` produksi pada dashboard environment platform.
- Jadwalkan pemanggilan HTTP `POST /api/cron/notifikasi` setiap 5 menit dengan header `Authorization: Bearer <CRON_SECRET>`.

## Struktur

```
docs/
  perisai-kompres-web-spec.json     spesifikasi v2 (sumber kebenaran)
  erd/                              ERD lengkap + rencana fase 2-3 (Mermaid)
apps/kompres/src/
  app/
    (auth)/masuk                    login
    (pengurus)/                     ruang pengurus: / peluang lapor lomba-saya poin notifikasi profil ...
    (kompres)/kompres/              ruang Kompres: verifikasi peluang capaian kategori notifikasi ...
    (psdm)/psdm/                    ruang PSDM: penetapan-poin
    api/                            health, auth, media, berkas, cron
  features/<domain>/                schema.ts (Zod) · queries.ts · actions.ts · components/
  components/{ui,icons}/            primitif berbasis token; ikon hanya lewat icons/
  lib/{mail,storage,...}/           antarmuka pengirim email dan penyimpanan
  styles/tokens.css                 satu-satunya tempat warna, font, radius
packages/{db,auth,permissions}/     dipakai bersama
db/migrations/                      SQL aditif
deploy/                             Caddyfile, ecosystem.config.cjs (PM2), cron.example
scripts/                            check-prod-env.mjs, setup.sh, db-snapshot.sh
```

Halaman Fase 2–3 yang belum dibangun memakai komponen `Placeholder` dan menyebut fasenya.
Tabel Fase 2–3 (monev, mentoring, bantuan) belum punya kolom; foldernya sudah disiapkan.
