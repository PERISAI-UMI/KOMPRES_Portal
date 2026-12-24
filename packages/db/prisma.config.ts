import { config } from 'dotenv';
import { defineConfig } from 'prisma/config';

// Prisma CLI dijalankan dari packages/db (pnpm --filter), jadi .env root ada di ../../.env
config({ path: '../../.env', quiet: true });

// Prisma CLI hanya dipakai untuk `db pull` (introspeksi) dan `generate`.
// Introspeksi dilakukan terhadap SALINAN SQLite lokal (scripts/db-snapshot.sh),
// bukan langsung ke Turso. Jangan pernah memakai migrate/db push (lihat AGENTS.md).
const url = process.env.PRISMA_INTROSPECT_URL ?? 'file:./.local/snapshot.db';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  datasource: { url },
});
