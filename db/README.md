# Migrasi database

Database dipakai bersama oleh Sistem Informasi, Portal PSDM, dan Kompres. Aturan:

1. Hanya SQL aditif: `CREATE TABLE IF NOT EXISTS`, `CREATE INDEX IF NOT EXISTS`, `ALTER TABLE ... ADD COLUMN`.
2. Nama berkas: `YYYY_MM_DD_deskripsi.sql`.
3. Uji di salinan: `turso db create kompres-staging --from-db <db-utama>`.
4. Periksa dengan `node db/guard.mjs sql <berkas>` (di repo sistem informasi), setelah daftar tabel
   terlindungi diperbarui ke tabel M_/T_ saat ini.
5. Terapkan: `turso db shell <db> < db/migrations/<berkas>.sql`, lalu catat di `_schema_migrations`.
6. Sinkronkan Prisma: `pnpm db:snapshot <db>` → `pnpm db:pull` → `pnpm db:generate`.

Dilarang: `prisma migrate dev`, `prisma migrate reset`, `prisma db push`.

Migrasi pertama (belum dibuat): `2026_12_xx_kompres_portal.sql`, isinya mengikuti
`docs/perisai-kompres-web-spec.json` → `database.new_tables` dan `database.alter_tables`.
