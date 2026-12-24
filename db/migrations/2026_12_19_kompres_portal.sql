-- Migrasi aditif Fase 0: Portal Kompres PERISAI UMI
-- Sumber kebenaran: docs/perisai-kompres-web-spec.json (v2.0.0)
-- Aturan: hanya CREATE TABLE IF NOT EXISTS, CREATE INDEX IF NOT EXISTS, ALTER TABLE ADD COLUMN, dan INSERT OR IGNORE.
-- TODO(open_decision:database_target): diterapkan pada salinan/staging terlebih dahulu; konfirmasi ulang sebelum migrasi produksi.

-- ============================================================================
-- 1. Tabel baru (sesuai database.create_order)
-- ============================================================================

CREATE TABLE IF NOT EXISTS M_Kategori_Lomba (
  id_kategori INTEGER PRIMARY KEY AUTOINCREMENT,
  nama_kategori TEXT NOT NULL UNIQUE,
  urutan INTEGER NOT NULL DEFAULT 0,
  is_utama INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);

CREATE TABLE IF NOT EXISTS M_Capaian_Lomba (
  id_capaian INTEGER PRIMARY KEY AUTOINCREMENT,
  kode TEXT NOT NULL UNIQUE,
  nama TEXT NOT NULL,
  tahap TEXT NOT NULL,
  poin INTEGER,
  sop_ref TEXT NOT NULL,
  is_v1 INTEGER NOT NULL DEFAULT 1,
  hanya_kategori_utama INTEGER NOT NULL DEFAULT 0,
  urutan INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1,
  diperbarui_oleh TEXT REFERENCES M_Anggota(id_perisai) ON DELETE SET NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()),
  CHECK (tahap IN ('submit', 'finalis', 'pemenang'))
);

CREATE TABLE IF NOT EXISTS T_Peminatan_Lomba (
  id_peminatan INTEGER PRIMARY KEY AUTOINCREMENT,
  id_perisai TEXT NOT NULL REFERENCES M_Anggota(id_perisai) ON DELETE CASCADE,
  -- TODO(open_decision:period_delete): mengikuti default CASCADE agar konsisten dengan tabel CMS lain
  id_periode INTEGER NOT NULL REFERENCES M_Periode(id_periode) ON DELETE CASCADE,
  id_kategori INTEGER REFERENCES M_Kategori_Lomba(id_kategori) ON DELETE RESTRICT,
  kategori_lain TEXT,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  CHECK (id_kategori IS NOT NULL OR kategori_lain IS NOT NULL),
  UNIQUE (id_perisai, id_periode, id_kategori)
);

CREATE TABLE IF NOT EXISTS T_Partisipasi_Lomba (
  id_partisipasi INTEGER PRIMARY KEY AUTOINCREMENT,
  id_kompetisi INTEGER REFERENCES T_Kompetisi(id_kompetisi) ON DELETE SET NULL,
  -- TODO(open_decision:period_delete): mengikuti default CASCADE agar konsisten dengan tabel CMS lain
  id_periode INTEGER NOT NULL REFERENCES M_Periode(id_periode) ON DELETE CASCADE,
  id_pelapor TEXT REFERENCES M_Anggota(id_perisai) ON DELETE SET NULL,
  id_departemen INTEGER REFERENCES M_Departemen(id_departemen) ON DELETE SET NULL,
  jenis_peserta TEXT NOT NULL,
  judul_kompetisi TEXT NOT NULL,
  id_kategori INTEGER REFERENCES M_Kategori_Lomba(id_kategori) ON DELETE RESTRICT,
  kategori_lain TEXT,
  tingkat TEXT NOT NULL,
  penyelenggara TEXT,
  judul_karya TEXT,
  tahap_tertinggi TEXT,
  jenis_kegiatan TEXT NOT NULL DEFAULT 'lomba',
  status_partisipasi TEXT NOT NULL DEFAULT 'berjalan',
  alasan_mundur TEXT,
  mode_pelaksanaan TEXT,
  luar_kota INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()),
  CHECK (jenis_peserta IN ('individu', 'tim')),
  CHECK (tingkat IN ('Universitas', 'Regional', 'Nasional', 'Internasional')),
  CHECK (tahap_tertinggi IS NULL OR tahap_tertinggi IN ('submit', 'finalis', 'pemenang')),
  CHECK (id_kategori IS NOT NULL OR kategori_lain IS NOT NULL),
  CHECK (jenis_kegiatan IN ('lomba', 'beasiswa', 'pendanaan')),
  CHECK (status_partisipasi IN ('berjalan', 'selesai', 'mundur')),
  CHECK (mode_pelaksanaan IS NULL OR mode_pelaksanaan IN ('luring', 'daring'))
);

