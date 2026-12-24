import { LocalStorageDriver } from './local';
import { R2StorageDriver } from './r2';
import type { StorageDriver, StorageVisibility } from './types';

export * from './types';
export * from './validation';

let cachedDriver: { mode: string; instance: StorageDriver } | undefined;

export function getStorageMode(): 'local' | 'r2' {
  return process.env.STORAGE_DRIVER?.trim() === 'r2' ? 'r2' : 'local';
}

export function getStorageDriver(): StorageDriver {
  const mode = getStorageMode();
  if (cachedDriver && cachedDriver.mode === mode) {
    return cachedDriver.instance;
  }
  const instance = mode === 'r2' ? new R2StorageDriver() : new LocalStorageDriver();
  cachedDriver = { mode, instance };
  return instance;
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
 * Berkas publik memakai R2_PUBLIC_BASE_URL saat driver R2 aktif, atau /api/berkas/[id] di lokal.
 */
export function buildMediaUrl(params: {
  visibility: StorageVisibility;
  key: string;
  idMedia: string;
}): string {
  if (params.visibility === 'publik' && getStorageMode() === 'r2') {
    const base = process.env.R2_PUBLIC_BASE_URL?.trim().replace(/\/+$/, '');
    if (base) return `${base}/${params.key}`;
  }
  return `/api/berkas/${params.idMedia}`;
}
