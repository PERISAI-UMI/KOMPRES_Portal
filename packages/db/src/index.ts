import { PrismaLibSql } from '@prisma/adapter-libsql/web';
import { PrismaClient } from './generated/client';

export * from './generated/client';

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

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
  prismaUrl?: string;
};

function isCloudflareWorkersRuntime(): boolean {
  if (Symbol.for('__cloudflare-context__') in globalThis) return true;
  const nav = (globalThis as { navigator?: { userAgent?: string } }).navigator;
  return nav?.userAgent === 'Cloudflare-Workers';
}

/**
 * Mengembalikan klien Prisma berbasis adapter libSQL Web/HTTP (Turso).
 * Memakai `@prisma/adapter-libsql/web` (`@libsql/client/web`) tanpa binary native.
 *
 * PENTING: Di Cloudflare Workers (`workerd`), JANGAN berbagi satu instance PrismaClient
 * global antar request karena `@prisma/adapter-libsql/web` memakai `async-mutex` internal.
 * Promise yang mengantre pada mutex lintas request akan memicu warning cross-request
 * resolution dan deadlock ("Worker's code had hung"). Karena itu, di Workers klien
 * dibuat per panggilan (HTTP stateless), sedangkan di Node.js tetap memakai singleton.
 */
export function getDb(): PrismaClient {
  const url = getRuntimeEnv('TURSO_DATABASE_URL');
  if (!url) throw new Error('TURSO_DATABASE_URL belum diisi');

  const isWorkers = isCloudflareWorkersRuntime();
  if (!isWorkers && globalForPrisma.prisma && globalForPrisma.prismaUrl === url) {
    return globalForPrisma.prisma;
  }

  const adapter = new PrismaLibSql({
    url,
    authToken: getRuntimeEnv('TURSO_AUTH_TOKEN'),
  });
  const client = new PrismaClient({ adapter });

  if (!isWorkers) {
    globalForPrisma.prisma = client;
    globalForPrisma.prismaUrl = url;
  }

  return client;
}