CREATE INDEX IF NOT EXISTS idx_t_partisipasi_lomba_periode_dept
  ON T_Partisipasi_Lomba(id_periode, id_departemen);
CREATE INDEX IF NOT EXISTS idx_t_partisipasi_lomba_pelapor
  ON T_Partisipasi_Lomba(id_pelapor);
CREATE INDEX IF NOT EXISTS idx_t_partisipasi_lomba_kompetisi
  ON T_Partisipasi_Lomba(id_kompetisi);

CREATE TABLE IF NOT EXISTS T_Partisipasi_Anggota (
  id_partisipasi_anggota INTEGER PRIMARY KEY AUTOINCREMENT,
  id_partisipasi INTEGER NOT NULL REFERENCES T_Partisipasi_Lomba(id_partisipasi) ON DELETE CASCADE,
  id_perisai TEXT REFERENCES M_Anggota(id_perisai) ON DELETE SET NULL,
  nama_anggota TEXT NOT NULL,
  peran TEXT NOT NULL DEFAULT 'Anggota',
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  CHECK (peran IN ('Ketua Tim', 'Anggota')),
  UNIQUE (id_partisipasi, id_perisai)
);

CREATE INDEX IF NOT EXISTS idx_t_partisipasi_anggota_perisai
  ON T_Partisipasi_Anggota(id_perisai);

CREATE TABLE IF NOT EXISTS T_Partisipasi_Tahap (
  id_tahap INTEGER PRIMARY KEY AUTOINCREMENT,
  id_partisipasi INTEGER NOT NULL REFERENCES T_Partisipasi_Lomba(id_partisipasi) ON DELETE CASCADE,
  tahap TEXT NOT NULL,
  tanggal TEXT NOT NULL,
  kode_peringkat TEXT,
  label_peringkat TEXT,
  status_verifikasi TEXT NOT NULL DEFAULT 'menunggu',
  catatan_verifikasi TEXT,
  dilaporkan_oleh TEXT REFERENCES M_Anggota(id_perisai) ON DELETE SET NULL,
  diverifikasi_oleh TEXT REFERENCES M_Anggota(id_perisai) ON DELETE SET NULL,
  diverifikasi_pada INTEGER,
  id_capaian INTEGER REFERENCES M_Capaian_Lomba(id_capaian) ON DELETE SET NULL,
  status_poin TEXT NOT NULL DEFAULT 'belum',
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()),
  CHECK (tahap IN ('submit', 'finalis', 'pemenang')),
  CHECK (status_verifikasi IN ('menunggu', 'terverifikasi', 'ditolak')),
  CHECK (kode_peringkat IS NULL OR kode_peringkat IN ('juara_1', 'juara_2', 'juara_3', 'juara_harapan', 'penghargaan_khusus')),
  CHECK (tahap <> 'pemenang' OR (kode_peringkat IS NOT NULL AND label_peringkat IS NOT NULL)),
  CHECK (status_poin IN ('belum', 'diberikan', 'menunggu_penetapan', 'tidak_ada')),
  UNIQUE (id_partisipasi, tahap)
);

CREATE INDEX IF NOT EXISTS idx_t_partisipasi_tahap_status_created
  ON T_Partisipasi_Tahap(status_verifikasi, created_at);

CREATE TABLE IF NOT EXISTS T_Partisipasi_Berkas (
  id_berkas INTEGER PRIMARY KEY AUTOINCREMENT,
  id_tahap INTEGER NOT NULL REFERENCES T_Partisipasi_Tahap(id_tahap) ON DELETE CASCADE,
  -- TODO(open_decision:media_restrict): RESTRICT melindungi bukti lomba dari penghapusan lewat Galeri CMS
  id_media TEXT NOT NULL REFERENCES T_Media(id_media) ON DELETE RESTRICT,
  jenis_berkas TEXT NOT NULL,
  urutan INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  CHECK (jenis_berkas IN ('pamflet', 'bukti_submit', 'bukti_finalis', 'sertifikat', 'karya', 'dokumentasi'))
);

CREATE INDEX IF NOT EXISTS idx_t_partisipasi_berkas_tahap
  ON T_Partisipasi_Berkas(id_tahap);

