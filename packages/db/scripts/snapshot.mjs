/**
 * Membuat salinan SQLite lokal (skema saja) dari database Turso di .env,
 * dipakai HANYA untuk `prisma db pull` agar berjalan lintas platform (Windows/macOS/Linux)
 * tanpa memerlukan Turso CLI.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from 'dotenv';
import { createClient } from '@libsql/client';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pkgRoot = path.resolve(__dirname, '..');
const repoRoot = path.resolve(pkgRoot, '../..');
config({ path: path.join(repoRoot, '.env'), quiet: true });

const url = process.env.TURSO_DATABASE_URL;
const authToken = process.env.TURSO_AUTH_TOKEN;
if (!url) {
  console.error('TURSO_DATABASE_URL belum diisi di .env');
  process.exit(1);
}

const outDir = path.join(pkgRoot, '.local');
const outFile = path.join(outDir, 'snapshot.db');
fs.mkdirSync(outDir, { recursive: true });
if (fs.existsSync(outFile)) fs.unlinkSync(outFile);

const remote = createClient({ url, authToken });
const localUrl = `file:${outFile.replace(/\\/g, '/')}`;
const local = createClient({ url: localUrl });

try {
  console.log(`Mengambil skema dari ${url}...`);
  const res = await remote.execute(`
    SELECT type, name, sql
    FROM sqlite_master
    WHERE sql IS NOT NULL
      AND name NOT LIKE 'sqlite_%'
    ORDER BY
      CASE type
        WHEN 'table' THEN 1
        WHEN 'index' THEN 2
        WHEN 'view' THEN 3
        WHEN 'trigger' THEN 4
        ELSE 5
      END,
      name
  `);

  await local.execute('PRAGMA foreign_keys = OFF');
  let applied = 0;
  for (const row of res.rows) {
    let ddl = String(row.sql);
    // SQLite mengizinkan NULL pada `TEXT PRIMARY KEY` tanpa NOT NULL (tabel lama M_Anggota, T_Sesi, T_Media, T_Pengaturan),
    // sedangkan Prisma mewajibkan kolom @id bersifat non-nullable. Normalisasi hanya di salinan introspeksi lokal.
    if (row.type === 'table') {
      ddl = ddl.replace(/\bTEXT\s+PRIMARY\s+KEY\b(?!\s+NOT\s+NULL)/gi, 'TEXT PRIMARY KEY NOT NULL');
    }
    await local.execute(ddl);
    applied++;
  }
  await local.execute('PRAGMA foreign_keys = ON');

  console.log(`Selesai: ${path.relative(repoRoot, outFile)} (${applied} objek skema)`);
  console.log('Lanjut: pnpm db:pull && pnpm db:generate');
} finally {
  remote.close();
  local.close();
}
