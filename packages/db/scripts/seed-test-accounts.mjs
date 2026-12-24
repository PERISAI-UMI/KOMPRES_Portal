/**
 * Membuat atau menghapus 3 akun uji login (1 per role modul kompres) di DB staging.
 * Tidak mengubah akun maupun kata sandi pengurus asli.
 *
 * Pemakaian:
 *   npm run db:seed-test   (membuat / menyegarkan 3 akun uji)
 *   npm run db:clean-test  (menghapus 3 akun uji beserta data tesnya)
 */
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from 'dotenv';
import { createClient } from '@libsql/client';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../../..');
config({ path: path.join(repoRoot, '.env'), quiet: true });

const TEST_PASSWORD = process.env.TEST_ACCOUNT_PASSWORD?.trim() || 'PerisaiTest2027!';

const TEST_ACCOUNTS = [
  {
    prn: 'PRNTEST1',
    nama: 'Uji Admin Kompres',
    nim: '999100001',
    email: 'admin.kompres@test.perisai.local',
    departemen: 'Kompetisi dan Prestasi',
    jabatan: 'Staf Ahli',
    tier: 'staf',
    roles: ['KOMPRES_ADMIN', 'KOMPRES_PENGURUS'],
  },
  {
    prn: 'PRNTEST2',
    nama: 'Uji Pengurus Biasa',
    nim: '999100002',
    email: 'pengurus@test.perisai.local',
    departemen: 'Riset dan Teknologi',
    jabatan: 'Anggota',
    tier: 'anggota',
    roles: ['KOMPRES_PENGURUS'],
  },
  {
    prn: 'PRNTEST3',
    nama: 'Uji Tim PSDM',
    nim: '999100003',
    email: 'psdm@test.perisai.local',
    departemen: 'Pengembangan Sumber Daya Manusia',
    jabatan: 'Staf Ahli',
    tier: 'staf',
    roles: ['KOMPRES_PSDM', 'KOMPRES_PENGURUS'],
  },
];

function hashPasswordPbkdf2(password) {
  const salt = crypto.randomBytes(16);
  const key = crypto.pbkdf2Sync(password, salt, 10_000, 32, 'sha256');
  return `pbkdf2$10000$sha256$${salt.toString('hex')}:${key.toString('hex')}`;
}

const url = process.env.TURSO_DATABASE_URL;
const authToken = process.env.TURSO_AUTH_TOKEN;
if (!url) {
  console.error('TURSO_DATABASE_URL belum diisi di .env');
  process.exit(1);
}

const client = createClient({ url, authToken });
const allPrns = TEST_ACCOUNTS.map((a) => a.prn);
const ph = allPrns.map(() => '?').join(',');

async function clean() {
  const akuns = await client.execute({
    sql: `SELECT id_akun FROM M_Akun WHERE id_perisai IN (${ph})`,
    args: allPrns,
  });
  const akunIds = akuns.rows.map((r) => Number(r.id_akun));

  const parts = await client.execute({
    sql: `SELECT id_partisipasi FROM T_Partisipasi_Lomba WHERE id_pelapor IN (${ph})`,
    args: allPrns,
  });
  const partIds = parts.rows.map((r) => Number(r.id_partisipasi));
  if (partIds.length > 0) {
    const pPh = partIds.map(() => '?').join(',');
    await client.execute({ sql: `DELETE FROM T_Prestasi WHERE id_partisipasi IN (${pPh})`, args: partIds });
    await client.execute({ sql: `DELETE FROM T_Partisipasi_Lomba WHERE id_partisipasi IN (${pPh})`, args: partIds });
  }

  await client.execute({
    sql: `DELETE FROM T_Notifikasi WHERE id_perisai IN (${ph}) OR dibuat_oleh IN (${ph})`,
    args: [...allPrns, ...allPrns],
  });
  await client.execute({
    sql: `DELETE FROM T_Media WHERE diunggah_oleh IN (${ph})`,
    args: allPrns,
  });
  await client.execute({
    sql: `DELETE FROM T_Kepengurusan WHERE id_perisai IN (${ph})`,
    args: allPrns,
  });

  if (akunIds.length > 0) {
    const aPh = akunIds.map(() => '?').join(',');
    await client.execute({ sql: `DELETE FROM T_Audit_Log WHERE id_akun IN (${aPh})`, args: akunIds });
    await client.execute({ sql: `DELETE FROM T_Sesi WHERE id_akun IN (${aPh})`, args: akunIds });
    await client.execute({ sql: `DELETE FROM T_Akun_Role WHERE id_akun IN (${aPh})`, args: akunIds });
    await client.execute({ sql: `DELETE FROM M_Akun WHERE id_akun IN (${aPh})`, args: akunIds });
  }

  await client.execute({
    sql: `DELETE FROM M_Anggota WHERE id_perisai IN (${ph})`,
    args: allPrns,
  });
}

