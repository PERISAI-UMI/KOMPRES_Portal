import { PrismaLibSql } from '@prisma/adapter-libsql/web';
import { PrismaClient } from './generated/client';

export * from './generated/client';

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
  prismaUrl?: string;
};

/**
 * Mengembalikan klien Prisma berbasis adapter libSQL Web/HTTP (Turso).
 * Memakai `@prisma/adapter-libsql/web` (`@libsql/client/web`) tanpa binary native,
 * sehingga 100% kompatibel dengan Cloudflare Workers (`workerd`) maupun Node.js.
 */
export function getDb(): PrismaClient {
  const url = process.env.TURSO_DATABASE_URL?.trim();
  if (!url) throw new Error('TURSO_DATABASE_URL belum diisi');

  if (globalForPrisma.prisma && globalForPrisma.prismaUrl === url) {
    return globalForPrisma.prisma;
  }

  const adapter = new PrismaLibSql({
    url,
    authToken: process.env.TURSO_AUTH_TOKEN?.trim(),
  });
  const client = new PrismaClient({ adapter });

  globalForPrisma.prisma = client;
  globalForPrisma.prismaUrl = url;
  return client;
}
