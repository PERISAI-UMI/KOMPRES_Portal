/**
 * Fixture setup, verifikasi DB, dan cleanup otomatis untuk Playwright E2E.
 * Pemakaian:
 *   node packages/db/scripts/e2e-fixture.mjs setup
 *   node packages/db/scripts/e2e-fixture.mjs verify "<judul_kompetisi>"
 *   node packages/db/scripts/e2e-fixture.mjs cleanup
 */
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from 'dotenv';
import { createClient } from '@libsql/client';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../../..');
config({ path: path.join(repoRoot, '.env'), quiet: true });

const TEST_PASSWORD = 'E2eKompresPassword2027!';
const PRN_PENGURUS = 'PRNE2EP1';
const PRN_TEAMMATE = 'PRNE2EP2';
const PRN_ADMIN = 'PRNE2EA1';
const PRN_INACTIVE = 'PRNE2EX1';
const ALL_PRNS = [PRN_PENGURUS, PRN_TEAMMATE, PRN_ADMIN, PRN_INACTIVE];

function hashPasswordPbkdf2(password) {
  const salt = crypto.randomBytes(16);
  const key = crypto.pbkdf2Sync(password, salt, 10_000, 32, 'sha256');
  return `pbkdf2$10000$sha256$${salt.toString('hex')}:${key.toString('hex')}`;
}

const url = process.env.TURSO_DATABASE_URL;
const authToken = process.env.TURSO_AUTH_TOKEN;
if (!url) {
  console.error('TURSO_DATABASE_URL belum diisi');
  process.exit(1);
}

const client = createClient({ url, authToken });
const placeholders = ALL_PRNS.map(() => '?').join(',');

async function cleanup() {
  const akuns = await client.execute({
    sql: `SELECT id_akun FROM M_Akun WHERE id_perisai IN (${placeholders})`,
    args: ALL_PRNS,
  });
  const akunIds = akuns.rows.map((r) => Number(r.id_akun));

  const parts = await client.execute({
    sql: `SELECT id_partisipasi FROM T_Partisipasi_Lomba WHERE id_pelapor IN (${placeholders}) OR judul_kompetisi LIKE '[E2E]%'`,
    args: ALL_PRNS,
  });
  const partIds = parts.rows.map((r) => Number(r.id_partisipasi));

  if (partIds.length > 0) {
    const pPh = partIds.map(() => '?').join(',');
    await client.execute({
      sql: `DELETE FROM T_Prestasi WHERE id_partisipasi IN (${pPh})`,
      args: partIds,
    });
    await client.execute({
      sql: `DELETE FROM T_Partisipasi_Lomba WHERE id_partisipasi IN (${pPh})`,
      args: partIds,
    });
  }

  await client.execute({
    sql: `DELETE FROM T_Notifikasi WHERE id_perisai IN (${placeholders}) OR dibuat_oleh IN (${placeholders})`,
    args: [...ALL_PRNS, ...ALL_PRNS],
  });

  const mediaRows = await client.execute({
    sql: `SELECT kunci_storage FROM T_Media WHERE diunggah_oleh IN (${placeholders})`,
    args: ALL_PRNS,
  });
  const uploadRoot = path.resolve(
    path.join(repoRoot, 'apps/kompres'),
    process.env.UPLOAD_DIR?.trim() || './uploads',
  );
  for (const row of mediaRows.rows) {
    const key = String(row.kunci_storage ?? '').replace(/^\/+/, '');
    if (!key) continue;
    const targetPath = path.resolve(uploadRoot, key);
    if (targetPath.startsWith(uploadRoot + path.sep)) {
      await fs.unlink(targetPath).catch(() => {});
    }
  }

  await client.execute({
    sql: `DELETE FROM T_Media WHERE diunggah_oleh IN (${placeholders})`,
    args: ALL_PRNS,
  });

  if (akunIds.length > 0) {
    const aPh = akunIds.map(() => '?').join(',');
    await client.execute({ sql: `DELETE FROM T_Audit_Log WHERE id_akun IN (${aPh})`, args: akunIds });
    await client.execute({ sql: `DELETE FROM T_Sesi WHERE id_akun IN (${aPh})`, args: akunIds });
    await client.execute({ sql: `DELETE FROM T_Akun_Role WHERE id_akun IN (${aPh})`, args: akunIds });
    await client.execute({ sql: `DELETE FROM M_Akun WHERE id_akun IN (${aPh})`, args: akunIds });
  }

  await client.execute({
    sql: `DELETE FROM M_Anggota WHERE id_perisai IN (${placeholders})`,
    args: ALL_PRNS,
  });
}

