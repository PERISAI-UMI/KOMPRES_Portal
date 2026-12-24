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

type RequestErrorContext = {
  routerKind: string;
  routePath: string;
  routeType: string;
  renderSource?: string;
  revalidateReason?: string;
};

type RequestErrorRequest = {
  path: string;
  method: string;
};

/**
 * React production error #441 only exposes a digest to the browser. Keep the
 * underlying server exception in Worker observability logs without logging
 * request headers, cookies, or other potentially sensitive request data.
 */
export function onRequestError(
  error: unknown,
  request: RequestErrorRequest,
  context: RequestErrorContext,
) {
  const errorRecord = error instanceof Error ? error : new Error(String(error));
  console.error('[portal-request-error]', {
    message: errorRecord.message,
    digest: 'digest' in errorRecord ? (errorRecord as Error & { digest?: string }).digest : undefined,
    path: request.path,
    method: request.method,
    routerKind: context.routerKind,
    routePath: context.routePath,
    routeType: context.routeType,
    renderSource: context.renderSource,
  });
}
