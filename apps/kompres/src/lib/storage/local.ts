import fs from 'node:fs/promises';
import path from 'node:path';
import type { StorageDriver, StorageVisibility } from './types';

function getUploadRoot(): string {
  return path.resolve(
    /*turbopackIgnore: true*/ process.cwd(),
    process.env.UPLOAD_DIR?.trim() || './uploads',
  );
}

function resolveSafePath(key: string): string | null {
  const root = getUploadRoot();
  const cleanKey = key.replace(/^\/+/, '');
  const resolved = path.resolve(/*turbopackIgnore: true*/ root, cleanKey);
  if (!resolved.startsWith(root + path.sep) && resolved !== root) {
    return null;
  }
  return resolved;
}

export class LocalStorageDriver implements StorageDriver {
  async put(params: {
    key: string;
    body: Uint8Array;
    contentType: string;
    visibility: StorageVisibility;
  }): Promise<void> {
    const filePath = resolveSafePath(params.key);
    if (!filePath) throw new Error('Kunci penyimpanan lokal tidak valid');

    await fs.mkdir(/*turbopackIgnore: true*/ path.dirname(filePath), { recursive: true });
    await fs.writeFile(/*turbopackIgnore: true*/ filePath, params.body);
  }

  async get(params: { key: string; visibility: StorageVisibility }): Promise<ReadableStream | null> {
    const filePath = resolveSafePath(params.key);
    if (!filePath) return null;

    try {
      const data = await fs.readFile(/*turbopackIgnore: true*/ filePath);
      return new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(new Uint8Array(data));
          controller.close();
        },
      });
    } catch {
      return null;
    }
  }

  async delete(params: { key: string; visibility: StorageVisibility }): Promise<void> {
    const filePath = resolveSafePath(params.key);
    if (!filePath) return;

    try {
      await fs.unlink(/*turbopackIgnore: true*/ filePath);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== 'ENOENT') {
        throw err;
      }
    }
  }
}