async function setup() {
  await cleanup();
  const passwordHash = hashPasswordPbkdf2(TEST_PASSWORD);

  const rolesRes = await client.execute(
    "SELECT id_role, nama_role FROM M_Role WHERE modul = 'kompres' AND nama_role IN ('KOMPRES_PENGURUS','KOMPRES_ADMIN')",
  );
  const roleMap = new Map(rolesRes.rows.map((r) => [String(r.nama_role), Number(r.id_role)]));
  const rolePengurus = roleMap.get('KOMPRES_PENGURUS');
  const roleAdmin = roleMap.get('KOMPRES_ADMIN');
  if (!rolePengurus || !roleAdmin) {
    throw new Error('Role KOMPRES_PENGURUS / KOMPRES_ADMIN tidak ditemukan di M_Role');
  }

  const users = [
    {
      prn: PRN_PENGURUS,
      nama: 'E2E Pengurus Pelapor',
      nim: '999000101',
      email: 'e2e.pengurus1@test.perisai.local',
      status: 'aktif',
      isActive: 1,
      roles: [rolePengurus],
    },
    {
      prn: PRN_TEAMMATE,
      nama: 'E2E Rekan Tim Aktif',
      nim: '999000102',
      email: 'e2e.pengurus2@test.perisai.local',
      status: 'aktif',
      isActive: 1,
      roles: [rolePengurus],
    },
    {
      prn: PRN_ADMIN,
      nama: 'E2E Verifikator Kompres',
      nim: '999000103',
      email: 'e2e.admin@test.perisai.local',
      status: 'aktif',
      isActive: 1,
      roles: [rolePengurus, roleAdmin],
    },
    {
      prn: PRN_INACTIVE,
      nama: 'E2E Akun Nonaktif',
      nim: '999000104',
      email: 'e2e.nonaktif@test.perisai.local',
      status: 'alumni',
      isActive: 0,
      roles: [rolePengurus],
    },
  ];

  for (const u of users) {
    await client.execute({
      sql: `INSERT INTO M_Anggota (id_perisai, nama_lengkap, nim, angkatan, gen, email, status)
            VALUES (?, ?, ?, 2024, 12, ?, ?)`,
      args: [u.prn, u.nama, u.nim, u.email, u.status],
    });

    const ins = await client.execute({
      sql: `INSERT INTO M_Akun (id_perisai, id_role, password_hash, is_active)
            VALUES (?, ?, ?, ?)`,
      args: [u.prn, u.roles[0], passwordHash, u.isActive],
    });
    const idAkun = Number(ins.lastInsertRowid);

    for (const rId of u.roles) {
      await client.execute({
        sql: 'INSERT INTO T_Akun_Role (id_akun, id_role) VALUES (?, ?)',
        args: [idAkun, rId],
      });
    }
  }
}

async function verify(title) {
  const partRes = await client.execute({
    sql: 'SELECT id_partisipasi, tahap_tertinggi FROM T_Partisipasi_Lomba WHERE judul_kompetisi = ? LIMIT 1',
    args: [title],
  });
  const part = partRes.rows[0];
  if (!part) throw new Error('Partisipasi E2E tidak ditemukan');

  const idPart = Number(part.id_partisipasi);
  const poinRes = await client.execute({
    sql: 'SELECT id_perisai, jenis_poin, poin_didapat FROM T_Poin_Lomba WHERE id_partisipasi = ?',
    args: [idPart],
  });
  const prestasiRes = await client.execute({
    sql: 'SELECT id_prestasi, id_perisai FROM T_Prestasi WHERE id_partisipasi = ? LIMIT 1',
    args: [idPart],
  });
  const prestasi = prestasiRes.rows[0];
  let prestasiMembersCount = 0;
  if (prestasi) {
    const pm = await client.execute({
      sql: 'SELECT COUNT(*) AS cnt FROM T_Prestasi_Anggota WHERE id_prestasi = ?',
      args: [Number(prestasi.id_prestasi)],
    });
    prestasiMembersCount = Number(pm.rows[0]?.cnt ?? 0);
  }

  console.log(
    JSON.stringify({
      tahap_tertinggi: part.tahap_tertinggi,
      poinRows: poinRes.rows.map((r) => ({
        id_perisai: String(r.id_perisai),
        jenis_poin: String(r.jenis_poin),
        poin_didapat: Number(r.poin_didapat),
      })),
      prestasiOwner: prestasi ? String(prestasi.id_perisai) : null,
      prestasiMembersCount,
    }),
  );
}

try {
  const cmd = process.argv[2];
  if (cmd === 'setup') await setup();
  else if (cmd === 'cleanup') await cleanup();
  else if (cmd === 'verify') await verify(process.argv[3] ?? '');
  else throw new Error(`Perintah tidak dikenali: ${cmd}`);
} finally {
  client.close();
}