CREATE TABLE IF NOT EXISTS T_Poin_Lomba (
  id_poin INTEGER PRIMARY KEY AUTOINCREMENT,
  id_perisai TEXT NOT NULL REFERENCES M_Anggota(id_perisai) ON DELETE CASCADE,
  -- TODO(open_decision:period_delete): mengikuti default CASCADE agar konsisten dengan tabel CMS lain
  id_periode INTEGER NOT NULL REFERENCES M_Periode(id_periode) ON DELETE CASCADE,
  id_partisipasi INTEGER NOT NULL REFERENCES T_Partisipasi_Lomba(id_partisipasi) ON DELETE CASCADE,
  id_tahap INTEGER NOT NULL REFERENCES T_Partisipasi_Tahap(id_tahap) ON DELETE CASCADE,
  id_capaian INTEGER REFERENCES M_Capaian_Lomba(id_capaian) ON DELETE SET NULL,
  jenis_poin TEXT NOT NULL DEFAULT 'capaian',
  poin_didapat INTEGER NOT NULL,
  keterangan TEXT NOT NULL,
  dicatat_oleh TEXT REFERENCES M_Anggota(id_perisai) ON DELETE SET NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  CHECK (jenis_poin IN ('capaian', 'bonus_ketua_tim', 'penetapan_psdm')),
  UNIQUE (id_tahap, id_perisai, jenis_poin)
);

CREATE INDEX IF NOT EXISTS idx_t_poin_lomba_periode_perisai
  ON T_Poin_Lomba(id_periode, id_perisai);
CREATE UNIQUE INDEX IF NOT EXISTS uq_t_poin_lomba_bonus_ketua
  ON T_Poin_Lomba(id_partisipasi, id_perisai)
  WHERE jenis_poin = 'bonus_ketua_tim';

CREATE TABLE IF NOT EXISTS T_Notifikasi (
  id_notifikasi INTEGER PRIMARY KEY AUTOINCREMENT,
  id_perisai TEXT REFERENCES M_Anggota(id_perisai) ON DELETE SET NULL,
  email_tujuan TEXT,
  kanal TEXT NOT NULL,
  jenis TEXT NOT NULL,
  judul TEXT NOT NULL,
  isi TEXT NOT NULL,
  tautan TEXT,
  prioritas INTEGER NOT NULL DEFAULT 5,
  status TEXT NOT NULL DEFAULT 'antre',
  percobaan INTEGER NOT NULL DEFAULT 0,
  pesan_error TEXT,
  jadwal_kirim INTEGER NOT NULL DEFAULT (unixepoch()),
  dikirim_pada INTEGER,
  dibaca_pada INTEGER,
  dedup_key TEXT,
  dibuat_oleh TEXT REFERENCES M_Anggota(id_perisai) ON DELETE SET NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  CHECK (kanal IN ('email', 'portal')),
  CHECK (status IN ('antre', 'terkirim', 'gagal', 'dibatalkan')),
  UNIQUE (dedup_key, kanal, id_perisai)
);

CREATE INDEX IF NOT EXISTS idx_t_notifikasi_kanal_status_jadwal
  ON T_Notifikasi(kanal, status, jadwal_kirim);
CREATE INDEX IF NOT EXISTS idx_t_notifikasi_perisai_dibaca
  ON T_Notifikasi(id_perisai, dibaca_pada);

-- ============================================================================
-- 2. Perubahan aditif pada tabel eksisting (database.alter_tables)
-- ============================================================================

ALTER TABLE T_Kompetisi ADD COLUMN id_kategori INTEGER REFERENCES M_Kategori_Lomba(id_kategori) ON DELETE SET NULL;
ALTER TABLE T_Kompetisi ADD COLUMN jenis_peserta TEXT;

ALTER TABLE T_Prestasi ADD COLUMN id_partisipasi INTEGER REFERENCES T_Partisipasi_Lomba(id_partisipasi) ON DELETE SET NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_t_prestasi_partisipasi
  ON T_Prestasi(id_partisipasi)
  WHERE id_partisipasi IS NOT NULL;

-- ============================================================================
-- 3. Seed data awal (database.data_seed)
-- ============================================================================

-- 3a. Role modul kompres di M_Role
INSERT OR IGNORE INTO M_Role (nama_role, modul, label, deskripsi, permissions, is_system)
VALUES
  (
    'KOMPRES_ADMIN',
    'kompres',
    'Admin Kompres',
    'Kepala Departemen dan staf Departemen Kompetisi dan Prestasi',
    '["kompres:read_all","kompres:verify","kompres:capaian:manage","kompres:categories:manage","kompres:report:read","kompres:notify","kompres:monev:manage","kompres:monev:read","kompres:mentoring:manage","kompres:aid:decide","opportunities:read","opportunities:create","opportunities:update","opportunities:delete"]',
    1
  ),
  (
    'KOMPRES_PENGURUS',
    'kompres',
    'Pengurus (Kompres)',
    'Pengurus aktif yang melaporkan lomba dan melihat poin',
    '["kompres:self:read","kompres:self:write","opportunities:read"]',
    1
  ),
  (
    'KOMPRES_PSDM',
    'kompres',
    'PSDM (Kompres)',
    'Peran PSDM untuk membaca rekap dan menetapkan poin capaian di luar tabel SOP',
    '["kompres:self:read","kompres:self:write","kompres:read_all","kompres:points:set","kompres:monev:read","opportunities:read"]',
    1
  );