async function seed() {
  const rolesRes = await client.execute(
    "SELECT id_role, nama_role FROM M_Role WHERE modul = 'kompres'",
  );
  const roleMap = new Map(rolesRes.rows.map((r) => [String(r.nama_role), Number(r.id_role)]));

  const deptRes = await client.execute('SELECT id_departemen, nama_departemen FROM M_Departemen');
  const deptMap = new Map(deptRes.rows.map((r) => [String(r.nama_departemen), Number(r.id_departemen)]));

  const jabRes = await client.execute('SELECT id_jabatan, nama_jabatan FROM M_Jabatan');
  const jabMap = new Map(jabRes.rows.map((r) => [String(r.nama_jabatan), Number(r.id_jabatan)]));

  const periodeRes = await client.execute(
    'SELECT id_periode FROM M_Periode WHERE is_active = 1 ORDER BY id_periode DESC LIMIT 1',
  );
  const activePeriodeId = periodeRes.rows[0] ? Number(periodeRes.rows[0].id_periode) : null;

  const nowEpoch = Math.floor(Date.now() / 1000);
  const passwordHash = hashPasswordPbkdf2(TEST_PASSWORD);

  for (const acc of TEST_ACCOUNTS) {
    const primaryRoleId = roleMap.get(acc.roles[0]);
    if (!primaryRoleId) {
      throw new Error(`Role ${acc.roles[0]} tidak ditemukan di M_Role (modul='kompres')`);
    }

    await client.execute({
      sql: `INSERT INTO M_Anggota (id_perisai, nama_lengkap, nim, angkatan, gen, email, status, updated_at)
            VALUES (?, ?, ?, 2024, 12, ?, 'aktif', ?)
            ON CONFLICT(id_perisai) DO UPDATE SET
              nama_lengkap = excluded.nama_lengkap,
              email = excluded.email,
              status = 'aktif',
              deleted_at = NULL,
              updated_at = excluded.updated_at`,
      args: [acc.prn, acc.nama, acc.nim, acc.email, nowEpoch],
    });

    const existingAkun = await client.execute({
      sql: 'SELECT id_akun FROM M_Akun WHERE id_perisai = ? LIMIT 1',
      args: [acc.prn],
    });

    let idAkun;
    if (existingAkun.rows[0]) {
      idAkun = Number(existingAkun.rows[0].id_akun);
      await client.execute({
        sql: 'UPDATE M_Akun SET id_role = ?, password_hash = ?, is_active = 1, updated_at = ? WHERE id_akun = ?',
        args: [primaryRoleId, passwordHash, nowEpoch, idAkun],
      });
    } else {
      const ins = await client.execute({
        sql: 'INSERT INTO M_Akun (id_perisai, id_role, password_hash, is_active, created_at, updated_at) VALUES (?, ?, ?, 1, ?, ?)',
        args: [acc.prn, primaryRoleId, passwordHash, nowEpoch, nowEpoch],
      });
      idAkun = Number(ins.lastInsertRowid);
    }

    await client.execute({
      sql: 'DELETE FROM T_Akun_Role WHERE id_akun = ?',
      args: [idAkun],
    });
    for (const roleName of acc.roles) {
      const rId = roleMap.get(roleName);
      if (!rId) throw new Error(`Role ${roleName} tidak ditemukan di M_Role`);
      await client.execute({
        sql: 'INSERT INTO T_Akun_Role (id_akun, id_role) VALUES (?, ?)',
        args: [idAkun, rId],
      });
    }

    if (activePeriodeId) {
      const idDept = deptMap.get(acc.departemen) ?? null;
      const idJab = jabMap.get(acc.jabatan) ?? jabMap.get('Anggota') ?? 6;
      const existingKep = await client.execute({
        sql: 'SELECT id_kepengurusan FROM T_Kepengurusan WHERE id_perisai = ? AND id_periode = ? LIMIT 1',
        args: [acc.prn, activePeriodeId],
      });
      if (existingKep.rows[0]) {
        await client.execute({
          sql: 'UPDATE T_Kepengurusan SET id_jabatan = ?, id_departemen = ?, tier = ?, status = ?, updated_at = ? WHERE id_kepengurusan = ?',
          args: [idJab, idDept, acc.tier, 'aktif', nowEpoch, Number(existingKep.rows[0].id_kepengurusan)],
        });
      } else {
        await client.execute({
          sql: `INSERT INTO T_Kepengurusan (id_periode, id_perisai, id_jabatan, id_departemen, tier, status, urutan, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, 'aktif', 99, ?, ?)`,
          args: [activePeriodeId, acc.prn, idJab, idDept, acc.tier, nowEpoch, nowEpoch],
        });
      }
    }
  }

  console.log('Berhasil menyiapkan 3 akun uji login di database staging:');
  for (const acc of TEST_ACCOUNTS) {
    console.log(`- ${acc.roles.join(' + ')} | PRN: ${acc.prn} | Email: ${acc.email}`);
  }
}

try {
  const cmd = process.argv[2] || 'seed';
  if (cmd === 'seed') {
    await seed();
  } else if (cmd === 'clean') {
    await clean();
    console.log('Berhasil menghapus 3 akun uji login dari database staging.');
  } else {
    throw new Error(`Perintah tidak dikenali: ${cmd} (gunakan seed atau clean)`);
  }
} finally {
  client.close();
}
