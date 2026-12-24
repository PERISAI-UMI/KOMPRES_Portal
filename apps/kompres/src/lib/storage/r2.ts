import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import type { StorageDriver, StorageVisibility } from './types';

function requireEnv(name: string): string {
  const val = process.env[name]?.trim();
  if (!val) throw new Error(`Variabel lingkungan ${name} belum diisi untuk penyimpanan R2`);
  return val;
}

export class R2StorageDriver implements StorageDriver {
  private client: S3Client;
  private publicBucket: string;
  private privateBucket: string;

  constructor() {
    const accountId = requireEnv('R2_ACCOUNT_ID');
    const accessKeyId = requireEnv('R2_ACCESS_KEY_ID');
    const secretAccessKey = requireEnv('R2_SECRET_ACCESS_KEY');
    this.publicBucket = requireEnv('R2_BUCKET');
    this.privateBucket = requireEnv('R2_BUCKET_PRIVATE');

    this.client = new S3Client({
      region: 'auto',
      endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
      credentials: { accessKeyId, secretAccessKey },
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
