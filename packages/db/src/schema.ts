import { sql } from 'drizzle-orm';
import {
  type AnySQLiteColumn,
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
  uniqueIndex,
} from 'drizzle-orm/sqlite-core';

// ============================================================================
// Master Tables (M_*)
// ============================================================================

export const M_Fakultas = sqliteTable('M_Fakultas', {
  id_fakultas: integer('id_fakultas').primaryKey({ autoIncrement: true }),
  nama_fakultas: text('nama_fakultas').notNull().unique(),
  kode_fakultas: text('kode_fakultas').unique(),
  created_at: integer('created_at')
    .notNull()
    .default(sql`(unixepoch())`),
  updated_at: integer('updated_at')
    .notNull()
    .default(sql`(unixepoch())`),
});

export const M_Jurusan = sqliteTable(
  'M_Jurusan',
  {
    id_jurusan: integer('id_jurusan').primaryKey({ autoIncrement: true }),
    id_fakultas: integer('id_fakultas')
      .notNull()
      .references(() => M_Fakultas.id_fakultas, { onDelete: 'cascade', onUpdate: 'no action' }),
    nama_jurusan: text('nama_jurusan').notNull(),
    jenjang: text('jenjang').notNull().default('S1'),
    created_at: integer('created_at')
      .notNull()
      .default(sql`(unixepoch())`),
    updated_at: integer('updated_at')
      .notNull()
      .default(sql`(unixepoch())`),
  },
  (t) => [
    uniqueIndex('uq_m_jurusan_fak_jenjang_nama').on(t.id_fakultas, t.jenjang, t.nama_jurusan),
  ],
);

export const M_Anggota = sqliteTable(
  'M_Anggota',
  {
    id_perisai: text('id_perisai').primaryKey(),
    nama_lengkap: text('nama_lengkap').notNull(),
    nim: text('nim').notNull().unique(),
    id_jurusan: integer('id_jurusan').references(() => M_Jurusan.id_jurusan, {
      onUpdate: 'no action',
    }),
    angkatan: integer('angkatan').notNull(),
    gen: integer('gen').notNull(),
    tempat_lahir: text('tempat_lahir'),
    tanggal_lahir: text('tanggal_lahir'),
    jenis_kelamin: text('jenis_kelamin').default('L'),
    email: text('email').notNull().unique(),
    no_wa: text('no_wa'),
    alamat: text('alamat'),
    linkedin: text('linkedin'),
    instagram: text('instagram'),
    hobi: text('hobi'),
    quotes: text('quotes'),
    foto_url: text('foto_url'),
    status: text('status').notNull().default('aktif'),
    created_at: integer('created_at')
      .notNull()
      .default(sql`(unixepoch())`),
    updated_at: integer('updated_at')
      .notNull()
      .default(sql`(unixepoch())`),
    deleted_at: integer('deleted_at'),
    catatan_status: text('catatan_status'),
    status_diperbarui_oleh: text('status_diperbarui_oleh').references(
      (): AnySQLiteColumn => M_Anggota.id_perisai,
      { onUpdate: 'no action' },
    ),
    status_diperbarui_pada: integer('status_diperbarui_pada'),
  },
  (t) => [
    index('idx_m_anggota_jurusan').on(t.id_jurusan),
    index('idx_m_anggota_gen').on(t.gen, t.angkatan),
  ],
);

export const M_Role = sqliteTable('M_Role', {
  id_role: integer('id_role').primaryKey({ autoIncrement: true }),
  nama_role: text('nama_role').notNull().unique(),
  label: text('label').notNull(),
  deskripsi: text('deskripsi'),
  permissions: text('permissions').default('[]'),
  is_system: integer('is_system').notNull().default(0),
  created_at: integer('created_at')
    .notNull()
    .default(sql`(unixepoch())`),
  updated_at: integer('updated_at')
    .notNull()
    .default(sql`(unixepoch())`),
  modul: text('modul').notNull().default('cms'),
});

export const M_Akun = sqliteTable('M_Akun', {
  id_akun: integer('id_akun').primaryKey({ autoIncrement: true }),
  id_perisai: text('id_perisai')
    .notNull()
    .unique()
    .references(() => M_Anggota.id_perisai, { onDelete: 'cascade', onUpdate: 'no action' }),
  id_role: integer('id_role')
    .notNull()
    .references(() => M_Role.id_role, { onUpdate: 'no action' }),
  password_hash: text('password_hash').notNull(),
  is_active: integer('is_active').notNull().default(1),
  last_login: integer('last_login'),
  created_at: integer('created_at')
    .notNull()
    .default(sql`(unixepoch())`),
  updated_at: integer('updated_at')
    .notNull()
    .default(sql`(unixepoch())`),
});

export const M_Departemen = sqliteTable(
  'M_Departemen',
  {
    id_departemen: integer('id_departemen').primaryKey({ autoIncrement: true }),
    nama_departemen: text('nama_departemen').notNull().unique(),
    singkatan: text('singkatan').notNull().unique(),
    slug: text('slug').notNull().unique(),
    tupoksi_utama: text('tupoksi_utama'),
    deskripsi_singkat: text('deskripsi_singkat'),
    visi: text('visi'),
    misi: text('misi'),
    foto_grup: text('foto_grup'),
    urutan: integer('urutan').notNull().default(0),
    is_active: integer('is_active').notNull().default(1),
    created_at: integer('created_at')
      .notNull()
      .default(sql`(unixepoch())`),
    updated_at: integer('updated_at')
      .notNull()
      .default(sql`(unixepoch())`),
  },
  (t) => [index('idx_m_departemen_active_urutan').on(t.is_active, t.urutan)],
);

