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

- `pnpm dev` jalankan lokal
- `pnpm lint` · `pnpm typecheck` · `pnpm test` · `pnpm e2e`
- `pnpm db:snapshot <nama-db-turso>` → `pnpm db:pull` → `pnpm db:generate`

## Peta rute

- Ruang pengurus: `src/app/(pengurus)/...`, ruang Kompres: `(kompres)/kompres/...`, ruang PSDM: `(psdm)/psdm/...`.
- Setiap halaman stub menyebut izin dan fasenya; isi sesuai `pages` di spesifikasi, jangan mengubah path.
- Fitur baru ditaruh di `src/features/<domain>/`: skema Zod di `schema.ts`, baca data di `queries.ts`, tulis di `actions.ts`.
- ERD: `docs/erd/erd-perisai-lengkap.mermaid`. Tabel fase 2-3 belum punya kolom; jangan menebaknya.

## Struktur

- `apps/kompres` aplikasi Next.js; fitur di `src/features/<domain>`
- `packages/db` Prisma + factory klien; `packages/auth`; `packages/permissions`
- `db/migrations` SQL aditif; `deploy/` Docker, Compose, Caddy
