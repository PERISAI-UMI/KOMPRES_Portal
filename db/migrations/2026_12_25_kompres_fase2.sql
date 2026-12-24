-- Migrasi aditif Fase 2: Monev, Rapor Merah & Treatment H+14, PJ Departemen, dan Mentoring
-- Sumber kebenaran: docs/perisai-kompres-web-spec.json (v2.0.0 — database.tables_planned_phase_2_3)
-- Aturan keras: hanya CREATE TABLE IF NOT EXISTS, CREATE INDEX IF NOT EXISTS, dan pembaruan izin aditif.
-- Keputusan pengguna 2026-12-25:
--   * Rapor Merah: 0-1 lomba (Merah <= 1, Kuning = 2, Hijau >= 3; tanpa target minimal terpisah)
--   * Treatment H+14: jika lewat tenggat tanpa pembaruan lomba baru -> otomatis sanksi -25 poin
--   * Mentor: disimpan di M_Mentor tanpa akun login portal saat ini

-- ============================================================================
-- 1. Monev 2 Bulanan & Rapor Merah
-- ============================================================================

CREATE TABLE IF NOT EXISTS T_Monev_Sesi (
  id_sesi INTEGER PRIMARY KEY AUTOINCREMENT,
  id_periode INTEGER NOT NULL REFERENCES M_Periode(id_periode) ON DELETE CASCADE,
  nomor_monev INTEGER NOT NULL,
  judul TEXT NOT NULL,
  tanggal_mulai TEXT NOT NULL,
  tanggal_selesai TEXT NOT NULL,
  tenggat_isi INTEGER NOT NULL,
  tenggat_treatment_hari INTEGER NOT NULL DEFAULT 14,
  batas_merah_maks INTEGER NOT NULL DEFAULT 1,
  batas_kuning_maks INTEGER NOT NULL DEFAULT 2,
  status TEXT NOT NULL DEFAULT 'draft',
  catatan TEXT,
  dibuat_oleh TEXT REFERENCES M_Anggota(id_perisai) ON DELETE SET NULL,
  dibuka_pada INTEGER,
  ditutup_pada INTEGER,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()),
  CHECK (status IN ('draft', 'dibuka', 'ditutup')),
  CHECK (tenggat_treatment_hari >= 1),
  CHECK (batas_merah_maks >= 0),
  CHECK (batas_kuning_maks > batas_merah_maks),
  UNIQUE (id_periode, nomor_monev)
);

CREATE INDEX IF NOT EXISTS idx_t_monev_sesi_periode_status
  ON T_Monev_Sesi(id_periode, status);

CREATE TABLE IF NOT EXISTS T_Monev_Respons (
  id_respons INTEGER PRIMARY KEY AUTOINCREMENT,
  id_sesi INTEGER NOT NULL REFERENCES T_Monev_Sesi(id_sesi) ON DELETE CASCADE,
  id_perisai TEXT NOT NULL REFERENCES M_Anggota(id_perisai) ON DELETE CASCADE,
  jumlah_lomba_sistem INTEGER NOT NULL DEFAULT 0,
  indikator TEXT NOT NULL,
  kendala TEXT,
  rencana_berikutnya TEXT,
  butuh_pendampingan INTEGER NOT NULL DEFAULT 0,
  catatan_umum TEXT,
  dikirim_pada INTEGER NOT NULL DEFAULT (unixepoch()),
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()),
  CHECK (indikator IN ('merah', 'kuning', 'hijau')),
  CHECK (butuh_pendampingan IN (0, 1)),
  UNIQUE (id_sesi, id_perisai)
);

CREATE INDEX IF NOT EXISTS idx_t_monev_respons_perisai
  ON T_Monev_Respons(id_perisai);

CREATE TABLE IF NOT EXISTS T_Monev_Tim (
  id_monev_tim INTEGER PRIMARY KEY AUTOINCREMENT,
  id_respons INTEGER NOT NULL REFERENCES T_Monev_Respons(id_respons) ON DELETE CASCADE,
  id_partisipasi INTEGER NOT NULL REFERENCES T_Partisipasi_Lomba(id_partisipasi) ON DELETE CASCADE,
  rating_keaktifan INTEGER NOT NULL,
  ringkasan_progres TEXT,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()),
  CHECK (rating_keaktifan BETWEEN 1 AND 5),
  UNIQUE (id_respons, id_partisipasi)
);

CREATE INDEX IF NOT EXISTS idx_t_monev_tim_partisipasi
  ON T_Monev_Tim(id_partisipasi);

