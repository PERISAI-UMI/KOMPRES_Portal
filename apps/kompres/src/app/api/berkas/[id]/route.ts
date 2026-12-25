import { NextResponse } from 'next/server';
import { count, eq, getDb, T_Media, T_Partisipasi_Berkas } from '@perisai/db';
import { hasPermission } from '@perisai/permissions';
import {
  canReadPrivateMedia,
  getCurrentSession,
  hasKompresDocumentAuthority,
} from '@/lib/auth/session';
import { getStorageDriver, inferVisibilityFromKey } from '@/lib/storage';

export const dynamic = 'force-dynamic';

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: 'Sesi tidak ditemukan. Silakan masuk.' }, { status: 401 });
  }

  const { id } = await context.params;
  if (!id || id.length > 128) {
    return NextResponse.json({ error: 'ID berkas tidak valid.' }, { status: 400 });
  }

  const db = getDb();
  const [media] = await db.select().from(T_Media).where(eq(T_Media.id_media, id)).limit(1);
  if (!media) {
    return NextResponse.json({ error: 'Berkas tidak ditemukan.' }, { status: 404 });
  }

  const visibility = inferVisibilityFromKey(media.kunci_penyimpanan);
  if (visibility === 'publik') {
    const canReadPublic =
      hasPermission(session.permissions, 'opportunities:read') ||
      hasKompresDocumentAuthority(session);
    if (!canReadPublic) {
      return NextResponse.json(
        { error: 'Anda tidak memiliki izin mengakses berkas ini.' },
        { status: 403 },
      );
    }
  } else {
    const access = await canReadPrivateMedia(session, id);
    if (!access.allowed) {
      return NextResponse.json(
        { error: 'Anda tidak memiliki izin mengakses dokumen ini.' },
        { status: 403 },
      );
    }
  }

  const stream = await getStorageDriver().get({
    key: media.kunci_penyimpanan,
    visibility,
  });
  if (!stream) {
    return NextResponse.json({ error: 'Berkas fisik tidak ditemukan di penyimpanan.' }, { status: 404 });
  }

  return new NextResponse(stream, {
    status: 200,
    headers: {
      'Content-Type': media.tipe_mime,
      'Content-Length': String(media.ukuran_byte),
      'Content-Disposition': `inline; filename="${encodeURIComponent(media.nama_berkas)}"`,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': visibility === 'publik' ? 'private, max-age=3600' : 'private, no-store',
    },
  });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: 'Sesi tidak ditemukan. Silakan masuk.' }, { status: 401 });
  }

  // Otoritas ketat: selain Kompres (KOMPRES_ADMIN) tidak boleh mengelola atau menghapus dokumen
  if (!hasKompresDocumentAuthority(session)) {
    return NextResponse.json(
      {
        error:
          'Hanya pengurus Departemen Kompetisi dan Prestasi yang memiliki otoritas mengelola dokumen.',
      },
      { status: 403 },
    );
  }

  const { id } = await context.params;
  const db = getDb();
  const [media] = await db.select().from(T_Media).where(eq(T_Media.id_media, id)).limit(1);

  if (!media) {
    return NextResponse.json({ error: 'Berkas tidak ditemukan.' }, { status: 404 });
  }

  const [usageRow] = await db
    .select({ total: count() })
    .from(T_Partisipasi_Berkas)
    .where(eq(T_Partisipasi_Berkas.id_media, id));

  // TODO(open_decision:media_restrict): lindungi bukti lomba dari penghapusan selama masih dirujuk
  if ((usageRow?.total ?? 0) > 0) {
    return NextResponse.json(
      { error: 'Media dipakai sebagai bukti lomba dan tidak dapat dihapus.' },
      { status: 409 },
    );
  }

  const visibility = inferVisibilityFromKey(media.kunci_penyimpanan);
  await db.delete(T_Media).where(eq(T_Media.id_media, id));
  await getStorageDriver()
    .delete({ key: media.kunci_penyimpanan, visibility })
    .catch(() => undefined);

  return NextResponse.json({ ok: true });
}
