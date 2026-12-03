import {
  CreateBucketCommand,
  GetObjectCommand,
  HeadBucketCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import type {
  ObjectStoragePort,
  PutObjectInput,
  StoredObjectData,
} from '../../../domain/ports/object-storage.port.js';

export interface MinioObjectStorageConfig {
  readonly endpoint?: string;
  readonly region?: string;
  readonly accessKeyId?: string;
  readonly secretAccessKey?: string;
  readonly bucket?: string;
  readonly s3Client?: S3Client;
}

export class MinioObjectStorageAdapter implements ObjectStoragePort {
  private readonly s3: S3Client;
  private readonly bucket: string;
  private bucketReady = false;

  public constructor(config: MinioObjectStorageConfig = {}) {
    this.bucket = config.bucket ?? process.env.S3_BUCKET ?? 'cilqe-assets';
    this.s3 =
      config.s3Client ??
      new S3Client({
        endpoint: config.endpoint ?? process.env.S3_ENDPOINT ?? 'http://127.0.0.1:9000',
        region: config.region ?? process.env.S3_REGION ?? 'us-east-1',
        forcePathStyle: true,
        credentials: {
          accessKeyId: config.accessKeyId ?? process.env.S3_ACCESS_KEY ?? 'cilqe_minio',
          secretAccessKey:
            config.secretAccessKey ?? process.env.S3_SECRET_KEY ?? 'cilqe_minio_secret',
        },
      });
  }

  private async ensureBucket(): Promise<void> {
    if (this.bucketReady) return;
    try {
      await this.s3.send(new HeadBucketCommand({ Bucket: this.bucket }));
      this.bucketReady = true;
    } catch {
      await this.s3.send(new CreateBucketCommand({ Bucket: this.bucket }));
      this.bucketReady = true;
    }
  }

  public async putObjectIfAbsent(input: PutObjectInput): Promise<void> {
    await this.ensureBucket();
    try {
      await this.s3.send(new HeadObjectCommand({ Bucket: this.bucket, Key: input.key }));
      return;
    } catch {
      await this.s3.send(
        new PutObjectCommand({
          Bucket: this.bucket,
          Key: input.key,
          Body: Buffer.from(input.body),
          ContentType: input.contentType,
        }),
      );
    }
  }

  public async getObject(key: string): Promise<StoredObjectData | null> {
    await this.ensureBucket();
    try {
      const res = await this.s3.send(
        new GetObjectCommand({ Bucket: this.bucket, Key: key }),
      );
      if (!res.Body) return null;
      const bytes = await res.Body.transformToByteArray();
      return {
        body: bytes,
        contentType: res.ContentType ?? 'application/octet-stream',
      };
    } catch {
      return null;
    }
  }
}
