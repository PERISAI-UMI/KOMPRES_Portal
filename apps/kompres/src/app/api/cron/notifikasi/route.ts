import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { processEmailQueue } from '@/features/notifikasi/worker';
import { syncActiveTreatments } from '@/features/monev/evaluator';

export const dynamic = 'force-dynamic';

function isAuthorizedCron(request: Request): { ok: boolean; status?: number; error?: string } {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) {
    return {
      ok: false,
      status: 503,
      error: 'CRON_SECRET belum dikonfigurasi di server.',
    };
  }

  const authHeader = request.headers.get('authorization')?.trim() ?? '';
  const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const altHeader = request.headers.get('x-cron-secret')?.trim() ?? '';
  const candidate = bearer || altHeader;

  if (!candidate) {
    return { ok: false, status: 401, error: 'Token cron tidak ditemukan.' };
  }

  const a = Buffer.from(candidate);
  const b = Buffer.from(secret);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { ok: false, status: 403, error: 'Token cron tidak valid.' };
  }

  return { ok: true };
}

async function handleCron(request: Request) {
  const auth = isAuthorizedCron(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const [summary, treatment] = await Promise.all([
    processEmailQueue({ limit: 15 }),
    syncActiveTreatments({ force: true }),
  ]);
  return NextResponse.json({ ok: true, summary, treatment });
}

export async function POST(request: Request) {
  return handleCron(request);
}

export async function GET(request: Request) {
  return handleCron(request);
}