CREATE TABLE IF NOT EXISTS T_Monev_Catatan_Tim (
  id_catatan INTEGER PRIMARY KEY AUTOINCREMENT,
  id_respons INTEGER NOT NULL REFERENCES T_Monev_Respons(id_respons) ON DELETE CASCADE,
  id_partisipasi INTEGER REFERENCES T_Partisipasi_Lomba(id_partisipasi) ON DELETE SET NULL,
  isi_catatan TEXT NOT NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);

CREATE INDEX IF NOT EXISTS idx_t_monev_catatan_respons
  ON T_Monev_Catatan_Tim(id_respons);

CREATE TABLE IF NOT EXISTS T_Monev_Rapor (
  id_rapor INTEGER PRIMARY KEY AUTOINCREMENT,
  id_sesi INTEGER NOT NULL REFERENCES T_Monev_Sesi(id_sesi) ON DELETE CASCADE,
  id_periode INTEGER NOT NULL REFERENCES M_Periode(id_periode) ON DELETE CASCADE,
  id_perisai TEXT NOT NULL REFERENCES M_Anggota(id_perisai) ON DELETE CASCADE,
  jenis_rapor TEXT NOT NULL,
  jumlah_lomba_awal INTEGER NOT NULL DEFAULT 0,
  jumlah_lomba_terakhir INTEGER NOT NULL DEFAULT 0,
  dimulai_pada INTEGER NOT NULL DEFAULT (unixepoch()),
  tenggat_treatment INTEGER NOT NULL,
  hasil TEXT NOT NULL DEFAULT 'dalam_treatment',
  poin_sanksi INTEGER NOT NULL DEFAULT 0,
  sanksi_diterapkan_pada INTEGER,
  diselesaikan_pada INTEGER,
  catatan TEXT,
  dibuat_oleh TEXT REFERENCES M_Anggota(id_perisai) ON DELETE SET NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()),
  CHECK (jenis_rapor IN ('nihil_partisipasi', 'belum_capai_target')),
  CHECK (hasil IN ('dalam_treatment', 'lulus_treatment', 'gagal_treatment')),
  CHECK (poin_sanksi <= 0),
  UNIQUE (id_sesi, id_perisai)
);

CREATE INDEX IF NOT EXISTS idx_t_monev_rapor_periode_perisai
  ON T_Monev_Rapor(id_periode, id_perisai);
CREATE INDEX IF NOT EXISTS idx_t_monev_rapor_hasil_tenggat
  ON T_Monev_Rapor(hasil, tenggat_treatment);

-- ============================================================================
-- 2. PJ Kompres per Departemen & Trisula (One Team-One Departement)
-- ============================================================================

CREATE TABLE IF NOT EXISTS T_PJ_Kompres (
  id_pj INTEGER PRIMARY KEY AUTOINCREMENT,
  id_periode INTEGER NOT NULL REFERENCES M_Periode(id_periode) ON DELETE CASCADE,
  id_perisai TEXT NOT NULL REFERENCES M_Anggota(id_perisai) ON DELETE CASCADE,
  id_departemen INTEGER REFERENCES M_Departemen(id_departemen) ON DELETE SET NULL,
  trisula TEXT,
  catatan TEXT,
  ditetapkan_oleh TEXT REFERENCES M_Anggota(id_perisai) ON DELETE SET NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()),
  CHECK (id_departemen IS NOT NULL OR (trisula IS NOT NULL AND length(trim(trisula)) > 0))
);

CREATE INDEX IF NOT EXISTS idx_t_pj_kompres_periode
  ON T_PJ_Kompres(id_periode);
CREATE INDEX IF NOT EXISTS idx_t_pj_kompres_perisai
  ON T_PJ_Kompres(id_perisai);

-- ============================================================================
-- 3. Mentoring & Pendampingan Lomba
-- ============================================================================

CREATE TABLE IF NOT EXISTS M_Mentor (
  id_mentor INTEGER PRIMARY KEY AUTOINCREMENT,
  id_perisai TEXT REFERENCES M_Anggota(id_perisai) ON DELETE SET NULL,
  nama_mentor TEXT NOT NULL,
  tipe TEXT NOT NULL DEFAULT 'alumni',
  bidang_keahlian TEXT NOT NULL,
  instansi_atau_gen TEXT,
  email TEXT,
  no_wa TEXT,
  is_active INTEGER NOT NULL DEFAULT 1,
  catatan TEXT,
  dibuat_oleh TEXT REFERENCES M_Anggota(id_perisai) ON DELETE SET NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()),
  CHECK (tipe IN ('pengurus', 'alumni', 'eksternal')),
  CHECK (is_active IN (0, 1))
);

CREATE INDEX IF NOT EXISTS idx_m_mentor_active
  ON M_Mentor(is_active, nama_mentor);