export const M_Jabatan = sqliteTable('M_Jabatan', {
  id_jabatan: integer('id_jabatan').primaryKey({ autoIncrement: true }),
  id_departemen: integer('id_departemen').references(() => M_Departemen.id_departemen, {
    onUpdate: 'no action',
  }),
  nama_jabatan: text('nama_jabatan').notNull(),
  level_hirarki: integer('level_hirarki').notNull().default(5),
  urutan: integer('urutan').notNull().default(0),
  created_at: integer('created_at')
    .notNull()
    .default(sql`(unixepoch())`),
  updated_at: integer('updated_at')
    .notNull()
    .default(sql`(unixepoch())`),
});

export const M_Periode = sqliteTable(
  'M_Periode',
  {
    id_periode: integer('id_periode').primaryKey({ autoIncrement: true }),
    nama_periode: text('nama_periode').notNull().unique(),
    tahun_mulai: integer('tahun_mulai').notNull(),
    tahun_selesai: integer('tahun_selesai').notNull(),
    is_active: integer('is_active').notNull().default(0),
    tema_kepengurusan: text('tema_kepengurusan'),
    visi: text('visi'),
    misi: text('misi'),
    created_at: integer('created_at')
      .notNull()
      .default(sql`(unixepoch())`),
    updated_at: integer('updated_at')
      .notNull()
      .default(sql`(unixepoch())`),
  },
  (t) => [index('idx_m_periode_active').on(t.is_active)],
);

export const M_Kategori_Lomba = sqliteTable('M_Kategori_Lomba', {
  id_kategori: integer('id_kategori').primaryKey({ autoIncrement: true }),
  nama_kategori: text('nama_kategori').notNull().unique(),
  urutan: integer('urutan').notNull().default(0),
  is_utama: integer('is_utama').notNull().default(0),
  is_active: integer('is_active').notNull().default(1),
  created_at: integer('created_at')
    .notNull()
    .default(sql`(unixepoch())`),
  updated_at: integer('updated_at')
    .notNull()
    .default(sql`(unixepoch())`),
});

export const M_Capaian_Lomba = sqliteTable('M_Capaian_Lomba', {
  id_capaian: integer('id_capaian').primaryKey({ autoIncrement: true }),
  kode: text('kode').notNull().unique(),
  nama: text('nama').notNull(),
  tahap: text('tahap').notNull(),
  poin: integer('poin'),
  sop_ref: text('sop_ref').notNull(),
  is_v1: integer('is_v1').notNull().default(1),
  hanya_kategori_utama: integer('hanya_kategori_utama').notNull().default(0),
  urutan: integer('urutan').notNull().default(0),
  is_active: integer('is_active').notNull().default(1),
  diperbarui_oleh: text('diperbarui_oleh').references(() => M_Anggota.id_perisai, {
    onUpdate: 'no action',
  }),
  created_at: integer('created_at')
    .notNull()
    .default(sql`(unixepoch())`),
  updated_at: integer('updated_at')
    .notNull()
    .default(sql`(unixepoch())`),
});

export const M_Mentor = sqliteTable(
  'M_Mentor',
  {
    id_mentor: integer('id_mentor').primaryKey({ autoIncrement: true }),
    id_perisai: text('id_perisai').references(() => M_Anggota.id_perisai, {
      onUpdate: 'no action',
    }),
    nama_mentor: text('nama_mentor').notNull(),
    tipe: text('tipe').notNull().default('alumni'),
    bidang_keahlian: text('bidang_keahlian').notNull(),
    instansi_atau_gen: text('instansi_atau_gen'),
    email: text('email'),
    no_wa: text('no_wa'),
    is_active: integer('is_active').notNull().default(1),
    catatan: text('catatan'),
    dibuat_oleh: text('dibuat_oleh').references(() => M_Anggota.id_perisai, {
      onUpdate: 'no action',
    }),
    created_at: integer('created_at')
      .notNull()
      .default(sql`(unixepoch())`),
    updated_at: integer('updated_at')
      .notNull()
      .default(sql`(unixepoch())`),
  },
  (t) => [index('idx_m_mentor_active').on(t.is_active, t.nama_mentor)],
);

// ============================================================================
// Transactional Tables (T_*)
// ============================================================================

export const T_Akun_Role = sqliteTable(
  'T_Akun_Role',
  {
    id_akun: integer('id_akun')
      .notNull()
      .references(() => M_Akun.id_akun, { onDelete: 'cascade', onUpdate: 'no action' }),
    id_role: integer('id_role')
      .notNull()
      .references(() => M_Role.id_role, { onDelete: 'cascade', onUpdate: 'no action' }),
    ditetapkan_oleh: text('ditetapkan_oleh').references(() => M_Anggota.id_perisai, {
      onUpdate: 'no action',
    }),
    created_at: integer('created_at')
      .notNull()
      .default(sql`(unixepoch())`),
  },
  (t) => [
    primaryKey({ columns: [t.id_akun, t.id_role] }),
    index('idx_t_akun_role_role').on(t.id_role),
  ],
);