-- 3b. Lima kategori utama M_Kategori_Lomba
INSERT OR IGNORE INTO M_Kategori_Lomba (nama_kategori, urutan, is_utama, is_active)
VALUES
  ('KTI/Essay', 1, 1, 1),
  ('Debat', 2, 1, 1),
  ('Poster', 3, 1, 1),
  ('Business Plan', 4, 1, 1),
  ('Videography', 5, 1, 1);

-- 3c. Katalog capaian M_Capaian_Lomba (SOP PSDM 2026/2027 Lampiran I Tabel C)
INSERT OR IGNORE INTO M_Capaian_Lomba (kode, nama, tahap, poin, sop_ref, is_v1, hanya_kategori_utama, urutan, is_active)
VALUES
  ('INTL_JUARA', 'Juara atau medali tingkat internasional', 'pemenang', 75, 'C.1', 1, 0, 1, 1),
  ('PIMNAS_MEDALI', 'Medali atau juara PIMNAS / kompetisi puncak Kemendikbudristek', 'pemenang', 50, 'C.2', 1, 0, 2, 1),
  ('PILMAPRES_NAS_123', 'Juara 1/2/3 PILMAPRES tingkat nasional', 'pemenang', 40, 'C.3', 1, 0, 3, 1),
  ('DELEGASI', 'Lolos delegasi ke PIMNAS, EXPO, ABDIDAYA, PILMAPRES nasional, atau event internasional', 'finalis', 30, 'C.4', 1, 0, 4, 1),
  ('HAKI', 'HAKI atau paten atas karya inovasi', 'pemenang', 30, 'C.5', 0, 0, 5, 1),
  ('JUARA_NASIONAL', 'Juara lomba tingkat nasional (esai, KTI, debat, dll.)', 'pemenang', 25, 'C.6', 1, 0, 6, 1),
  ('LOLOS_PENDANAAN', 'Lolos pendanaan Kemendikbudristek (PKM, P2MW, PPK Ormawa) atau NUDC, ONMIPA, KDMI, KBMK', 'finalis', 25, 'C.7', 1, 0, 7, 1),
  ('JURNAL', 'Publikasi jurnal ilmiah SINTA/Scopus', 'pemenang', 25, 'C.8', 0, 0, 8, 1),
  ('JUARA_REGIONAL', 'Juara lomba tingkat regional / provinsi', 'pemenang', 15, 'C.9', 1, 0, 9, 1),
  ('MBKM', 'Lolos MBKM atau pertukaran mahasiswa', 'pemenang', 15, 'C.10', 0, 0, 10, 1),
  ('PEMATERI_HIBAH', 'Pemateri forum ilmiah, hibah swasta, atau pameran nasional', 'pemenang', 15, 'C.11', 0, 0, 11, 1),
  ('JUARA_UNIVERSITAS', 'Juara lomba tingkat universitas / lokal', 'pemenang', 10, 'C.12', 1, 0, 12, 1),
  ('SUBMIT_NASIONAL', 'Submit proposal tingkat nasional, pameran lokal, atau artikel media massa', 'submit', 10, 'C.13', 1, 0, 13, 1),
  ('LUAR_BIDANG_UTAMA', 'Ikut atau juara lomba di luar lima bidang utama, masih dalam lingkup riset', 'pemenang', 7, 'C.14', 1, 0, 14, 1),
  ('LAINNYA_PSDM', 'Capaian lain, poin ditetapkan PSDM', 'pemenang', NULL, 'Pasal 7 ayat 3', 1, 0, 15, 1),
  ('TANPA_POIN', 'Tidak mendapat poin (mis. ikut serta saja)', 'submit', 0, '-', 1, 0, 16, 1);

-- Catat di _schema_migrations
INSERT OR IGNORE INTO _schema_migrations (id, description)
VALUES (
  '2026_12_19_kompres_portal',
  'Tambah 9 tabel Portal Kompres, kolom aditif T_Kompetisi & T_Prestasi, serta seed M_Role, M_Kategori_Lomba, dan M_Capaian_Lomba'
);
