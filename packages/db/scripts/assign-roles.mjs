/**
 * Menugaskan role awal modul 'kompres' pada T_Akun_Role secara idempoten (INSERT OR IGNORE)
 * sesuai docs/perisai-kompres-web-spec.json → database.data_seed.assignment:
 *   - KOMPRES_PENGURUS : semua pengurus aktif (M_Akun.is_active=1, M_Anggota.status='aktif')
 *   - KOMPRES_ADMIN    : HANYA pengurus aktif Departemen KOMPRES pada periode aktif
 *   - KOMPRES_PSDM     : pengurus aktif Departemen PSDM pada periode aktif
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from 'dotenv';
import { createClient } from '@libsql/client';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../../..');
config({ path: path.join(repoRoot, '.env'), quiet: true });

const url = process.env.TURSO_DATABASE_URL;
const authToken = process.env.TURSO_AUTH_TOKEN;
if (!url) {
  console.error('TURSO_DATABASE_URL belum diisi di .env');
  process.exit(1);
}

const client = createClient({ url, authToken });

try {
  // 1. KOMPRES_PENGURUS untuk semua pengurus aktif
  const rPengurus = await client.execute(`
    INSERT OR IGNORE INTO T_Akun_Role (id_akun, id_role)
    SELECT a.id_akun, r.id_role
    FROM M_Akun a
    JOIN M_Anggota m ON m.id_perisai = a.id_perisai
    JOIN M_Role r ON r.nama_role = 'KOMPRES_PENGURUS' AND r.modul = 'kompres'
    WHERE a.is_active = 1
      AND m.status = 'aktif'
      AND m.deleted_at IS NULL
  `);

  // 2. KOMPRES_ADMIN khusus pengurus aktif Departemen KOMPRES pada periode aktif
  const rAdmin = await client.execute(`
    INSERT OR IGNORE INTO T_Akun_Role (id_akun, id_role)
    SELECT a.id_akun, r.id_role
    FROM M_Akun a
    JOIN M_Anggota m ON m.id_perisai = a.id_perisai
    JOIN T_Kepengurusan k ON k.id_perisai = m.id_perisai
    JOIN M_Periode p ON p.id_periode = k.id_periode AND p.is_active = 1
    JOIN M_Departemen d ON d.id_departemen = k.id_departemen AND UPPER(d.singkatan) = 'KOMPRES'
    JOIN M_Role r ON r.nama_role = 'KOMPRES_ADMIN' AND r.modul = 'kompres'
    WHERE a.is_active = 1
      AND m.status = 'aktif'
      AND m.deleted_at IS NULL
  `);

  // 3. KOMPRES_PSDM khusus pengurus aktif Departemen PSDM pada periode aktif
  const rPsdm = await client.execute(`
    INSERT OR IGNORE INTO T_Akun_Role (id_akun, id_role)
    SELECT a.id_akun, r.id_role
    FROM M_Akun a
    JOIN M_Anggota m ON m.id_perisai = a.id_perisai
    JOIN T_Kepengurusan k ON k.id_perisai = m.id_perisai
    JOIN M_Periode p ON p.id_periode = k.id_periode AND p.is_active = 1
    JOIN M_Departemen d ON d.id_departemen = k.id_departemen AND UPPER(d.singkatan) = 'PSDM'
    JOIN M_Role r ON r.nama_role = 'KOMPRES_PSDM' AND r.modul = 'kompres'
    WHERE a.is_active = 1
      AND m.status = 'aktif'
      AND m.deleted_at IS NULL
  `);

  console.log('Penambahan baris baru T_Akun_Role:', {
    KOMPRES_PENGURUS: rPengurus.rowsAffected,
    KOMPRES_ADMIN: rAdmin.rowsAffected,
    KOMPRES_PSDM: rPsdm.rowsAffected,
  });

  const summary = await client.execute(`
    SELECT r.nama_role, COUNT(ar.id_akun) AS total_akun
    FROM M_Role r
    LEFT JOIN T_Akun_Role ar ON ar.id_role = r.id_role
    WHERE r.modul = 'kompres'
    GROUP BY r.id_role
    ORDER BY r.nama_role
  `);
  console.log('Ringkasan total akun per role Kompres:', summary.rows);
} finally {
  client.close();
}
