import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  MAX_UPLOAD_BYTES,
  buildStorageKey,
  detectMimeFromMagicBytes,
  inferVisibilityFromKey,
  validateUploadedFile,
} from '@/lib/storage';
import { LocalStorageDriver } from '@/lib/storage/local';

function bytesFromAscii(str: string): Uint8Array {
  return new TextEncoder().encode(str);
}

describe('Validasi berkas & magic bytes', () => {
  it('mendeteksi JPEG, PNG, GIF, WebP, AVIF, dan PDF dari magic bytes', () => {
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
    const gif = bytesFromAscii('GIF89a......');
    const webp = bytesFromAscii('RIFF1234WEBP....');
    const avif = bytesFromAscii('\x00\x00\x00\x1cftypavif\x00\x00\x00\x00');
    const pdf = bytesFromAscii('%PDF-1.7\n%...');

    expect(detectMimeFromMagicBytes(jpeg)).toBe('image/jpeg');
    expect(detectMimeFromMagicBytes(png)).toBe('image/png');
    expect(detectMimeFromMagicBytes(gif)).toBe('image/gif');
    expect(detectMimeFromMagicBytes(webp)).toBe('image/webp');
    expect(detectMimeFromMagicBytes(avif)).toBe('image/avif');
    expect(detectMimeFromMagicBytes(pdf)).toBe('application/pdf');
  });

  it('menolak SVG termasuk yang menyamar sebagai PNG', () => {
    const svg = bytesFromAscii('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
    const res = validateUploadedFile({
      bytes: svg,
      declaredMime: 'image/png',
      fileName: 'palsu.png',
    });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error).toContain('SVG');
  });

  it('menolak berkas lebih dari 10 MB dengan pesan sesuai copywriting', () => {
    const oversized = new Uint8Array(MAX_UPLOAD_BYTES + 1);
    oversized.set([0xff, 0xd8, 0xff, 0xe0]);
    const res = validateUploadedFile({
      bytes: oversized,
      declaredMime: 'image/jpeg',
      fileName: 'besar.jpg',
    });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error).toBe(
        'Berkas lebih dari 10 MB. Pilih berkas yang lebih kecil atau foto ulang dengan resolusi lebih rendah.',
      );
    }
  });

  it('menolak isi berkas yang tidak cocok dengan MIME yang dideklarasikan', () => {
    const pdf = bytesFromAscii('%PDF-1.7\ncontent');
    const res = validateUploadedFile({
      bytes: pdf,
      declaredMime: 'image/jpeg',
      fileName: 'sertifikat.jpg',
    });
    expect(res.ok).toBe(false);
  });

  it('menerima PDF valid dan menyusun kunci penyimpanan sesuai visibilitas', () => {
    const pdf = bytesFromAscii('%PDF-1.7\nsertifikat');
    const res = validateUploadedFile({
      bytes: pdf,
      declaredMime: 'application/pdf',
      fileName: 'Sertifikat Juara 1.pdf',
    });
    expect(res).toEqual({
      ok: true,
      mime: 'application/pdf',
      extension: 'pdf',
      safeName: 'Sertifikat Juara 1.pdf',
    });

    const fixedDate = new Date('2026-12-19T00:00:00Z');
    const privatKey = buildStorageKey({
      visibility: 'privat',
      idMedia: 'abc-123',
      extension: 'pdf',
      now: fixedDate,
    });
    const publikKey = buildStorageKey({
      visibility: 'publik',
      idMedia: 'def-456',
      extension: 'webp',
      now: fixedDate,
    });
    expect(privatKey).toBe('privat/kompres/2026/12/abc-123.pdf');
    expect(publikKey).toBe('publik/peluang/2026/12/def-456.webp');
    expect(inferVisibilityFromKey(privatKey)).toBe('privat');
    expect(inferVisibilityFromKey(publikKey)).toBe('publik');
  });
});

describe('LocalStorageDriver', () => {
  const prevUploadDir = process.env.UPLOAD_DIR;
  let tempDir = '';

  afterEach(async () => {
    process.env.UPLOAD_DIR = prevUploadDir;
    if (tempDir) {
      await fs.rm(tempDir, { recursive: true, force: true });
      tempDir = '';
    }
  });

  it('menyimpan, membaca, menghapus berkas lokal dan menolak path traversal', async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'kompres-upload-test-'));
    process.env.UPLOAD_DIR = tempDir;

    const driver = new LocalStorageDriver();
    const key = 'privat/kompres/2026/12/test-media.pdf';
    const payload = bytesFromAscii('%PDF-1.7\ntest');

    await driver.put({
      key,
      body: payload,
      contentType: 'application/pdf',
      visibility: 'privat',
    });

    const stream = await driver.get({ key, visibility: 'privat' });
    expect(stream).not.toBeNull();
    const readBuf = new Uint8Array(await new Response(stream).arrayBuffer());
    expect(Array.from(readBuf)).toEqual(Array.from(payload));

    await driver.delete({ key, visibility: 'privat' });
    expect(await driver.get({ key, visibility: 'privat' })).toBeNull();

    await expect(
      driver.put({
        key: '../../outside.txt',
        body: payload,
        contentType: 'application/pdf',
        visibility: 'privat',
      }),
    ).rejects.toThrow();
  });
});
