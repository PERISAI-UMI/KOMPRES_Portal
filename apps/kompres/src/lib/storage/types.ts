// Berkas publik (poster) dan privat (bukti) memakai bucket berbeda di R2.
// Berkas privat hanya diakses lewat route /api/berkas/[id] yang memeriksa hak akses.
export type StorageVisibility = 'publik' | 'privat';

export interface StorageDriver {
  put(params: {
    key: string;
    body: Uint8Array;
    contentType: string;
    visibility: StorageVisibility;
  }): Promise<void>;
  get(params: { key: string; visibility: StorageVisibility }): Promise<ReadableStream | null>;
  delete(params: { key: string; visibility: StorageVisibility }): Promise<void>;
}