CREATE TABLE IF NOT EXISTS T_Pendampingan (
  id_pendampingan INTEGER PRIMARY KEY AUTOINCREMENT,
  id_periode INTEGER NOT NULL REFERENCES M_Periode(id_periode) ON DELETE CASCADE,
  id_pengaju TEXT NOT NULL REFERENCES M_Anggota(id_perisai) ON DELETE CASCADE,
  id_partisipasi INTEGER REFERENCES T_Partisipasi_Lomba(id_partisipasi) ON DELETE SET NULL,
  id_kategori INTEGER REFERENCES M_Kategori_Lomba(id_kategori) ON DELETE SET NULL,
  id_mentor INTEGER REFERENCES M_Mentor(id_mentor) ON DELETE SET NULL,
  jenis TEXT NOT NULL DEFAULT 'mentor',
  judul_lomba TEXT NOT NULL,
  target_submit TEXT NOT NULL,
  melewati_batas_h14 INTEGER NOT NULL DEFAULT 0,
  link_draft_karya TEXT,
  catatan_pengaju TEXT,
  status TEXT NOT NULL DEFAULT 'menunggu',
  catatan_kompres TEXT,
  ditangani_oleh TEXT REFERENCES M_Anggota(id_perisai) ON DELETE SET NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()),
  CHECK (jenis IN ('mentor', 'pendamping_lomba')),
  CHECK (status IN ('menunggu', 'dijadwalkan', 'berjalan', 'selesai', 'ditolak')),
  CHECK (melewati_batas_h14 IN (0, 1))
);

CREATE INDEX IF NOT EXISTS idx_t_pendampingan_periode_status
  ON T_Pendampingan(id_periode, status);
CREATE INDEX IF NOT EXISTS idx_t_pendampingan_pengaju
  ON T_Pendampingan(id_pengaju);

CREATE TABLE IF NOT EXISTS T_Sesi_Pendampingan (
  id_sesi_pendampingan INTEGER PRIMARY KEY AUTOINCREMENT,
  id_pendampingan INTEGER NOT NULL REFERENCES T_Pendampingan(id_pendampingan) ON DELETE CASCADE,
  pertemuan_ke INTEGER NOT NULL DEFAULT 1,
  tanggal_waktu INTEGER NOT NULL,
  mode TEXT NOT NULL DEFAULT 'daring',
  lokasi_atau_tautan TEXT,
  ringkasan TEXT,
  status TEXT NOT NULL DEFAULT 'terjadwal',
  dicatat_oleh TEXT REFERENCES M_Anggota(id_perisai) ON DELETE SET NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()),
  CHECK (mode IN ('daring', 'luring')),
  CHECK (status IN ('terjadwal', 'selesai', 'batal'))
);

CREATE INDEX IF NOT EXISTS idx_t_sesi_pendampingan_induk
  ON T_Sesi_Pendampingan(id_pendampingan, tanggal_waktu);

CREATE TABLE IF NOT EXISTS T_Tugas_Pendampingan (
  id_tugas INTEGER PRIMARY KEY AUTOINCREMENT,
  id_sesi_pendampingan INTEGER NOT NULL REFERENCES T_Sesi_Pendampingan(id_sesi_pendampingan) ON DELETE CASCADE,
  id_perisai TEXT REFERENCES M_Anggota(id_perisai) ON DELETE SET NULL,
  judul_tugas TEXT NOT NULL,
  deskripsi TEXT,
  tenggat TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'belum',
  link_hasil TEXT,
  selesai_pada INTEGER,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()),
  CHECK (status IN ('belum', 'proses', 'selesai'))
);

CREATE INDEX IF NOT EXISTS idx_t_tugas_pendampingan_sesi
  ON T_Tugas_Pendampingan(id_sesi_pendampingan, status);

-- ============================================================================
-- 4. Lengkapi izin kompres:monev:sensitive pada KOMPRES_ADMIN (audit tiap akses)
-- ============================================================================

UPDATE M_Role
SET permissions = '["kompres:read_all","kompres:verify","kompres:capaian:manage","kompres:categories:manage","kompres:report:read","kompres:notify","kompres:monev:manage","kompres:monev:read","kompres:monev:sensitive","kompres:mentoring:manage","kompres:aid:decide","opportunities:read","opportunities:create","opportunities:update","opportunities:delete"]'
WHERE nama_role = 'KOMPRES_ADMIN' AND modul = 'kompres';

-- Catat di _schema_migrations
INSERT OR IGNORE INTO _schema_migrations (id, description)
VALUES (
  '2026_12_25_kompres_fase2',
  'Tambah 10 tabel Fase 2 (T_Monev_*, T_PJ_Kompres, M_Mentor, T_Pendampingan, T_Sesi_Pendampingan, T_Tugas_Pendampingan) dan aktifkan izin kompres:monev:sensitive'
);
