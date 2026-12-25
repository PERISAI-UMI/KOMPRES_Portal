import { NextResponse } from 'next/server';
import { getDb, sql } from '@perisai/db';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    await getDb().run(sql`SELECT 1`);
    return NextResponse.json({ ok: true, db: 'up', time: new Date().toISOString() });
  } catch (err) {
    console.error('[health] DB ping gagal:', err instanceof Error ? err.message : err);
    return NextResponse.json(
      { ok: false, db: 'down', time: new Date().toISOString() },
      { status: 503 },
    );
  }
}
