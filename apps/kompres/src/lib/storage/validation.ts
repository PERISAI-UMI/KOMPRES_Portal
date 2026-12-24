export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

export const ALLOWED_UPLOAD_MIMES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif',
  'application/pdf',
] as const;

export type AllowedUploadMime = (typeof ALLOWED_UPLOAD_MIMES)[number];

const MIME_TO_EXT: Record<AllowedUploadMime, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/avif': 'avif',
  'application/pdf': 'pdf',
};

function matchesPrefix(bytes: Uint8Array, prefix: readonly number[]): boolean {
  if (bytes.length < prefix.length) return false;
  for (let i = 0; i < prefix.length; i++) {
    if (bytes[i] !== prefix[i]) return false;
  }
  return true;
}

function asciiAt(bytes: Uint8Array, start: number, length: number): string {
  if (bytes.length < start + length) return '';
  let out = '';
  for (let i = start; i < start + length; i++) {
    out += String.fromCharCode(bytes[i] ?? 0);
  }
  return out;
}

/** Deteksi indikasi SVG/XML (ditolak keras karena risiko Stored XSS). */
export function looksLikeSvg(bytes: Uint8Array, declaredMime: string, fileName: string): boolean {
  const mimeLower = declaredMime.trim().toLowerCase();
  const nameLower = fileName.trim().toLowerCase();
  if (mimeLower.includes('svg') || nameLower.endsWith('.svg') || nameLower.endsWith('.svgz')) {
    return true;
  }
  const head = asciiAt(bytes, 0, Math.min(bytes.length, 256)).trimStart().toLowerCase();
  if (head.startsWith('<svg') || head.startsWith('<?xml') || head.includes('<svg')) {
    return true;
  }
  return false;
}

/** Deteksi MIME sebenarnya dari magic bytes berkas. */
export function detectMimeFromMagicBytes(bytes: Uint8Array): AllowedUploadMime | null {
  if (bytes.length < 4) return null;

  // JPEG: FF D8 FF
  if (matchesPrefix(bytes, [0xff, 0xd8, 0xff])) {
    return 'image/jpeg';
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (matchesPrefix(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return 'image/png';
  }

  // GIF: GIF87a atau GIF89a
  const gifSig = asciiAt(bytes, 0, 6);
  if (gifSig === 'GIF87a' || gifSig === 'GIF89a') {
    return 'image/gif';
  }

  // WebP: RIFF....WEBP
  if (asciiAt(bytes, 0, 4) === 'RIFF' && asciiAt(bytes, 8, 4) === 'WEBP') {
    return 'image/webp';
  }

  // PDF: %PDF-
  if (asciiAt(bytes, 0, 5) === '%PDF-') {
    return 'application/pdf';
  }

  // AVIF: ISO BMFF box dengan 'ftyp' pada offset 4 dan brand 'avif' atau 'avis'
  if (bytes.length >= 12 && asciiAt(bytes, 4, 4) === 'ftyp') {
    const ftypWindow = asciiAt(bytes, 8, Math.min(bytes.length - 8, 32));
    if (ftypWindow.includes('avif') || ftypWindow.includes('avis')) {
      return 'image/avif';
    }
  }

  return null;
}

export function normalizeDeclaredMime(rawMime: string): AllowedUploadMime | null {
  const lower = rawMime.trim().toLowerCase();
  if (lower === 'image/jpg') return 'image/jpeg';
  if ((ALLOWED_UPLOAD_MIMES as readonly string[]).includes(lower)) {
    return lower as AllowedUploadMime;
  }
  return null;
}

export function sanitizeFileName(rawName: string, fallbackExt: string): string {
  const base = rawName.replace(/[\\/]/g, '_').replace(/[^\w.\- ()]/g, '').trim();
  if (!base) return `berkas.${fallbackExt}`;
  return base.slice(0, 140);
}

export type FileValidationResult =
  | {
      ok: true;
      mime: AllowedUploadMime;
      extension: string;
      safeName: string;
    }
  | {
      ok: false;
      error: string;
    };

/**
 * Validasi menyeluruh sesuai business_rules.files & copywriting.errors:
 * ukuran <= 10 MB, tolak SVG, cek MIME + magic bytes harus cocok.
 */
export function validateUploadedFile(params: {
  bytes: Uint8Array;
  declaredMime: string;
  fileName: string;
}): FileValidationResult {
  const { bytes, declaredMime, fileName } = params;

  if (bytes.byteLength === 0) {
    return { ok: false, error: 'Berkas kosong. Pilih berkas yang berisi data.' };
  }

  if (bytes.byteLength > MAX_UPLOAD_BYTES) {
    return {
      ok: false,
      error:
        'Berkas lebih dari 10 MB. Pilih berkas yang lebih kecil atau foto ulang dengan resolusi lebih rendah.',
    };
  }

  if (looksLikeSvg(bytes, declaredMime, fileName)) {
    return {
      ok: false,
      error: 'Format SVG tidak diizinkan demi keamanan. Unggah gambar JPG, PNG, WebP, atau PDF.',
    };
  }

  const detected = detectMimeFromMagicBytes(bytes);
  if (!detected) {
    return {
      ok: false,
      error:
        'Format berkas tidak dikenali. Unggah berkas JPG, PNG, WebP, GIF, AVIF, atau PDF yang valid.',
    };
  }

  if (declaredMime.trim() !== '' && declaredMime.trim() !== 'application/octet-stream') {
    const normalizedDeclared = normalizeDeclaredMime(declaredMime);
    if (!normalizedDeclared || normalizedDeclared !== detected) {
      return {
        ok: false,
        error:
          'Isi berkas tidak cocok dengan jenis berkasnya. Pastikan berkas tidak rusak lalu unggah ulang.',
      };
    }
  }

  const extension = MIME_TO_EXT[detected];
  return {
    ok: true,
    mime: detected,
    extension,
    safeName: sanitizeFileName(fileName, extension),
  };
}