export const T_Sesi = sqliteTable(
  'T_Sesi',
  {
    id_sesi: text('id_sesi').primaryKey(),
    id_akun: integer('id_akun')
      .notNull()
      .references(() => M_Akun.id_akun, { onDelete: 'cascade', onUpdate: 'no action' }),
    token: text('token').notNull().unique(),
    ip_address: text('ip_address'),
    user_agent: text('user_agent'),
    payload: text('payload'),
    expires_at: integer('expires_at').notNull(),
    created_at: integer('created_at')
      .notNull()
      .default(sql`(unixepoch())`),
    app_scope: text('app_scope').notNull().default('cms'),
    updated_at: integer('updated_at').notNull().default(0),
  },
  (t) => [
    index('idx_t_sesi_updated_at').on(t.updated_at),
    index('idx_t_sesi_scope').on(t.app_scope),
    index('idx_t_sesi_id_akun').on(t.id_akun),
    index('idx_t_sesi_expires_at').on(t.expires_at),
  ],
);

export const T_Audit_Log = sqliteTable(
  'T_Audit_Log',
  {
    id_log: integer('id_log').primaryKey({ autoIncrement: true }),
    id_akun: integer('id_akun').references(() => M_Akun.id_akun, { onUpdate: 'no action' }),
    aksi: text('aksi').notNull(),
    entitas: text('entitas').notNull(),
    id_entitas: text('id_entitas'),
    data_lama: text('data_lama'),
    data_baru: text('data_baru'),
    ip_address: text('ip_address'),
    user_agent: text('user_agent'),
    created_at: integer('created_at')
      .notNull()
      .default(sql`(unixepoch())`),
  },
  (t) => [
    index('idx_t_audit_created').on(t.created_at),
    index('idx_t_audit_akun_created').on(t.id_akun, t.created_at),
  ],
);

export const T_Kepengurusan = sqliteTable(
  'T_Kepengurusan',
  {
    id_kepengurusan: integer('id_kepengurusan').primaryKey({ autoIncrement: true }),
    id_periode: integer('id_periode')
      .notNull()
      .references(() => M_Periode.id_periode, { onDelete: 'cascade', onUpdate: 'no action' }),
    id_perisai: text('id_perisai')
      .notNull()
      .references(() => M_Anggota.id_perisai, { onDelete: 'cascade', onUpdate: 'no action' }),
    id_jabatan: integer('id_jabatan')
      .notNull()
      .references(() => M_Jabatan.id_jabatan, { onUpdate: 'no action' }),
    id_departemen: integer('id_departemen').references(() => M_Departemen.id_departemen, {
      onUpdate: 'no action',
    }),
    tier: text('tier').notNull().default('staf'),
    status: text('status').notNull().default('aktif'),
    urutan: integer('urutan').notNull().default(0),
    created_at: integer('created_at')
      .notNull()
      .default(sql`(unixepoch())`),
    updated_at: integer('updated_at')
      .notNull()
      .default(sql`(unixepoch())`),
  },
  (t) => [
    uniqueIndex('sqlite_autoindex_T_Kepengurusan_1').on(t.id_periode, t.id_perisai, t.id_jabatan),
    index('idx_t_kepengurusan_tier').on(t.tier, t.urutan),
    index('idx_t_kepengurusan_perisai_status').on(t.id_perisai, t.status),
    index('idx_t_kepengurusan_periode_status_urutan').on(t.id_periode, t.status, t.urutan),
    index('idx_t_kepengurusan_periode').on(t.id_periode, t.id_departemen, t.urutan),
    index('idx_t_kepengurusan_dept_status').on(t.id_departemen, t.status),
  ],
);

export const T_PJ_Departemen = sqliteTable(
  'T_PJ_Departemen',
  {
    id_periode: integer('id_periode')
      .notNull()
      .references(() => M_Periode.id_periode, { onDelete: 'cascade', onUpdate: 'no action' }),
    id_perisai: text('id_perisai')
      .notNull()
      .references(() => M_Anggota.id_perisai, { onDelete: 'cascade', onUpdate: 'no action' }),
    id_departemen: integer('id_departemen')
      .notNull()
      .references(() => M_Departemen.id_departemen, { onDelete: 'cascade', onUpdate: 'no action' }),
    created_at: integer('created_at')
      .notNull()
      .default(sql`(unixepoch())`),
  },
  (t) => [
    primaryKey({ columns: [t.id_periode, t.id_perisai, t.id_departemen] }),
    index('idx_t_pj_departemen_perisai').on(t.id_perisai),
  ],
);

export const T_PJ_Kompres = sqliteTable(
  'T_PJ_Kompres',
  {
    id_pj: integer('id_pj').primaryKey({ autoIncrement: true }),
    id_periode: integer('id_periode')
      .notNull()
      .references(() => M_Periode.id_periode, { onDelete: 'cascade', onUpdate: 'no action' }),
    id_perisai: text('id_perisai')
      .notNull()
      .references(() => M_Anggota.id_perisai, { onDelete: 'cascade', onUpdate: 'no action' }),
    id_departemen: integer('id_departemen').references(() => M_Departemen.id_departemen, {
      onUpdate: 'no action',
    }),
    trisula: text('trisula'),
    catatan: text('catatan'),
    ditetapkan_oleh: text('ditetapkan_oleh').references(() => M_Anggota.id_perisai, {
      onUpdate: 'no action',
    }),
    created_at: integer('created_at')
      .notNull()
      .default(sql`(unixepoch())`),
    updated_at: integer('updated_at')
      .notNull()
      .default(sql`(unixepoch())`),
  },
  (t) => [
    index('idx_t_pj_kompres_perisai').on(t.id_perisai),
    index('idx_t_pj_kompres_periode').on(t.id_periode),
  ],
);

