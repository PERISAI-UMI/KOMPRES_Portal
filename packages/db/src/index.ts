import { PrismaLibSql } from '@prisma/adapter-libsql';
import { PrismaClient } from './generated/client';

export * from './generated/client';

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

/** Satu klien per proses Node (server sendiri, bukan Workers). */
export function getDb(): PrismaClient {
  if (globalForPrisma.prisma) return globalForPrisma.prisma;

  const url = process.env.TURSO_DATABASE_URL;
  if (!url) throw new Error('TURSO_DATABASE_URL belum diisi');

  const adapter = new PrismaLibSql({ url, authToken: process.env.TURSO_AUTH_TOKEN });
  const client = new PrismaClient({ adapter });

  globalForPrisma.prisma = client;
  return client;
}
