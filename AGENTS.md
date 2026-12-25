# Instruksi untuk asisten kode

Sebelum menulis atau mengubah kode, baca **seluruh** `docs/perisai-kompres-web-spec.json`.
File itu adalah sumber kebenaran untuk database, izin, aturan bisnis, halaman, dan desain.
Jika kode dan spesifikasi bertentangan, ikuti spesifikasi lalu laporkan pertentangannya.

## Aturan keras

- Semua nilai visual (warna, font, radius) hanya dari `apps/kompres/src/styles/tokens.css`.
- Ikon hanya diimpor lewat `apps/kompres/src/components/icons`.
- Jangan membuat tabel atau kolom di luar bagian `database` pada spesifikasi. Migrasi hanya aditif, berupa SQL di `db/migrations/`.
- Jangan jalankan `prisma migrate dev`, `prisma migrate reset`, atau `prisma db push`.
- Pemeriksaan izin dilakukan di server, bukan hanya dengan menyembunyikan tombol.
- Teks UI berbahasa Indonesia, ikuti bagian `copywriting`.
- Tanpa emoji, gradient, glassmorphism, atau kartu identik berderet di UI (lihat `design_system.anti_slop`).
- Butir di `open_decisions`: pakai nilai `default`-nya dan beri komentar `TODO(open_decision:<id>)`.

## Perintah

- `pnpm dev` jalankan lokal Next.js · `pnpm build` build Next.js · `pnpm build:vinext` build Cloudflare Workers (vinext)
- `pnpm lint` · `pnpm typecheck` · `pnpm format:check` · `pnpm test` · `pnpm e2e` · `pnpm deploy:check`
- `pnpm db:migrate <path-sql>` · `pnpm db:assign-roles` · `pnpm db:seed-test` / `pnpm db:clean-test`
- `pnpm db:snapshot` (membaca `TURSO_DATABASE_URL` di `.env`) → `pnpm db:pull` → `pnpm db:generate`

## Peta rute

- Ruang publik: `src/app/(auth)/masuk`.
- Ruang pengurus: `src/app/(pengurus)/...` (`/`, `/peluang`, `/peluang/[slug]`, `/lapor/baru`, `/lomba-saya`, `/lomba-saya/[id]`, `/poin`, `/monev`, `/mentoring`, `/notifikasi`, `/profil`; placeholder Fase 3: `/bantuan`, `/bimtek`, `/peringkat`).
- Ruang Kompres: `src/app/(kompres)/kompres/...` (`/kompres`, `/kompres/verifikasi`, `/kompres/verifikasi/[idTahap]`, `/kompres/peluang`, `/kompres/peluang/baru`, `/kompres/peluang/[id]`, `/kompres/capaian`, `/kompres/kategori`, `/kompres/notifikasi`, `/kompres/notifikasi/baru`, `/kompres/monev`, `/kompres/monev/rapor-merah`, `/kompres/pj-departemen`, `/kompres/mentoring`; placeholder Fase 3: `/kompres/bantuan`, `/kompres/rekap`).
- Ruang PSDM: `src/app/(psdm)/psdm/penetapan-poin`.
- API: `src/app/api/` (`health`, `auth/login`, `auth/logout`, `media`, `berkas/[id]`, `cron/notifikasi`, `notifikasi/terbaru`, `revalidate`).
- Fitur baru ditaruh di `src/features/<domain>/`: skema Zod di `schema.ts`, baca data di `queries.ts`, tulis di `actions.ts`, UI di `components/`.
- ERD: `docs/erd/erd-perisai-lengkap.mermaid` (53 tabel `M_`/`T_`: 34 lama + 9 Fase 1 + 10 Fase 2). Tabel Fase 3 (`T_Bantuan_Administrasi`, `T_Permohonan_Surat` di `docs/erd/erd-perisai-rencana-fase-2-3.mermaid`) belum punya kolom; jangan menebaknya.

## Struktur

- `apps/kompres` aplikasi Next.js 16.5 (target produksi Cloudflare Workers via `vinext` + `wrangler.jsonc` + `src/worker.ts`); fitur di `src/features/<domain>`
- `packages/db` Prisma 7.10 (`workerd`, `@prisma/adapter-libsql/web`) + factory klien (`getDb()`) + skrip migrasi/seed; `packages/auth` (verifikasi bcrypt, PBKDF2, legacy SHA-256); `packages/permissions`
- `db/migrations` SQL aditif (Fase 1 & Fase 2); `deploy/` alternatif VPS non-Docker (`Caddyfile`, `ecosystem.config.cjs`, `cron.example`)