export const T_Kompetisi = sqliteTable(
  'T_Kompetisi',
  {
    id_kompetisi: integer('id_kompetisi').primaryKey({ autoIncrement: true }),
    id_departemen: integer('id_departemen').references(() => M_Departemen.id_departemen, {
      onUpdate: 'no action',
    }),
    tipe: text('tipe').notNull().default('lomba'),
    nama_kompetisi: text('nama_kompetisi').notNull(),
    slug: text('slug').notNull().unique(),
    kategori: text('kategori').notNull().default('KTI'),
    tingkat: text('tingkat').notNull().default('Nasional'),
    penyelenggara: text('penyelenggara').notNull(),
    deskripsi: text('deskripsi'),
    deadline_pendaftaran: integer('deadline_pendaftaran'),
    tanggal_pelaksanaan: text('tanggal_pelaksanaan'),
    link_pendaftaran: text('link_pendaftaran'),
    link_panduan: text('link_panduan'),
    link_poster: text('link_poster'),
    status: text('status').notNull().default('published'),
    tanggal_publish: integer('tanggal_publish'),
    views: integer('views').notNull().default(0),
    penulis_id: text('penulis_id').references(() => M_Anggota.id_perisai, {
      onUpdate: 'no action',
    }),
    diperbarui_oleh: text('diperbarui_oleh').references(() => M_Anggota.id_perisai, {
      onUpdate: 'no action',
    }),
    created_at: integer('created_at')
      .notNull()
      .default(sql`(unixepoch())`),
    updated_at: integer('updated_at')
      .notNull()
      .default(sql`(unixepoch())`),
    id_kategori: integer('id_kategori').references(() => M_Kategori_Lomba.id_kategori, {
      onUpdate: 'no action',
    }),
    jenis_peserta: text('jenis_peserta'),
  },
  (t) => [
    index('idx_t_kompetisi_status_tipe').on(t.status, t.tipe),
    index('idx_t_kompetisi_status_deadline').on(t.status, t.deadline_pendaftaran),
    index('idx_t_kompetisi_slug').on(t.slug),
  ],
);

export const T_Media = sqliteTable('T_Media', {
  id_media: text('id_media').primaryKey(),
  nama_berkas: text('nama_berkas').notNull(),
  kunci_penyimpanan: text('kunci_penyimpanan').notNull().unique(),
  url: text('url').notNull(),
  tipe_mime: text('tipe_mime').notNull(),
  ukuran_byte: integer('ukuran_byte').notNull(),
  lebar: integer('lebar'),
  tinggi: integer('tinggi'),
  alt_text: text('alt_text'),
  diunggah_oleh: text('diunggah_oleh').references(() => M_Anggota.id_perisai, {
    onUpdate: 'no action',
  }),
  created_at: integer('created_at')
    .notNull()
    .default(sql`(unixepoch())`),
});

export const T_Notifikasi = sqliteTable(
  'T_Notifikasi',
  {
    id_notifikasi: integer('id_notifikasi').primaryKey({ autoIncrement: true }),
    id_perisai: text('id_perisai').references(() => M_Anggota.id_perisai, {
      onUpdate: 'no action',
    }),
    email_tujuan: text('email_tujuan'),
    kanal: text('kanal').notNull(),
    jenis: text('jenis').notNull(),
    judul: text('judul').notNull(),
    isi: text('isi').notNull(),
    tautan: text('tautan'),
    prioritas: integer('prioritas').notNull().default(5),
    status: text('status').notNull().default('antre'),
    percobaan: integer('percobaan').notNull().default(0),
    pesan_error: text('pesan_error'),
    jadwal_kirim: integer('jadwal_kirim')
      .notNull()
      .default(sql`(unixepoch())`),
    dikirim_pada: integer('dikirim_pada'),
    dibaca_pada: integer('dibaca_pada'),
    dedup_key: text('dedup_key'),
    dibuat_oleh: text('dibuat_oleh').references(() => M_Anggota.id_perisai, {
      onUpdate: 'no action',
    }),
    created_at: integer('created_at')
      .notNull()
      .default(sql`(unixepoch())`),
  },
  (t) => [
    uniqueIndex('sqlite_autoindex_T_Notifikasi_1').on(t.dedup_key, t.kanal, t.id_perisai),
    index('idx_t_notifikasi_perisai_dibaca').on(t.id_perisai, t.dibaca_pada),
    index('idx_t_notifikasi_kanal_status_jadwal').on(t.kanal, t.status, t.jadwal_kirim),
  ],
);

export const T_Partisipasi_Lomba = sqliteTable(
  'T_Partisipasi_Lomba',
  {
    id_partisipasi: integer('id_partisipasi').primaryKey({ autoIncrement: true }),
    id_kompetisi: integer('id_kompetisi').references(() => T_Kompetisi.id_kompetisi, {
      onUpdate: 'no action',
    }),
    id_periode: integer('id_periode')
      .notNull()
      .references(() => M_Periode.id_periode, { onDelete: 'cascade', onUpdate: 'no action' }),
    id_pelapor: text('id_pelapor').references(() => M_Anggota.id_perisai, {
      onUpdate: 'no action',
    }),
    id_departemen: integer('id_departemen').references(() => M_Departemen.id_departemen, {
      onUpdate: 'no action',
    }),
    jenis_peserta: text('jenis_peserta').notNull(),
    judul_kompetisi: text('judul_kompetisi').notNull(),
    id_kategori: integer('id_kategori').references(() => M_Kategori_Lomba.id_kategori, {
      onDelete: 'restrict',
      onUpdate: 'no action',
    }),
    kategori_lain: text('kategori_lain'),
    tingkat: text('tingkat').notNull(),
    penyelenggara: text('penyelenggara'),
    judul_karya: text('judul_karya'),
    tahap_tertinggi: text('tahap_tertinggi'),
    jenis_kegiatan: text('jenis_kegiatan').notNull().default('lomba'),
    status_partisipasi: text('status_partisipasi').notNull().default('berjalan'),
    alasan_mundur: text('alasan_mundur'),
    mode_pelaksanaan: text('mode_pelaksanaan'),
    luar_kota: integer('luar_kota').notNull().default(0),
    created_at: integer('created_at')
      .notNull()
      .default(sql`(unixepoch())`),
    updated_at: integer('updated_at')
      .notNull()
      .default(sql`(unixepoch())`),
  },
  (t) => [
    index('idx_t_partisipasi_lomba_periode_dept').on(t.id_periode, t.id_departemen),
    index('idx_t_partisipasi_lomba_pelapor').on(t.id_pelapor),
    index('idx_t_partisipasi_lomba_kompetisi').on(t.id_kompetisi),
  ],
);

