import { createHash } from 'node:crypto';
import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import type { PreviewAssetDto } from '@cilqe/generated-types';
import { createLogger } from '@cilqe/observability';
import type {
  AssetMirrorPort,
  MirrorPreviewInput,
} from '../../../domain/ports/asset-mirror.port.js';

const MAX_PREVIEW_BYTES = 15 * 1024 * 1024;
const logger = createLogger('catalog-templates');

export interface MinioAssetMirrorConfig {
  readonly endpoint?: string;
  readonly region?: string;
  readonly accessKeyId?: string;
  readonly secretAccessKey?: string;
  readonly bucket?: string;
  readonly s3Client?: S3Client;
  readonly fetchFn?: typeof fetch;
}

function extensionFromMimeType(mimeType: string): string {
  const normalized = mimeType.toLowerCase().split(';')[0]?.trim() ?? '';
  switch (normalized) {
    case 'image/jpeg':
    case 'image/jpg':
      return 'jpg';
    case 'image/webp':
      return 'webp';
    case 'image/svg+xml':
      return 'svg';
    default:
      return 'png';
  }
}

export class MinioAssetMirrorAdapter implements AssetMirrorPort {
  private readonly s3: S3Client;
  private readonly bucket: string;
  private readonly fetchFn: typeof fetch;

  public constructor(config: MinioAssetMirrorConfig = {}) {
    this.bucket = config.bucket ?? process.env.S3_BUCKET ?? 'cilqe-assets';
    this.fetchFn = config.fetchFn ?? fetch;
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

  public async mirrorPreviewImage(input: MirrorPreviewInput): Promise<PreviewAssetDto | null> {
    if (!input.sourceUrl) {
      return null;
    }

    try {
      const response = await this.fetchFn(input.sourceUrl);
      if (!response.ok) {
        logger.warn(
          {
            provider: input.provider,
            externalTemplateId: input.externalTemplateId,
            status: response.status,
          },
          'Failed to fetch previewUrl; continuing with null previewAsset',
        );
        return null;
      }

      const contentType = response.headers.get('content-type') ?? 'image/png';
      const mimeType = contentType.split(';')[0]?.trim().toLowerCase() || 'image/png';
      if (!mimeType.startsWith('image/')) {
        logger.warn(
          { provider: input.provider, externalTemplateId: input.externalTemplateId, mimeType },
          'Preview URL did not return image/* MIME type; storing null previewAsset',
        );
        return null;
      }

      const buffer = Buffer.from(await response.arrayBuffer());
      if (buffer.byteLength === 0 || buffer.byteLength > MAX_PREVIEW_BYTES) {
        logger.warn(
          {
            provider: input.provider,
            externalTemplateId: input.externalTemplateId,
            bytes: buffer.byteLength,
          },
          'Preview image size out of bounds; storing null previewAsset',
        );
        return null;
      }

      const contentHash = createHash('sha256').update(buffer).digest('hex');
      const ext = extensionFromMimeType(mimeType);
      const storageKey = `blanks/${input.provider}/${input.externalTemplateId}/${contentHash}.${ext}`;

      await this.s3.send(
        new PutObjectCommand({
          Bucket: this.bucket,
          Key: storageKey,
          Body: buffer,
          ContentType: mimeType,
        }),
      );

      return {
        sourceUrl: input.sourceUrl,
        storageKey,
        contentHash,
        mimeType,
      };
    } catch (err) {
      logger.warn(
        {
          provider: input.provider,
          externalTemplateId: input.externalTemplateId,
          err: (err as Error).message,
        },
        'Preview mirroring threw error; continuing with null previewAsset',
      );
      return null;
    }
  }
}
