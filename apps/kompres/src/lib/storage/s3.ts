import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import type { StorageDriver, StorageVisibility } from './types';

function readFirstEnv(names: string[]): string | undefined {
  for (const name of names) {
    const val = process.env[name]?.trim();
    if (val) return val;
  }
  return undefined;
}

function requireFirstEnv(names: string[], label: string): string {
  const val = readFirstEnv(names);
  if (!val) {
    throw new Error(`Variabel lingkungan ${label} (${names.join(' / ')}) belum diisi`);
  }
  return val;
}

function resolveS3Config(mode: 'b2' | 'r2') {
  if (mode === 'b2') {
    const endpoint = requireFirstEnv(['B2_ENDPOINT', 'S3_ENDPOINT'], 'endpoint Backblaze B2');
    const region = readFirstEnv(['B2_REGION', 'S3_REGION']) ?? 'us-west-004';
    const accessKeyId = requireFirstEnv(
      ['B2_KEY_ID', 'B2_ACCESS_KEY_ID', 'S3_ACCESS_KEY_ID'],
      'key ID Backblaze B2',
    );
    const secretAccessKey = requireFirstEnv(
      ['B2_APPLICATION_KEY', 'B2_SECRET_ACCESS_KEY', 'S3_SECRET_ACCESS_KEY'],
      'application key Backblaze B2',
    );
    const publicBucket = requireFirstEnv(
      ['B2_BUCKET', 'B2_BUCKET_PUBLIC', 'S3_BUCKET'],
      'bucket publik Backblaze B2',
    );
    const privateBucket = requireFirstEnv(
      ['B2_BUCKET_PRIVATE', 'S3_BUCKET_PRIVATE'],
      'bucket privat Backblaze B2',
    );

    return { endpoint, region, accessKeyId, secretAccessKey, publicBucket, privateBucket };
  }

  const accountId = readFirstEnv(['R2_ACCOUNT_ID']);
  const endpoint =
    readFirstEnv(['R2_ENDPOINT', 'S3_ENDPOINT']) ??
    (accountId ? `https://${accountId}.r2.cloudflarestorage.com` : undefined);
  if (!endpoint) {
    throw new Error('Variabel lingkungan R2_ACCOUNT_ID atau R2_ENDPOINT belum diisi untuk R2');
  }
  const region = readFirstEnv(['R2_REGION', 'S3_REGION']) ?? 'auto';
  const accessKeyId = requireFirstEnv(['R2_ACCESS_KEY_ID', 'S3_ACCESS_KEY_ID'], 'access key R2');
  const secretAccessKey = requireFirstEnv(
    ['R2_SECRET_ACCESS_KEY', 'S3_SECRET_ACCESS_KEY'],
    'secret key R2',
  );
  const publicBucket = requireFirstEnv(['R2_BUCKET', 'S3_BUCKET'], 'bucket publik R2');
  const privateBucket = requireFirstEnv(
    ['R2_BUCKET_PRIVATE', 'S3_BUCKET_PRIVATE'],
    'bucket privat R2',
  );

  return { endpoint, region, accessKeyId, secretAccessKey, publicBucket, privateBucket };
}

/**
 * Driver penyimpanan S3-compatible untuk Backblaze B2 dan Cloudflare R2.
 * Kompatibel dengan Node.js maupun Cloudflare Workers.
 */
export class S3StorageDriver implements StorageDriver {
  private client: S3Client;
  private publicBucket: string;
  private privateBucket: string;

  constructor(mode: 'b2' | 'r2') {
    const cfg = resolveS3Config(mode);
    this.publicBucket = cfg.publicBucket;
    this.privateBucket = cfg.privateBucket;

    this.client = new S3Client({
      region: cfg.region,
      endpoint: cfg.endpoint,
      credentials: {
        accessKeyId: cfg.accessKeyId,
        secretAccessKey: cfg.secretAccessKey,
      },
      // Backblaze B2 aman dengan path-style untuk kompatibilitas endpoint S3 lintas region.
      forcePathStyle: mode === 'b2',
    });
  }

  private bucketFor(visibility: StorageVisibility): string {
    return visibility === 'publik' ? this.publicBucket : this.privateBucket;
  }

  async put(params: {
    key: string;
    body: Uint8Array;
    contentType: string;
    visibility: StorageVisibility;
  }): Promise<void> {
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucketFor(params.visibility),
        Key: params.key,
        Body: params.body,
        ContentType: params.contentType,
      }),
    );
  }

  async get(params: { key: string; visibility: StorageVisibility }): Promise<ReadableStream | null> {
    try {
      const res = await this.client.send(
        new GetObjectCommand({
          Bucket: this.bucketFor(params.visibility),
          Key: params.key,
        }),
      );
      if (!res.Body) return null;
      return res.Body.transformToWebStream();
    } catch {
      return null;
    }
  }

  async delete(params: { key: string; visibility: StorageVisibility }): Promise<void> {
    await this.client.send(
      new DeleteObjectCommand({
        Bucket: this.bucketFor(params.visibility),
        Key: params.key,
      }),
    );
  }
}