export const T_Partisipasi_Anggota = sqliteTable(
  'T_Partisipasi_Anggota',
  {
    id_partisipasi_anggota: integer('id_partisipasi_anggota').primaryKey({ autoIncrement: true }),
    id_partisipasi: integer('id_partisipasi')
      .notNull()
      .references(() => T_Partisipasi_Lomba.id_partisipasi, {
        onDelete: 'cascade',
        onUpdate: 'no action',
      }),
    id_perisai: text('id_perisai').references(() => M_Anggota.id_perisai, {
      onUpdate: 'no action',
    }),
    nama_anggota: text('nama_anggota').notNull(),
    peran: text('peran').notNull().default('Anggota'),
    created_at: integer('created_at')
      .notNull()
      .default(sql`(unixepoch())`),
  },
  (t) => [
    uniqueIndex('sqlite_autoindex_T_Partisipasi_Anggota_1').on(t.id_partisipasi, t.id_perisai),
    index('idx_t_partisipasi_anggota_perisai').on(t.id_perisai),
  ],
);

export const T_Partisipasi_Tahap = sqliteTable(
  'T_Partisipasi_Tahap',
  {
    id_tahap: integer('id_tahap').primaryKey({ autoIncrement: true }),
    id_partisipasi: integer('id_partisipasi')
      .notNull()
      .references(() => T_Partisipasi_Lomba.id_partisipasi, {
        onDelete: 'cascade',
        onUpdate: 'no action',
      }),
    tahap: text('tahap').notNull(),
    tanggal: text('tanggal').notNull(),
    kode_peringkat: text('kode_peringkat'),
    label_peringkat: text('label_peringkat'),
    status_verifikasi: text('status_verifikasi').notNull().default('menunggu'),
    catatan_verifikasi: text('catatan_verifikasi'),
    dilaporkan_oleh: text('dilaporkan_oleh').references(() => M_Anggota.id_perisai, {
      onUpdate: 'no action',
    }),
    diverifikasi_oleh: text('diverifikasi_oleh').references(() => M_Anggota.id_perisai, {
      onUpdate: 'no action',
    }),
    diverifikasi_pada: integer('diverifikasi_pada'),
    id_capaian: integer('id_capaian').references(() => M_Capaian_Lomba.id_capaian, {
      onUpdate: 'no action',
    }),
    status_poin: text('status_poin').notNull().default('belum'),
    created_at: integer('created_at')
      .notNull()
      .default(sql`(unixepoch())`),
    updated_at: integer('updated_at')
      .notNull()
      .default(sql`(unixepoch())`),
  },
  (t) => [
    uniqueIndex('sqlite_autoindex_T_Partisipasi_Tahap_1').on(t.id_partisipasi, t.tahap),
    index('idx_t_partisipasi_tahap_status_created').on(t.status_verifikasi, t.created_at),
  ],
);

export const T_Partisipasi_Berkas = sqliteTable(
  'T_Partisipasi_Berkas',
  {
    id_berkas: integer('id_berkas').primaryKey({ autoIncrement: true }),
    id_tahap: integer('id_tahap')
      .notNull()
      .references(() => T_Partisipasi_Tahap.id_tahap, {
        onDelete: 'cascade',
        onUpdate: 'no action',
      }),
    id_media: text('id_media')
      .notNull()
      .references(() => T_Media.id_media, { onUpdate: 'no action' }),
    jenis_berkas: text('jenis_berkas').notNull(),
    urutan: integer('urutan').notNull().default(0),
    created_at: integer('created_at')
      .notNull()
      .default(sql`(unixepoch())`),
  },
  (t) => [index('idx_t_partisipasi_berkas_tahap').on(t.id_tahap)],
);

export const T_Peminatan_Lomba = sqliteTable(
  'T_Peminatan_Lomba',
  {
    id_peminatan: integer('id_peminatan').primaryKey({ autoIncrement: true }),
    id_perisai: text('id_perisai')
      .notNull()
      .references(() => M_Anggota.id_perisai, { onDelete: 'cascade', onUpdate: 'no action' }),
    id_periode: integer('id_periode')
      .notNull()
      .references(() => M_Periode.id_periode, { onDelete: 'cascade', onUpdate: 'no action' }),
    id_kategori: integer('id_kategori').references(() => M_Kategori_Lomba.id_kategori, {
      onDelete: 'restrict',
      onUpdate: 'no action',
    }),
    kategori_lain: text('kategori_lain'),
    created_at: integer('created_at')
      .notNull()
      .default(sql`(unixepoch())`),
  },
  (t) => [
    uniqueIndex('sqlite_autoindex_T_Peminatan_Lomba_1').on(
      t.id_perisai,
      t.id_periode,
      t.id_kategori,
    ),
  ],
);

