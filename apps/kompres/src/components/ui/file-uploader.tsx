'use client';

import { useEffect, useId, useRef, useState } from 'react';
import imageCompression from 'browser-image-compression';
import {
  IconAlertTriangle,
  IconCamera,
  IconClose,
  IconFile,
  IconUpload,
} from '@/components/icons';
import { cn } from '@/lib/cn';
import { formatFileSize } from '@/lib/format';
import type { StorageVisibility } from '@/lib/storage/types';
import { Button } from './button';

const MAX_BYTES = 10 * 1024 * 1024; // 10 MB
const COMPRESS_SIZE_THRESHOLD = 900 * 1024; // 900 KB
const COMPRESS_MAX_DIMENSION = 1920;

export interface UploadedMediaItem {
  id_media: string;
  nama_berkas: string;
  url: string;
  tipe_mime: string;
  ukuran_byte: number;
  lebar?: number | null;
  tinggi?: number | null;
}

interface PendingUploadItem {
  localId: string;
  file: File;
  fileName: string;
  status: 'compressing' | 'uploading' | 'error';
  progress: number;
  error?: string;
}

export interface FileUploaderProps {
  label: string;
  hint?: string;
  value: UploadedMediaItem[];
  onChange: (next: UploadedMediaItem[]) => void;
  onUploadingChange?: (isUploading: boolean) => void;
  maxFiles?: number;
  visibility?: StorageVisibility;
  /** Hanya terima gambar (mis. untuk poster peluang). Default false (terima gambar + PDF). */
  imagesOnly?: boolean;
  required?: boolean;
  error?: string;
  className?: string;
}

async function readImageDimensions(file: File): Promise<{ width: number; height: number } | null> {
  if (typeof window === 'undefined' || !file.type.startsWith('image/')) return null;
  try {
    const bitmap = await createImageBitmap(file);
    const dims = { width: bitmap.width, height: bitmap.height };
    bitmap.close();
    return dims;
  } catch {
    return null;
  }
}

/**
 * Sesuai business_rules.files.client_compression:
 * gambar bukan GIF dengan sisi > 1920px atau ukuran > 900 KB di-resize maks 1920px
 * dan dikonversi ke WebP kualitas 0.84 sebelum diunggah.
 */
async function prepareFileForUpload(
  file: File,
): Promise<{ file: File; width?: number; height?: number }> {
  if (!file.type.startsWith('image/') || file.type === 'image/gif') {
    return { file };
  }

  const dims = await readImageDimensions(file);
  const needsCompression =
    file.size > COMPRESS_SIZE_THRESHOLD ||
    (dims !== null && (dims.width > COMPRESS_MAX_DIMENSION || dims.height > COMPRESS_MAX_DIMENSION));

  if (!needsCompression) {
    return { file, width: dims?.width, height: dims?.height };
  }

  const compressedBlob = await imageCompression(file, {
    maxWidthOrHeight: COMPRESS_MAX_DIMENSION,
    fileType: 'image/webp',
    initialQuality: 0.84,
    useWebWorker: true,
  });

  const baseName = file.name.replace(/\.[^.]+$/, '');
  const webpFile = new File([compressedBlob], `${baseName}.webp`, {
    type: 'image/webp',
    lastModified: Date.now(),
  });
  const finalDims = await readImageDimensions(webpFile);
  return { file: webpFile, width: finalDims?.width, height: finalDims?.height };
}

function uploadWithProgress(params: {
  file: File;
  visibility: StorageVisibility;
  width?: number;
  height?: number;
  onProgress: (pct: number) => void;
}): Promise<UploadedMediaItem> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/media');

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        params.onProgress(Math.min(99, Math.round((event.loaded / event.total) * 100)));
      }
    };

    xhr.onerror = () => {
      reject(new Error('Koneksi terputus saat mengunggah. Periksa jaringan lalu coba lagi.'));
    };

    xhr.onload = () => {
      let body: { ok?: boolean; media?: UploadedMediaItem; error?: string } = {};
      try {
        body = JSON.parse(xhr.responseText) as typeof body;
      } catch {
        // biarkan body kosong
      }
      if (xhr.status >= 200 && xhr.status < 300 && body.ok && body.media) {
        params.onProgress(100);
        resolve(body.media);
      } else {
        reject(new Error(body.error ?? 'Unggahan gagal. Coba unggah ulang berkas Anda.'));
      }
    };

    const formData = new FormData();
    formData.append('file', params.file);
    formData.append('visibility', params.visibility);
    if (params.width) formData.append('width', String(params.width));
    if (params.height) formData.append('height', String(params.height));
    xhr.send(formData);
  });
}

