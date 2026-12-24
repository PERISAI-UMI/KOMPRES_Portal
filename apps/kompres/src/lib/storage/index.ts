import { S3StorageDriver } from './s3';
import type { StorageDriver, StorageVisibility } from './types';

export * from './types';
export * from './validation';

export type StorageMode = 'local' | 'r2' | 'b2';

let cachedDriver: { mode: StorageMode; instance: StorageDriver } | undefined;

export function getStorageMode(): StorageMode {
  const raw = process.env.STORAGE_DRIVER?.trim().toLowerCase();
  if (raw === 'b2') return 'b2';
  if (raw === 'r2') return 'r2';
  return 'local';
}

export function getStorageDriver(): StorageDriver {
  const mode = getStorageMode();
  if (cachedDriver && cachedDriver.mode === mode) {
    return cachedDriver.instance;
  }

  if (mode === 'b2' || mode === 'r2') {
    const instance = new S3StorageDriver(mode);
    cachedDriver = { mode, instance };
    return instance;
  }

  // Lazy wrapper supaya node:fs/promises tidak dimuat secara statis pada runtime Cloudflare Workers.
  const lazyLocal: StorageDriver = {
    async put(params) {
      const { LocalStorageDriver } = await import('./local');
      return new LocalStorageDriver().put(params);
    },
    async get(params) {
      const { LocalStorageDriver } = await import('./local');
      return new LocalStorageDriver().get(params);
    },
    async delete(params) {
      const { LocalStorageDriver } = await import('./local');
      return new LocalStorageDriver().delete(params);
    },
  };
  cachedDriver = { mode, instance: lazyLocal };
  return lazyLocal;
}

export function inferVisibilityFromKey(key: string): StorageVisibility {
  return key.startsWith('publik/') ? 'publik' : 'privat';
}

export function buildStorageKey(params: {
  visibility: StorageVisibility;
  idMedia: string;
  extension: string;
  now?: Date;
}): string {
  const now = params.now ?? new Date();
  const year = String(now.getUTCFullYear());
  const month = String(now.getUTCMonth() + 1).padStart(2, '0');
  const folder = params.visibility === 'publik' ? 'publik/peluang' : 'privat/kompres';
  return `${folder}/${year}/${month}/${params.idMedia}.${params.extension}`;
}

/**
 * Berkas privat selalu disajikan lewat /api/berkas/[id] (tanpa URL publik).
 * Berkas publik memakai B2_PUBLIC_BASE_URL / R2_PUBLIC_BASE_URL / S3_PUBLIC_BASE_URL
 * saat driver B2/R2 aktif, atau /api/berkas/[id] di lokal.
 */
export function buildMediaUrl(params: {
  visibility: StorageVisibility;
  key: string;
  idMedia: string;
}): string {
  const mode = getStorageMode();
  if (params.visibility === 'publik' && (mode === 'b2' || mode === 'r2')) {
    const rawBase =
      mode === 'b2'
        ? process.env.B2_PUBLIC_BASE_URL?.trim() || process.env.S3_PUBLIC_BASE_URL?.trim()
        : process.env.R2_PUBLIC_BASE_URL?.trim() || process.env.S3_PUBLIC_BASE_URL?.trim();
    const base = rawBase?.replace(/\/+$/, '');
    if (base) return `${base}/${params.key}`;
  }
  return `/api/berkas/${params.idMedia}`;
}