export const T_Pengaturan = sqliteTable('T_Pengaturan', {
  kunci: text('kunci').primaryKey(),
  nilai: text('nilai'),
  tipe: text('tipe').notNull().default('string'),
  diperbarui_oleh: text('diperbarui_oleh').references(() => M_Anggota.id_perisai, {
    onUpdate: 'no action',
  }),
  updated_at: integer('updated_at')
    .notNull()
    .default(sql`(unixepoch())`),
  kategori: text('kategori').notNull().default('umum'),
  is_secret: integer('is_secret').notNull().default(0),
});

export const T_Poin_Lomba = sqliteTable(
  'T_Poin_Lomba',
  {
    id_poin: integer('id_poin').primaryKey({ autoIncrement: true }),
    id_perisai: text('id_perisai')
      .notNull()
      .references(() => M_Anggota.id_perisai, { onDelete: 'cascade', onUpdate: 'no action' }),
    id_periode: integer('id_periode')
      .notNull()
      .references(() => M_Periode.id_periode, { onDelete: 'cascade', onUpdate: 'no action' }),
    id_partisipasi: integer('id_partisipasi')
      .notNull()
      .references(() => T_Partisipasi_Lomba.id_partisipasi, {
        onDelete: 'cascade',
        onUpdate: 'no action',
      }),
    id_tahap: integer('id_tahap')
      .notNull()
      .references(() => T_Partisipasi_Tahap.id_tahap, {
        onDelete: 'cascade',
        onUpdate: 'no action',
      }),
    id_capaian: integer('id_capaian').references(() => M_Capaian_Lomba.id_capaian, {
      onUpdate: 'no action',
    }),
    jenis_poin: text('jenis_poin').notNull().default('capaian'),
    poin_didapat: integer('poin_didapat').notNull(),
    keterangan: text('keterangan').notNull(),
    dicatat_oleh: text('dicatat_oleh').references(() => M_Anggota.id_perisai, {
      onUpdate: 'no action',
    }),
    created_at: integer('created_at')
      .notNull()
      .default(sql`(unixepoch())`),
  },
  (t) => [
    uniqueIndex('uq_t_poin_lomba_bonus_ketua')
      .on(t.id_partisipasi, t.id_perisai)
      .where(sql`jenis_poin = 'bonus_ketua_tim'`),
    uniqueIndex('sqlite_autoindex_T_Poin_Lomba_1').on(t.id_tahap, t.id_perisai, t.jenis_poin),
    index('idx_t_poin_lomba_periode_perisai').on(t.id_periode, t.id_perisai),
  ],
);

export const T_Prestasi = sqliteTable(
  'T_Prestasi',
  {
    id_prestasi: integer('id_prestasi').primaryKey({ autoIncrement: true }),
    id_perisai: text('id_perisai')
      .notNull()
      .references(() => M_Anggota.id_perisai, { onDelete: 'cascade', onUpdate: 'no action' }),
    nama_kompetisi: text('nama_kompetisi').notNull(),
    judul_karya: text('judul_karya'),
    kategori: text('kategori'),
    tingkat: text('tingkat').notNull().default('Nasional'),
    peringkat: text('peringkat').notNull(),
    tahun: integer('tahun').notNull(),
    penyelenggara: text('penyelenggara'),
    foto_dokumentasi: text('foto_dokumentasi'),
    link_sertifikat: text('link_sertifikat'),
    created_at: integer('created_at')
      .notNull()
      .default(sql`(unixepoch())`),
    updated_at: integer('updated_at')
      .notNull()
      .default(sql`(unixepoch())`),
    id_partisipasi: integer('id_partisipasi').references(() => T_Partisipasi_Lomba.id_partisipasi, {
      onUpdate: 'no action',
    }),
  },
  (t) => [
    uniqueIndex('uq_t_prestasi_partisipasi')
      .on(t.id_partisipasi)
      .where(sql`id_partisipasi IS NOT NULL`),
    index('idx_t_prestasi_anggota').on(t.id_perisai, t.tahun),
  ],
);

export const T_Prestasi_Anggota = sqliteTable(
  'T_Prestasi_Anggota',
  {
    id_prestasi_anggota: integer('id_prestasi_anggota').primaryKey({ autoIncrement: true }),
    id_prestasi: integer('id_prestasi')
      .notNull()
      .references(() => T_Prestasi.id_prestasi, { onDelete: 'cascade', onUpdate: 'no action' }),
    id_perisai: text('id_perisai').references(() => M_Anggota.id_perisai, {
      onUpdate: 'no action',
    }),
    nama_anggota: text('nama_anggota').notNull(),
    peran: text('peran').notNull().default('Anggota'),
    created_at: integer('created_at')
      .notNull()
      .default(sql`(unixepoch())`),
  },
  (t) => [index('idx_t_prestasi_tim').on(t.id_prestasi, t.id_perisai)],
);

