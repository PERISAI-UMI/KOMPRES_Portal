# Migrasi database

Database Turso libSQL dipakai bersama oleh Sistem Informasi, Portal PSDM, dan Kompres (saat ini terdiri dari **53 tabel `M_`/`T_`** + `_schema_migrations` = 54 model di `packages/db/prisma/schema.prisma`). Aturan:

1. Hanya SQL aditif: `CREATE TABLE IF NOT EXISTS`, `CREATE INDEX IF NOT EXISTS`, `ALTER TABLE ... ADD COLUMN`, dan `INSERT OR IGNORE`.
2. Nama berkas: `YYYY_MM_DD_deskripsi.sql` di `db/migrations/`.
3. Uji di salinan: `turso db create kompres-staging --from-db <db-utama>`.
4. Periksa dengan `node db/guard.mjs sql <berkas>` (di repo Sistem Informasi), setelah daftar tabel terlindungi mencakup seluruh 53 tabel `M_`/`T_` saat ini.
5. Terapkan migrasi memakai `pnpm db:migrate db/migrations/<berkas>.sql` (membaca `TURSO_DATABASE_URL` dari `.env`, otomatis menolak pernyataan destruktif `DROP`/`TRUNCATE`/`DELETE`, melewati kolom yang sudah ada, dan memeriksa `_schema_migrations`) — atau lewat `turso db shell <db> < db/migrations/<berkas>.sql`.
6. Untuk penugasan role awal modul `kompres` secara idempoten: `pnpm db:assign-roles`.
7. Sinkronkan Prisma: `pnpm db:snapshot` (membuat salinan skema lokal di `packages/db/.local/snapshot.db` tanpa memerlukan Turso CLI) → `pnpm db:pull` → `pnpm db:generate` (validasi skema: `pnpm --filter @perisai/db db:validate`).

Dilarang: `prisma migrate dev`, `prisma migrate reset`, `prisma db push`.

## Daftar migrasi di `db/migrations/`

1. **`2026_12_19_kompres_portal.sql` (Fase 1):** Menambah 9 tabel Portal Kompres (`M_Kategori_Lomba`, `M_Capaian_Lomba`, `T_Peminatan_Lomba`, `T_Partisipasi_Lomba`, `T_Partisipasi_Anggota`, `T_Partisipasi_Tahap`, `T_Partisipasi_Berkas`, `T_Poin_Lomba`, `T_Notifikasi`), kolom aditif di `T_Kompetisi` (`id_kategori`, `jenis_peserta`) dan `T_Prestasi` (`id_partisipasi`), serta seed awal `M_Role` (`KOMPRES_ADMIN`, `KOMPRES_PENGURUS`, `KOMPRES_PSDM`), 5 kategori utama `M_Kategori_Lomba`, dan 16 capaian `M_Capaian_Lomba`.
2. **`2026_12_25_kompres_fase2.sql` (Fase 2):** Menambah 10 tabel Fase 2 (`T_Monev_Sesi`, `T_Monev_Respons`, `T_Monev_Tim`, `T_Monev_Catatan_Tim`, `T_Monev_Rapor`, `T_PJ_Kompres`, `M_Mentor`, `T_Pendampingan`, `T_Sesi_Pendampingan`, `T_Tugas_Pendampingan`) serta mengaktifkan izin `kompres:monev:sensitive` pada role `KOMPRES_ADMIN`.
