import { S3StorageDriver } from './s3';

/** Wrapper kompatibilitas untuk kode lama yang mengimpor R2StorageDriver. */
export class R2StorageDriver extends S3StorageDriver {
  constructor() {
    super('r2');
  }
}