export const T_Monev_Sesi = sqliteTable(
  'T_Monev_Sesi',
  {
    id_sesi: integer('id_sesi').primaryKey({ autoIncrement: true }),
    id_periode: integer('id_periode')
      .notNull()
      .references(() => M_Periode.id_periode, { onDelete: 'cascade', onUpdate: 'no action' }),
    nomor_monev: integer('nomor_monev').notNull(),
    judul: text('judul').notNull(),
    tanggal_mulai: text('tanggal_mulai').notNull(),
    tanggal_selesai: text('tanggal_selesai').notNull(),
    tenggat_isi: integer('tenggat_isi').notNull(),
    tenggat_treatment_hari: integer('tenggat_treatment_hari').notNull().default(14),
    batas_merah_maks: integer('batas_merah_maks').notNull().default(1),
    batas_kuning_maks: integer('batas_kuning_maks').notNull().default(2),
    status: text('status').notNull().default('draft'),
    catatan: text('catatan'),
    dibuat_oleh: text('dibuat_oleh').references(() => M_Anggota.id_perisai, {
      onUpdate: 'no action',
    }),
    dibuka_pada: integer('dibuka_pada'),
    ditutup_pada: integer('ditutup_pada'),
    created_at: integer('created_at')
      .notNull()
      .default(sql`(unixepoch())`),
    updated_at: integer('updated_at')
      .notNull()
      .default(sql`(unixepoch())`),
  },
  (t) => [
    uniqueIndex('sqlite_autoindex_T_Monev_Sesi_1').on(t.id_periode, t.nomor_monev),
    index('idx_t_monev_sesi_periode_status').on(t.id_periode, t.status),
  ],
);

export const T_Monev_Respons = sqliteTable(
  'T_Monev_Respons',
  {
    id_respons: integer('id_respons').primaryKey({ autoIncrement: true }),
    id_sesi: integer('id_sesi')
      .notNull()
      .references(() => T_Monev_Sesi.id_sesi, { onDelete: 'cascade', onUpdate: 'no action' }),
    id_perisai: text('id_perisai')
      .notNull()
      .references(() => M_Anggota.id_perisai, { onDelete: 'cascade', onUpdate: 'no action' }),
    jumlah_lomba_sistem: integer('jumlah_lomba_sistem').notNull().default(0),
    indikator: text('indikator').notNull(),
    kendala: text('kendala'),
    rencana_berikutnya: text('rencana_berikutnya'),
    butuh_pendampingan: integer('butuh_pendampingan').notNull().default(0),
    catatan_umum: text('catatan_umum'),
    dikirim_pada: integer('dikirim_pada')
      .notNull()
      .default(sql`(unixepoch())`),
    created_at: integer('created_at')
      .notNull()
      .default(sql`(unixepoch())`),
    updated_at: integer('updated_at')
      .notNull()
      .default(sql`(unixepoch())`),
  },
  (t) => [
    uniqueIndex('sqlite_autoindex_T_Monev_Respons_1').on(t.id_sesi, t.id_perisai),
    index('idx_t_monev_respons_perisai').on(t.id_perisai),
  ],
);

export const T_Monev_Tim = sqliteTable(
  'T_Monev_Tim',
  {
    id_monev_tim: integer('id_monev_tim').primaryKey({ autoIncrement: true }),
    id_respons: integer('id_respons')
      .notNull()
      .references(() => T_Monev_Respons.id_respons, { onDelete: 'cascade', onUpdate: 'no action' }),
    id_partisipasi: integer('id_partisipasi')
      .notNull()
      .references(() => T_Partisipasi_Lomba.id_partisipasi, {
        onDelete: 'cascade',
        onUpdate: 'no action',
      }),
    rating_keaktifan: integer('rating_keaktifan').notNull(),
    ringkasan_progres: text('ringkasan_progres'),
    created_at: integer('created_at')
      .notNull()
      .default(sql`(unixepoch())`),
    updated_at: integer('updated_at')
      .notNull()
      .default(sql`(unixepoch())`),
  },
  (t) => [
    uniqueIndex('sqlite_autoindex_T_Monev_Tim_1').on(t.id_respons, t.id_partisipasi),
    index('idx_t_monev_tim_partisipasi').on(t.id_partisipasi),
  ],
);

export const T_Monev_Catatan_Tim = sqliteTable(
  'T_Monev_Catatan_Tim',
  {
    id_catatan: integer('id_catatan').primaryKey({ autoIncrement: true }),
    id_respons: integer('id_respons')
      .notNull()
      .references(() => T_Monev_Respons.id_respons, { onDelete: 'cascade', onUpdate: 'no action' }),
    id_partisipasi: integer('id_partisipasi').references(() => T_Partisipasi_Lomba.id_partisipasi, {
      onUpdate: 'no action',
    }),
    isi_catatan: text('isi_catatan').notNull(),
    created_at: integer('created_at')
      .notNull()
      .default(sql`(unixepoch())`),
    updated_at: integer('updated_at')
      .notNull()
      .default(sql`(unixepoch())`),
  },
  (t) => [index('idx_t_monev_catatan_respons').on(t.id_respons)],
);

