import { PrismaLibSql } from '@prisma/adapter-libsql';
import { PrismaClient } from './generated/client';

export * from './generated/client';

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
  prismaUrl?: string;
};

/**
 * Mengembalikan klien Prisma berbasis adapter libSQL (Turso).
 * Kompatibel dengan Node.js maupun Cloudflare Workers (dengan flag nodejs_compat).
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
