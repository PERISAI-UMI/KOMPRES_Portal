import crypto from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { NextResponse } from 'next/server';
import { invalidateCategoryCache, invalidateOpportunitiesCache } from '@/lib/master-cache';

export const dynamic = 'force-dynamic';

const ALLOWED_STATIC_PATHS = new Set([
  '/',
  '/peluang',
  '/kompres/peluang',
  '/lapor/baru',
  '/kompres',
]);

function verifyRevalidateSecret(request: Request): { ok: boolean; status?: number; error?: string } {
  const secret = (process.env.REVALIDATE_SECRET || process.env.CRON_SECRET)?.trim();
  if (!secret) {
    return {
      ok: false,
      status: 503,
      error: 'REVALIDATE_SECRET belum dikonfigurasi di server.',
    };
  }

  const authHeader = request.headers.get('authorization')?.trim() ?? '';
  const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const altHeader = request.headers.get('x-revalidate-secret')?.trim() ?? '';
  const candidate = bearer || altHeader;

  if (!candidate) {
    return { ok: false, status: 401, error: 'Token revalidate tidak ditemukan.' };
  }

  const a = Buffer.from(candidate);
  const b = Buffer.from(secret);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { ok: false, status: 403, error: 'Token revalidate tidak valid.' };
  }

  return { ok: true };
}

/**
 * Endpoint revalidate cache peluang & kategori di Portal Kompres.
 * Dapat dipanggil oleh Web Sistem Informasi (CMS) setelah peluang diubah dari CMS.
 */
export async function POST(request: Request) {
  const auth = verifyRevalidateSecret(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  let body: { slug?: unknown; paths?: unknown; scope?: unknown } = {};
  try {
    const text = await request.text();
    if (text.trim()) {
      body = JSON.parse(text) as { slug?: unknown; paths?: unknown; scope?: unknown };
    }
  } catch {
    return NextResponse.json({ error: 'Format body JSON tidak valid.' }, { status: 400 });
  }

  invalidateOpportunitiesCache();
  invalidateCategoryCache();

  const targets = new Set<string>(['/', '/peluang', '/kompres/peluang', '/lapor/baru']);

  if (typeof body.slug === 'string' && /^[a-z0-9-]+$/i.test(body.slug.trim())) {
    targets.add(`/peluang/${body.slug.trim()}`);
  }

  if (Array.isArray(body.paths)) {
    for (const raw of body.paths) {
      if (typeof raw !== 'string') continue;
      const p = raw.trim();
      if (ALLOWED_STATIC_PATHS.has(p) || /^\/peluang\/[a-z0-9-]+$/i.test(p)) {
        targets.add(p);
      }
    }
  }

  const revalidated: string[] = [];
  for (const path of targets) {
    revalidatePath(path);
    revalidated.push(path);
  }

  return NextResponse.json({
    ok: true,
    revalidated,
    time: new Date().toISOString(),
  });
}