export const T_Monev_Rapor = sqliteTable(
  'T_Monev_Rapor',
  {
    id_rapor: integer('id_rapor').primaryKey({ autoIncrement: true }),
    id_sesi: integer('id_sesi')
      .notNull()
      .references(() => T_Monev_Sesi.id_sesi, { onDelete: 'cascade', onUpdate: 'no action' }),
    id_periode: integer('id_periode')
      .notNull()
      .references(() => M_Periode.id_periode, { onDelete: 'cascade', onUpdate: 'no action' }),
    id_perisai: text('id_perisai')
      .notNull()
      .references(() => M_Anggota.id_perisai, { onDelete: 'cascade', onUpdate: 'no action' }),
    jenis_rapor: text('jenis_rapor').notNull(),
    jumlah_lomba_awal: integer('jumlah_lomba_awal').notNull().default(0),
    jumlah_lomba_terakhir: integer('jumlah_lomba_terakhir').notNull().default(0),
    dimulai_pada: integer('dimulai_pada')
      .notNull()
      .default(sql`(unixepoch())`),
    tenggat_treatment: integer('tenggat_treatment').notNull(),
    hasil: text('hasil').notNull().default('dalam_treatment'),
    poin_sanksi: integer('poin_sanksi').notNull().default(0),
    sanksi_diterapkan_pada: integer('sanksi_diterapkan_pada'),
    diselesaikan_pada: integer('diselesaikan_pada'),
    catatan: text('catatan'),
    dibuat_oleh: text('dibuat_oleh').references(() => M_Anggota.id_perisai, {
      onUpdate: 'no action',
    }),
    created_at: integer('created_at')
      .notNull()
      .default(sql`(unixepoch())`),
    updated_at: integer('updated_at')
      .notNull()
      .default(sql`(unixepoch())`),
  },
  (t) => [
    uniqueIndex('sqlite_autoindex_T_Monev_Rapor_1').on(t.id_sesi, t.id_perisai),
    index('idx_t_monev_rapor_periode_perisai').on(t.id_periode, t.id_perisai),
    index('idx_t_monev_rapor_hasil_tenggat').on(t.hasil, t.tenggat_treatment),
  ],
);

export const T_Pendampingan = sqliteTable(
  'T_Pendampingan',
  {
    id_pendampingan: integer('id_pendampingan').primaryKey({ autoIncrement: true }),
    id_periode: integer('id_periode')
      .notNull()
      .references(() => M_Periode.id_periode, { onDelete: 'cascade', onUpdate: 'no action' }),
    id_pengaju: text('id_pengaju')
      .notNull()
      .references(() => M_Anggota.id_perisai, { onDelete: 'cascade', onUpdate: 'no action' }),
    id_partisipasi: integer('id_partisipasi').references(() => T_Partisipasi_Lomba.id_partisipasi, {
      onUpdate: 'no action',
    }),
    id_kategori: integer('id_kategori').references(() => M_Kategori_Lomba.id_kategori, {
      onUpdate: 'no action',
    }),
    id_mentor: integer('id_mentor').references(() => M_Mentor.id_mentor, {
      onUpdate: 'no action',
    }),
    jenis: text('jenis').notNull().default('mentor'),
    judul_lomba: text('judul_lomba').notNull(),
    target_submit: text('target_submit').notNull(),
    melewati_batas_h14: integer('melewati_batas_h14').notNull().default(0),
    link_draft_karya: text('link_draft_karya'),
    catatan_pengaju: text('catatan_pengaju'),
    status: text('status').notNull().default('menunggu'),
    catatan_kompres: text('catatan_kompres'),
    ditangani_oleh: text('ditangani_oleh').references(() => M_Anggota.id_perisai, {
      onUpdate: 'no action',
    }),
    created_at: integer('created_at')
      .notNull()
      .default(sql`(unixepoch())`),
    updated_at: integer('updated_at')
      .notNull()
      .default(sql`(unixepoch())`),
  },
  (t) => [
    index('idx_t_pendampingan_periode_status').on(t.id_periode, t.status),
    index('idx_t_pendampingan_pengaju').on(t.id_pengaju),
  ],
);

export const T_Sesi_Pendampingan = sqliteTable(
  'T_Sesi_Pendampingan',
  {
    id_sesi_pendampingan: integer('id_sesi_pendampingan').primaryKey({ autoIncrement: true }),
    id_pendampingan: integer('id_pendampingan')
      .notNull()
      .references(() => T_Pendampingan.id_pendampingan, {
        onDelete: 'cascade',
        onUpdate: 'no action',
      }),
    pertemuan_ke: integer('pertemuan_ke').notNull().default(1),
    tanggal_waktu: integer('tanggal_waktu').notNull(),
    mode: text('mode').notNull().default('daring'),
    lokasi_atau_tautan: text('lokasi_atau_tautan'),
    ringkasan: text('ringkasan'),
    status: text('status').notNull().default('terjadwal'),
    dicatat_oleh: text('dicatat_oleh').references(() => M_Anggota.id_perisai, {
      onUpdate: 'no action',
    }),
    created_at: integer('created_at')
      .notNull()
      .default(sql`(unixepoch())`),
    updated_at: integer('updated_at')
      .notNull()
      .default(sql`(unixepoch())`),
  },
  (t) => [index('idx_t_sesi_pendampingan_induk').on(t.id_pendampingan, t.tanggal_waktu)],
);

export const T_Tugas_Pendampingan = sqliteTable(
  'T_Tugas_Pendampingan',
  {
    id_tugas: integer('id_tugas').primaryKey({ autoIncrement: true }),
    id_sesi_pendampingan: integer('id_sesi_pendampingan')
      .notNull()
      .references(() => T_Sesi_Pendampingan.id_sesi_pendampingan, {
        onDelete: 'cascade',
        onUpdate: 'no action',
      }),
    id_perisai: text('id_perisai').references(() => M_Anggota.id_perisai, {
      onUpdate: 'no action',
    }),
    judul_tugas: text('judul_tugas').notNull(),
    deskripsi: text('deskripsi'),
    tenggat: text('tenggat').notNull(),
    status: text('status').notNull().default('belum'),
    link_hasil: text('link_hasil'),
    selesai_pada: integer('selesai_pada'),
    created_at: integer('created_at')
      .notNull()
      .default(sql`(unixepoch())`),
    updated_at: integer('updated_at')
      .notNull()
      .default(sql`(unixepoch())`),
  },
  (t) => [index('idx_t_tugas_pendampingan_sesi').on(t.id_sesi_pendampingan, t.status)],
);
