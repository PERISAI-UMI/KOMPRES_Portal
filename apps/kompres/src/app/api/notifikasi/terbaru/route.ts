import { NextResponse } from 'next/server';
import { getDb, sql } from '@perisai/db';
import { getCurrentSession } from '@/lib/auth/session';
import { cachedQuery } from '@/lib/cache';

export const dynamic = 'force-dynamic';
const LIVE_NOTIFICATION_CACHE_TTL_MS = 5_000;

interface RawUnreadItem {
  id_notifikasi: number | bigint;
  unread_count: number | bigint;
  judul: string;
  isi: string;
  tautan: string | null;
  created_at: number | bigint;
}

/**
 * Mengembalikan jumlah notifikasi portal belum dibaca + 5 pesan belum dibaca terbaru
 * untuk lencana lonceng dan notifikasi dorong (in-app & browser push).
 */
export async function GET() {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: 'Tidak terautentikasi.' }, { status: 401 });
  }

  const result = await cachedQuery(
    `notifications:unread:${session.idSesi}`,
    LIVE_NOTIFICATION_CACHE_TTL_MS,
    async () => {
      const db = getDb();
      const latestRows = await db.all<RawUnreadItem>(sql`
        SELECT
          id_notifikasi,
          COUNT(*) OVER () AS unread_count,
          judul,
          isi,
          tautan,
          created_at
        FROM T_Notifikasi
        WHERE id_perisai = ${session.idPerisai}
          AND kanal = 'portal'
          AND dibaca_pada IS NULL
        ORDER BY created_at DESC, id_notifikasi DESC
        LIMIT 5
      `);

      return {
        unreadCount: Number(latestRows[0]?.unread_count ?? 0),
        latest: latestRows.map((r) => ({
          id_notifikasi: Number(r.id_notifikasi),
          judul: r.judul,
          isi: r.isi,
          tautan: r.tautan,
          created_at: Number(r.created_at),
        })),
      };
    },
  );

  return NextResponse.json(result);
}
