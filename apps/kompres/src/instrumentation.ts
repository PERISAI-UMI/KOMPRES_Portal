/**
 * Di monorepo, Next.js hanya membaca .env dari folder apps/kompres.
 * Hook register() ini memuat .env root repo saat server Node.js mulai berjalan
 * jika variabel belum diinjeksi oleh host/Docker.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs' && !process.env.TURSO_DATABASE_URL) {
    const [{ default: path }, { loadEnvConfig }] = await Promise.all([
      import('node:path'),
      import('@next/env'),
    ]);
    const repoRoot = path.resolve(/*turbopackIgnore: true*/ process.cwd(), '../..');
    loadEnvConfig(repoRoot);
  }
}
