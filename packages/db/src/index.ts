import { createClient, type Client } from '@libsql/client/web';
import { drizzle, type LibSQLDatabase } from 'drizzle-orm/libsql';
import * as schema from './schema';

export * from './schema';
export {
  and,
  asc,
  count,
  desc,
  eq,
  gt,
  gte,
  inArray,
  isNotNull,
  isNull,
  like,
  lt,
  lte,
  max,
  min,
  ne,
  notInArray,
  or,
  sql,
  sum,
} from 'drizzle-orm';
export type { Client as LibSQLClient } from '@libsql/client/web';

export type AppDatabase = LibSQLDatabase<typeof schema>;
export type DbOrTx = AppDatabase | Parameters<Parameters<AppDatabase['transaction']>[0]>[0];

type RuntimeEnv = Record<string, string | undefined>;

/**
 * Cloudflare bindings are available from the request context in workerd. Node's
 * process.env is still used first so the same package works in Node/PM2 and in
 * local tests. The context lookup prevents database routes from failing with a
 * masked React Server Components error when workerd has not populated
 * process.env.
 */
export function getRuntimeEnv(name: string): string | undefined {
  const processEnv = (globalThis as typeof globalThis & { process?: { env?: RuntimeEnv } }).process
    ?.env;
  const processValue = processEnv?.[name]?.trim();
  if (processValue) return processValue;

  const cloudflareContext = (
    globalThis as typeof globalThis & {
      [key: symbol]: { env?: RuntimeEnv } | undefined;
    }
  )[Symbol.for('__cloudflare-context__')];
  const contextValue = cloudflareContext?.env?.[name]?.trim();
  return contextValue || undefined;
}

let cached: { key: string; client: Client; db: AppDatabase } | null = null;

function getOrCreateConnection(): { client: Client; db: AppDatabase } {
  const url = getRuntimeEnv('TURSO_DATABASE_URL');
  if (!url) throw new Error('TURSO_DATABASE_URL belum diisi');
  const authToken = getRuntimeEnv('TURSO_AUTH_TOKEN');

  const cacheKey = `${url}:${authToken ?? ''}`;
  if (cached && cached.key === cacheKey) {
    return { client: cached.client, db: cached.db };
  }

  const client = createClient({ url, authToken });
  const db = drizzle(client, { schema });
  cached = { key: cacheKey, client, db };
  return { client, db };
}

/**
 * Mengembalikan instance Drizzle ORM berbasis `@libsql/client/web` (HTTP stateless).
 * Menggunakan isolate-level cache berdasarkan `${url}:${authToken ?? ''}`, aman di
 * Cloudflare Workers (`workerd`) maupun Node.js tanpa `async-mutex`.
 */
export function getDb(): AppDatabase {
  return getOrCreateConnection().db;
}

/**
 * Mengembalikan klien mentah `@libsql/client/web` untuk query CTE/raw SQL kompleks
 * atau batch write atomic.
 */
export function getRawClient(): Client {
  return getOrCreateConnection().client;
}
