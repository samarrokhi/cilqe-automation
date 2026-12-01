import { createHash } from 'node:crypto';
import type { PreviewAssetDto } from '@cilqe/generated-types';
import { createLogger } from '@cilqe/observability';
import type {
  AssetMirrorPort,
  MirrorPreviewInput,
} from '../../../domain/ports/asset-mirror.port.js';

const logger = createLogger('catalog-templates');

export class MockAssetMirrorAdapter implements AssetMirrorPort {
  public async mirrorPreviewImage(input: MirrorPreviewInput): Promise<PreviewAssetDto | null> {
    if (!input.sourceUrl || input.sourceUrl.includes('broken-preview')) {
      logger.warn(
        { provider: input.provider, externalTemplateId: input.externalTemplateId },
        'Mock preview missing or unreachable; storing null previewAsset',
      );
      return null;
    }

    const contentHash = createHash('sha256')
      .update(`${input.provider}:${input.externalTemplateId}:${input.sourceUrl}`)
      .digest('hex')
      .slice(0, 16);

    return {
      sourceUrl: input.sourceUrl,
      storageKey: `blanks/${input.provider}/${input.externalTemplateId}/${contentHash}.png`,
      contentHash,
      mimeType: 'image/png',
    };
  }
}
