/**
 * Menjalankan migrasi SQL aditif terhadap TURSO_DATABASE_URL di .env.
 * Pemakaian: pnpm db:migrate db/migrations/2026_12_19_kompres_portal.sql
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from 'dotenv';
import { createClient } from '@libsql/client';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../../..');
config({ path: path.join(repoRoot, '.env'), quiet: true });

const argPath = process.argv[2];
if (!argPath) {
  console.error('Pemakaian: pnpm db:migrate <path-berkas-sql>');
  process.exit(1);
}

const sqlPath = path.isAbsolute(argPath) ? argPath : path.resolve(repoRoot, argPath);
if (!fs.existsSync(sqlPath)) {
  console.error(`Berkas migrasi tidak ditemukan: ${sqlPath}`);
  process.exit(1);
}

const url = process.env.TURSO_DATABASE_URL;
const authToken = process.env.TURSO_AUTH_TOKEN;
if (!url) {
  console.error('TURSO_DATABASE_URL belum diisi di .env');
  process.exit(1);
}

const rawSql = fs.readFileSync(sqlPath, 'utf8');

// Tolak pernyataan destruktif (migrasi harus aditif)
const forbidden = /\b(DROP\s+TABLE|DROP\s+INDEX|DROP\s+COLUMN|TRUNCATE\s+TABLE|DELETE\s+FROM)\b/i;
const sqlWithoutComments = rawSql
  .replace(/--[^\r\n]*/g, '')
  .replace(/\/\*[\s\S]*?\*\//g, '');

if (forbidden.test(sqlWithoutComments)) {
  console.error('DITOLAK: Berkas migrasi mengandung pernyataan destruktif (DROP/TRUNCATE/DELETE).');
  process.exit(1);
}

/** Pisah statement SQL berdasarkan ';' di luar string literal tunggal. */
function splitStatements(sql) {
  const statements = [];
  let current = '';
  let inString = false;
  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i];
    if (ch === "'") {
      if (inString && sql[i + 1] === "'") {
        current += "''";
        i++;
        continue;
      }
      inString = !inString;
      current += ch;
      continue;
    }
    if (ch === ';' && !inString) {
      const trimmed = current.trim();
      if (trimmed) statements.push(trimmed);
      current = '';
      continue;
    }
    current += ch;
  }
  const tail = current.trim();
  if (tail) statements.push(tail);
  return statements;
}

const migrationId = path.basename(sqlPath, '.sql');
const client = createClient({ url, authToken });

try {
  const existing = await client.execute({
    sql: 'SELECT id, applied_at FROM _schema_migrations WHERE id = ?',
    args: [migrationId],
  });
  if (existing.rows.length > 0) {
    console.log(`Migrasi '${migrationId}' sudah tercatat di _schema_migrations. Dilewati.`);
    process.exit(0);
  }

  const statements = splitStatements(sqlWithoutComments);
  console.log(`Menjalankan ${statements.length} pernyataan dari ${path.relative(repoRoot, sqlPath)}...`);

  for (let idx = 0; idx < statements.length; idx++) {
    const stmt = statements[idx];
    const alterMatch = stmt.match(/^ALTER\s+TABLE\s+([A-Za-z0-9_]+)\s+ADD\s+COLUMN\s+([A-Za-z0-9_]+)/i);
    if (alterMatch) {
      const [, tableName, colName] = alterMatch;
      const info = await client.execute(`PRAGMA table_info(${tableName})`);
      const hasCol = info.rows.some((r) => String(r.name).toLowerCase() === colName.toLowerCase());
      if (hasCol) {
        console.log(`  [${idx + 1}/${statements.length}] Kolom ${tableName}.${colName} sudah ada, dilewati.`);
        continue;
      }
    }
    await client.execute(stmt);
    const preview = stmt.replace(/\s+/g, ' ').slice(0, 72);
    console.log(`  [${idx + 1}/${statements.length}] OK: ${preview}`);
  }

  console.log(`Selesai menerapkan migrasi '${migrationId}'.`);
} finally {
  client.close();
}
