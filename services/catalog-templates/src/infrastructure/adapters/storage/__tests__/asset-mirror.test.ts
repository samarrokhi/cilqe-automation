import type { S3Client } from '@aws-sdk/client-s3';
import { describe, expect, it, vi } from 'vitest';
import { MinioAssetMirrorAdapter } from '../minio-asset-mirror.adapter.js';
import { MockAssetMirrorAdapter } from '../mock-asset-mirror.adapter.js';

describe('AssetMirror adapters', () => {
  it('mirrors image bytes to content-addressed S3 key and returns null on missing/failing previewUrl', async () => {
    const sendSpy = vi.fn(async () => ({}));
    const fetchSpy = vi.fn(async (url: string | URL | Request) => {
      if (String(url).includes('missing')) {
        return new Response('Not found', { status: 404 });
      }
      return new Response(new Uint8Array([137, 80, 78, 71]), {
        status: 200,
        headers: { 'content-type': 'image/png' },
      });
    });

    const minio = new MinioAssetMirrorAdapter({
      bucket: 'cilqe-test',
      s3Client: { send: sendSpy } as unknown as S3Client,
      fetchFn: fetchSpy as unknown as typeof fetch,
    });

    const mirrored = await minio.mirrorPreviewImage({
      provider: 'gelato',
      externalTemplateId: 'tpl-1',
      sourceUrl: 'https://cdn.gelato.test/preview.png',
    });

    expect(mirrored).not.toBeNull();
    expect(mirrored?.storageKey).toMatch(/^blanks\/gelato\/tpl-1\/[a-f0-9]+\.png$/);
    expect(mirrored?.mimeType).toBe('image/png');
    expect(sendSpy).toHaveBeenCalledTimes(1);

    const missing = await minio.mirrorPreviewImage({
      provider: 'gelato',
      externalTemplateId: 'tpl-1',
      sourceUrl: 'https://cdn.gelato.test/missing.png',
    });
    expect(missing).toBeNull();
  });

  it('MockAssetMirrorAdapter operates offline and returns null for broken/empty URLs', async () => {
    const mockMirror = new MockAssetMirrorAdapter();
    const okAsset = await mockMirror.mirrorPreviewImage({
      provider: 'gelato',
      externalTemplateId: 'gelato-tpl-mug-11oz',
      sourceUrl: 'https://s3.gelato.mock/previews/mug.png',
    });
    expect(okAsset?.storageKey).toMatch(/^blanks\/gelato\/gelato-tpl-mug-11oz\/[a-f0-9]+\.png$/);

    const broken = await mockMirror.mirrorPreviewImage({
      provider: 'gelato',
      externalTemplateId: 'gelato-tpl-unknown',
      sourceUrl: 'https://s3.gelato.mock/previews/broken-preview-plaque.png',
    });
    expect(broken).toBeNull();
  });
});
