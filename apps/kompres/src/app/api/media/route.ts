import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { getDb, T_Media } from '@perisai/db';
import { hasPermission } from '@perisai/permissions';
import { checkRateLimitAsync } from '@/lib/auth/rate-limit';
import { getCurrentSession, hasKompresDocumentAuthority } from '@/lib/auth/session';
import {
  buildMediaUrl,
  buildStorageKey,
  getStorageDriver,
  validateUploadedFile,
  type StorageVisibility,
} from '@/lib/storage';

export const dynamic = 'force-dynamic';

const UPLOAD_LIMIT = 30;
const UPLOAD_WINDOW_MS = 60 * 60 * 1000; // 1 jam

function parseOptionalInt(raw: FormDataEntryValue | null): number | null {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  const n = Number.parseInt(raw, 10);
  if (!Number.isFinite(n) || n <= 0 || n > 20_000) return null;
  return n;
}

export async function POST(request: Request) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: 'Sesi tidak ditemukan. Silakan masuk.' }, { status: 401 });
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { error: 'Format unggahan tidak valid. Gunakan multipart/form-data.' },
      { status: 400 },
    );
  }

  const rawVisibility = formData.get('visibility');
  const visibility: StorageVisibility = rawVisibility === 'publik' ? 'publik' : 'privat';

  // Berkas publik (poster peluang) hanya boleh diunggah oleh KOMPRES_ADMIN
  if (visibility === 'publik') {
    const canManageOpp =
      hasKompresDocumentAuthority(session) &&
      (hasPermission(session.permissions, 'opportunities:create') ||
        hasPermission(session.permissions, 'opportunities:update'));
    if (!canManageOpp) {
      return NextResponse.json(
        {
          error:
            'Hanya pengurus Departemen Kompetisi dan Prestasi yang dapat mengunggah poster peluang.',
        },
        { status: 403 },
      );
    }
  } else {
    const canUploadEvidence =
      hasPermission(session.permissions, 'kompres:self:write') ||
      hasKompresDocumentAuthority(session);
    if (!canUploadEvidence) {
      return NextResponse.json(
        { error: 'Akun ini tidak memiliki izin mengunggah berkas.' },
        { status: 403 },
      );
    }
  }

  const rate = await checkRateLimitAsync(`upload:${session.idAkun}`, UPLOAD_LIMIT, UPLOAD_WINDOW_MS);
  if (!rate.allowed) {
    return NextResponse.json(
      {
        error: `Batas unggah tercapai (maksimal 30 berkas per jam). Coba lagi dalam ${rate.retryAfterSeconds} detik.`,
      },
      {
        status: 429,
        headers: { 'Retry-After': String(rate.retryAfterSeconds) },
      },
    );
  }

  const fileEntry = formData.get('file');
  if (!(fileEntry instanceof File)) {
    return NextResponse.json({ error: 'Pilih berkas terlebih dahulu sebelum mengunggah.' }, { status: 400 });
  }

  const bytes = new Uint8Array(await fileEntry.arrayBuffer());
  const validation = validateUploadedFile({
    bytes,
    declaredMime: fileEntry.type,
    fileName: fileEntry.name,
  });

  if (!validation.ok) {
    return NextResponse.json({ error: validation.error }, { status: 400 });
  }

  const idMedia = crypto.randomUUID();
  const key = buildStorageKey({
    visibility,
    idMedia,
    extension: validation.extension,
  });
  const url = buildMediaUrl({ visibility, key, idMedia });
  const rawAlt = formData.get('altText');
  const altText =
    typeof rawAlt === 'string' && rawAlt.trim().length > 0 ? rawAlt.trim().slice(0, 200) : null;
  const lebar = parseOptionalInt(formData.get('width'));
  const tinggi = parseOptionalInt(formData.get('height'));

  const driver = getStorageDriver();
  try {
    await driver.put({
      key,
      body: bytes,
      contentType: validation.mime,
      visibility,
    });
  } catch {
    return NextResponse.json(
      { error: 'Gagal menyimpan berkas ke penyimpanan. Coba unggah ulang beberapa saat lagi.' },
      { status: 500 },
    );
  }

  const db = getDb();
  try {
    const [created] = await db
      .insert(T_Media)
      .values({
        id_media: idMedia,
        nama_berkas: validation.safeName,
        kunci_penyimpanan: key,
        url,
        tipe_mime: validation.mime,
        ukuran_byte: bytes.byteLength,
        lebar,
        tinggi,
        alt_text: altText,
        diunggah_oleh: session.idPerisai,
      })
      .returning({
        id_media: T_Media.id_media,
        nama_berkas: T_Media.nama_berkas,
        url: T_Media.url,
        tipe_mime: T_Media.tipe_mime,
        ukuran_byte: T_Media.ukuran_byte,
        lebar: T_Media.lebar,
        tinggi: T_Media.tinggi,
      });

    return NextResponse.json({ ok: true, media: created }, { status: 201 });
  } catch {
    // Hindari berkas yatim jika penulisan database gagal
    await driver.delete({ key, visibility }).catch(() => undefined);
    return NextResponse.json(
      { error: 'Gagal mencatat data berkas. Coba unggah ulang beberapa saat lagi.' },
      { status: 500 },
    );
  }
}