export function FileUploader({
  label,
  hint,
  value,
  onChange,
  onUploadingChange,
  maxFiles = 1,
  visibility = 'privat',
  imagesOnly = false,
  required = false,
  error,
  className,
}: FileUploaderProps) {
  const inputId = useId();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const valueRef = useRef(value);

  useEffect(() => {
    valueRef.current = value;
  }, [value]);

  const [pending, setPending] = useState<PendingUploadItem[]>([]);

  const onUploadingChangeRef = useRef(onUploadingChange);
  const prevUploadingRef = useRef(false);

  useEffect(() => {
    onUploadingChangeRef.current = onUploadingChange;
  }, [onUploadingChange]);

  const isUploading = pending.some(
    (item) => item.status === 'compressing' || item.status === 'uploading',
  );

  useEffect(() => {
    if (prevUploadingRef.current !== isUploading) {
      prevUploadingRef.current = isUploading;
      onUploadingChangeRef.current?.(isUploading);
    }
  }, [isUploading]);

  const remainingSlots = Math.max(0, maxFiles - value.length - pending.filter((p) => p.status !== 'error').length);
  const acceptAttr = imagesOnly
    ? 'image/jpeg,image/png,image/webp,image/gif,image/avif'
    : 'image/jpeg,image/png,image/webp,image/gif,image/avif,application/pdf';

  async function processSingleFile(file: File, existingLocalId?: string) {
    const localId = existingLocalId ?? `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    const setItem = (patch: Partial<PendingUploadItem>) => {
      setPending((prev) => {
        const exists = prev.some((p) => p.localId === localId);
        if (!exists) {
          return [
            ...prev,
            {
              localId,
              file,
              fileName: file.name,
              status: 'compressing',
              progress: 0,
              ...patch,
            },
          ];
        }
        return prev.map((p) => (p.localId === localId ? { ...p, ...patch } : p));
      });
    };

    if (file.type.includes('svg') || file.name.toLowerCase().endsWith('.svg')) {
      setItem({
        status: 'error',
        progress: 0,
        error: 'Format SVG tidak diizinkan demi keamanan. Unggah gambar JPG, PNG, WebP, atau PDF.',
      });
      return;
    }

    setItem({ status: 'compressing', progress: 0, error: undefined });

    try {
      const prepared = await prepareFileForUpload(file);
      if (prepared.file.size > MAX_BYTES) {
        setItem({
          status: 'error',
          progress: 0,
          error:
            'Berkas lebih dari 10 MB. Pilih berkas yang lebih kecil atau foto ulang dengan resolusi lebih rendah.',
        });
        return;
      }

      setItem({
        file: prepared.file,
        fileName: prepared.file.name,
        status: 'uploading',
        progress: 5,
      });

      const uploaded = await uploadWithProgress({
        file: prepared.file,
        visibility,
        width: prepared.width,
        height: prepared.height,
        onProgress: (pct) => setItem({ progress: pct }),
      });

      setPending((prev) => prev.filter((p) => p.localId !== localId));
      const next = [...valueRef.current, uploaded].slice(0, maxFiles);
      valueRef.current = next;
      onChange(next);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unggahan gagal. Coba unggah ulang berkas Anda.';
      setItem({ status: 'error', error: message });
    }
  }

  function handleSelectFiles(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList).slice(0, Math.max(1, remainingSlots));
    for (const file of files) {
      void processSingleFile(file);
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (cameraInputRef.current) cameraInputRef.current.value = '';
  }

  function removeUploaded(idMedia: string) {
    onChange(value.filter((item) => item.id_media !== idMedia));
  }

  function removePending(localId: string) {
    setPending((prev) => prev.filter((item) => item.localId !== localId));
  }

  return (
    <div className={cn('space-y-3', className)}>
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={inputId} className="block text-sm font-bold text-text">
          {label}
        </label>
        <span className="text-xs text-muted tabular-nums">
          {required ? 'Wajib' : 'Opsional'} ({value.length}/{maxFiles})
        </span>
      </div>

      {hint ? <p className="text-xs text-muted">{hint}</p> : null}

      {/* Input tersembunyi untuk galeri/berkas dan kamera HP */}
      <input
        id={inputId}
        ref={fileInputRef}
        type="file"
        accept={acceptAttr}
        multiple={maxFiles > 1}
        onChange={(e) => handleSelectFiles(e.target.files)}
        className="sr-only"
      />
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={(e) => handleSelectFiles(e.target.files)}
        aria-hidden="true"
        tabIndex={-1}
        className="sr-only"
      />

      {remainingSlots > 0 ? (
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="secondary"
            size="md"
            onClick={() => cameraInputRef.current?.click()}
          >
            <IconCamera size={18} />
            <span>Ambil foto</span>
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="md"
            onClick={() => fileInputRef.current?.click()}
          >
            <IconUpload size={18} />
            <span>Pilih berkas</span>
          </Button>
        </div>
      ) : null}

      {/* Daftar berkas yang sedang diunggah atau gagal */}
      {pending.length > 0 ? (
        <ul className="space-y-2">
          {pending.map((item) => (
            <li
              key={item.localId}
              className={cn(
                'space-y-2 rounded-control border bg-surface-2 p-3',
                item.status === 'error' ? 'border-danger' : 'border-border',
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="min-w-0 truncate text-sm font-bold text-text">{item.fileName}</p>
                <span className="shrink-0 text-xs text-muted tabular-nums">
                  {item.status === 'compressing'
                    ? 'Mengompres...'
                    : item.status === 'uploading'
                      ? `${item.progress}%`
                      : 'Gagal'}
                </span>
              </div>

              {item.status !== 'error' ? (
                <div className="h-1.5 w-full overflow-hidden rounded-chip bg-surface-3">
                  <div
                    className="h-full rounded-chip bg-accent transition-all duration-150"
                    style={{ width: `${item.progress}%` }}
                  />
                </div>
              ) : (
                <div className="space-y-2">
                  <p role="alert" className="flex items-start gap-2 text-xs text-danger">
                    <IconAlertTriangle size={16} className="mt-0.5 shrink-0" />
                    <span>{item.error}</span>
                  </p>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="secondary"
                      size="md"
                      onClick={() => void processSingleFile(item.file, item.localId)}
                    >
                      Coba lagi
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="md"
                      onClick={() => removePending(item.localId)}
                    >
                      Batalkan
                    </Button>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      ) : null}

      {/* Daftar berkas yang sudah terunggah */}
      {value.length > 0 ? (
        <ul className="space-y-2">
          {value.map((item) => {
            const isImage = item.tipe_mime.startsWith('image/');
            return (
              <li
                key={item.id_media}
                className="flex items-center justify-between gap-3 rounded-control border border-border bg-surface-1 p-3"
              >
                <div className="flex min-w-0 items-center gap-3">
                  {isImage ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={item.url}
                      alt={item.nama_berkas}
                      loading="lazy"
                      className="h-12 w-12 shrink-0 rounded-control border border-border object-cover"
                    />
                  ) : (
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-control border border-border bg-surface-2 text-muted">
                      <IconFile />
                    </div>
                  )}

                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-text">{item.nama_berkas}</p>
                    <p className="text-xs text-muted tabular-nums">
                      {formatFileSize(item.ukuran_byte)}
                    </p>
                  </div>
                </div>

                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Hapus ${item.nama_berkas}`}
                  onClick={() => removeUploaded(item.id_media)}
                >
                  <IconClose size={18} />
                </Button>
              </li>
            );
          })}
        </ul>
      ) : null}

      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
