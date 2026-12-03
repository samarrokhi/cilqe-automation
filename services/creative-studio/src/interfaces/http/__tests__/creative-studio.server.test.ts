import { issueMockInternalJwt } from '@cilqe/auth';
import type {
  ArtworkPackageDto,
  MockupAssetDto,
  MockupRenderJobDto,
  PrintProfileDto,
} from '@cilqe/generated-types';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import type { AiMockupGeneratorPort } from '../../../domain/ports/ai-mockup-generator.port.js';
import { buildServer } from '../server.js';

function buildMultipartBody(
  fields: Record<string, string>,
  file: { name: string; filename: string; contentType: string; bytes: Buffer },
): { body: Buffer; contentType: string } {
  const boundary = '----cilqeTestBoundary7MA4YWxkTrZu0gW';
  const chunks: Buffer[] = [];
  for (const [k, v] of Object.entries(fields)) {
    chunks.push(
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="${k}"\r\n\r\n${v}\r\n`,
      ),
    );
  }
  chunks.push(
    Buffer.from(
      `--${boundary}\r\nContent-Disposition: form-data; name="${file.name}"; filename="${file.filename}"\r\nContent-Type: ${file.contentType}\r\n\r\n`,
    ),
  );
  chunks.push(file.bytes);
  chunks.push(Buffer.from(`\r\n--${boundary}--\r\n`));
  return {
    body: Buffer.concat(chunks),
    contentType: `multipart/form-data; boundary=${boundary}`,
  };
}

describe('creative-studio HTTP API', () => {
  it('validates 300-DPI & DTG alpha preflight, idempotency, 2D + mock AI mockups, and RBAC', async () => {
    const app = buildServer({ auth: { allowMockKey: true } });
    const viewer = await issueMockInternalJwt({ roles: ['viewer'], sub: 'viewer-1' });
    const operator = await issueMockInternalJwt({ roles: ['operator'], sub: 'op-1' });

    const profilesRes = await app.inject({
      method: 'GET',
      url: '/v1/print-profiles?category=t-shirt',
      headers: { authorization: `Bearer ${viewer.token}` },
    });
    expect(profilesRes.statusCode).toBe(200);
    const profiles = (profilesRes.json() as { items: PrintProfileDto[] }).items;
    expect(profiles.map((p) => p.id)).toEqual(['t-shirt-front', 't-shirt-back']);

    // Create low-res 600x600 transparent PNG (fails 300 DPI for all profiles)
    const lowResPng = await sharp({
      create: {
        width: 600,
        height: 600,
        channels: 4,
        background: { r: 220, g: 38, b: 38, alpha: 0.9 },
      },
    })
      .png()
      .toBuffer();

    const lowResMultipart = buildMultipartBody(
      { title: 'Too Small Art' },
      {
        name: 'file',
        filename: 'small.png',
        contentType: 'image/png',
        bytes: lowResPng,
      },
    );

    const viewerUpload = await app.inject({
      method: 'POST',
      url: '/v1/artwork-packages',
      headers: {
        authorization: `Bearer ${viewer.token}`,
        'content-type': lowResMultipart.contentType,
      },
      payload: lowResMultipart.body,
    });
    expect(viewerUpload.statusCode).toBe(403);

    const lowResUpload = await app.inject({
      method: 'POST',
      url: '/v1/artwork-packages',
      headers: {
        authorization: `Bearer ${operator.token}`,
        'content-type': lowResMultipart.contentType,
      },
      payload: lowResMultipart.body,
    });
    expect(lowResUpload.statusCode).toBe(422);
    expect((lowResUpload.json() as { code: string }).code).toBe('ARTWORK_PREFLIGHT_FAILED');

    // Create opaque 4000x5000 JPEG targeted at DTG t-shirt-front (fails missing alpha)
    const opaqueJpg = await sharp({
      create: {
        width: 4000,
        height: 5000,
        channels: 3,
        background: { r: 30, g: 41, b: 59 },
      },
    })
      .jpeg()
      .toBuffer();

    const opaqueMultipart = buildMultipartBody(
      { title: 'Opaque JPEG', targetProfileId: 't-shirt-front' },
      {
        name: 'file',
        filename: 'opaque.jpg',
        contentType: 'image/jpeg',
        bytes: opaqueJpg,
      },
    );
    const opaqueRes = await app.inject({
      method: 'POST',
      url: '/v1/artwork-packages',
      headers: {
        authorization: `Bearer ${operator.token}`,
        'content-type': opaqueMultipart.contentType,
      },
      payload: opaqueMultipart.body,
    });
    expect(opaqueRes.statusCode).toBe(422);

    // Valid 3600x4800 transparent PNG passes 300 DPI + alpha for t-shirt-front
    const validPng = await sharp({
      create: {
        width: 3600,
        height: 4800,
        channels: 4,
        background: { r: 16, g: 185, b: 129, alpha: 0.95 },
      },
    })
      .png()
      .toBuffer();

    const validMultipart = buildMultipartBody(
      { title: 'Emerald Crest', targetProfileId: 't-shirt-front' },
      {
        name: 'file',
        filename: 'crest.png',
        contentType: 'image/png',
        bytes: validPng,
      },
    );

    const uploadRes = await app.inject({
      method: 'POST',
      url: '/v1/artwork-packages',
      headers: {
        authorization: `Bearer ${operator.token}`,
        'content-type': validMultipart.contentType,
        'idempotency-key': 'idem-art-1',
      },
      payload: validMultipart.body,
    });
    expect(uploadRes.statusCode).toBe(201);
    const artwork = uploadRes.json() as ArtworkPackageDto;
    expect(artwork.compatibleProfileIds).toContain('t-shirt-front');
    expect(artwork.hasAlpha).toBe(true);

    // Idempotent replay returns 200 with same artwork
    const replayRes = await app.inject({
      method: 'POST',
      url: '/v1/artwork-packages',
      headers: {
        authorization: `Bearer ${operator.token}`,
        'content-type': validMultipart.contentType,
        'idempotency-key': 'idem-art-1',
      },
      payload: validMultipart.body,
    });
    expect(replayRes.statusCode).toBe(200);
    expect((replayRes.json() as ArtworkPackageDto).id).toBe(artwork.id);

    // Thumbnail & original file stream cleanly
    const thumbRes = await app.inject({
      method: 'GET',
      url: `/v1/artwork-packages/${artwork.id}/thumbnail`,
      headers: { authorization: `Bearer ${viewer.token}` },
    });
    expect(thumbRes.statusCode).toBe(200);
    expect(thumbRes.headers['content-type']).toContain('image/webp');

    // Render 2 studio colorways + 1 mock AI lifestyle scene
    const jobRes = await app.inject({
      method: 'POST',
      url: '/v1/mockup-jobs',
      headers: {
        authorization: `Bearer ${operator.token}`,
        'idempotency-key': 'idem-job-1',
      },
      payload: {
        targetType: 'OFFER',
        targetId: 'offer-123',
        category: 't-shirt',
        artworkPackageId: artwork.id,
        printProfileId: 't-shirt-front',
        placement: 'default',
        colors: [{ colorHex: '#111827' }, { colorHex: '#F8FAFC' }],
        aiScenePresets: ['minimal-studio-model'],
      },
    });
    expect(jobRes.statusCode).toBe(202);
    const job = jobRes.json() as MockupRenderJobDto;
    expect(job.status).toBe('COMPLETED');
    expect(job.items).toHaveLength(3);

    // Conflict when reusing idempotency key with different payload
    const conflictRes = await app.inject({
      method: 'POST',
      url: '/v1/mockup-jobs',
      headers: {
        authorization: `Bearer ${operator.token}`,
        'idempotency-key': 'idem-job-1',
      },
      payload: {
        targetType: 'OFFER',
        targetId: 'offer-999',
        category: 't-shirt',
        artworkPackageId: artwork.id,
        printProfileId: 't-shirt-front',
        placement: 'default',
        colors: [{ colorHex: '#111827' }],
      },
    });
    expect(conflictRes.statusCode).toBe(409);

    const mockupsRes = await app.inject({
      method: 'GET',
      url: '/v1/mockups?offerId=offer-123',
      headers: { authorization: `Bearer ${viewer.token}` },
    });
    expect(mockupsRes.statusCode).toBe(200);
    const mockups = (mockupsRes.json() as { items: MockupAssetDto[] }).items;
    expect(mockups).toHaveLength(3);
    expect(mockups.some((m) => m.kind === 'STUDIO_2D')).toBe(true);
    expect(mockups.some((m) => m.kind === 'AI_LIFESTYLE')).toBe(true);

    const imgRes = await app.inject({
      method: 'GET',
      url: `/v1/mockups/${mockups[0]!.id}/image`,
      headers: { authorization: `Bearer ${viewer.token}` },
    });
    expect(imgRes.statusCode).toBe(200);
    expect(imgRes.headers['content-type']).toContain('image/webp');
  });

  it('yields PARTIAL_SUCCESS when AI scene fails while preserving STUDIO_2D mockups (AC-07)', async () => {
    const failingAi: AiMockupGeneratorPort = {
      async generateLifestyleScene() {
        throw new Error('Upstream Gemini quota exhausted');
      },
    };
    const app = buildServer({ aiGenerator: failingAi, auth: { allowMockKey: true } });
    const operator = await issueMockInternalJwt({ roles: ['operator'], sub: 'op-1' });

    const validPng = await sharp({
      create: {
        width: 3600,
        height: 4800,
        channels: 4,
        background: { r: 59, g: 130, b: 246, alpha: 1 },
      },
    })
      .png()
      .toBuffer();

    const mp = buildMultipartBody(
      { title: 'Cobalt Emblem', targetProfileId: 't-shirt-front' },
      { name: 'file', filename: 'cobalt.png', contentType: 'image/png', bytes: validPng },
    );
    const up = await app.inject({
      method: 'POST',
      url: '/v1/artwork-packages',
      headers: { authorization: `Bearer ${operator.token}`, 'content-type': mp.contentType },
      payload: mp.body,
    });
    const artwork = up.json() as ArtworkPackageDto;

    const jobRes = await app.inject({
      method: 'POST',
      url: '/v1/mockup-jobs',
      headers: { authorization: `Bearer ${operator.token}` },
      payload: {
        targetType: 'OFFER',
        targetId: 'offer-partial',
        category: 't-shirt',
        artworkPackageId: artwork.id,
        printProfileId: 't-shirt-front',
        placement: 'default',
        colors: [{ colorHex: '#0F172A' }],
        aiScenePresets: ['urban-streetwear'],
      },
    });
    expect(jobRes.statusCode).toBe(202);
    const job = jobRes.json() as MockupRenderJobDto;
    expect(job.status).toBe('PARTIAL_SUCCESS');
    expect(job.items.find((i) => i.kind === 'STUDIO_2D')?.outcome).toBe('CREATED');
    expect(job.items.find((i) => i.kind === 'AI_LIFESTYLE')?.outcome).toBe('FAILED');
  });

  it('resolves dynamic variant profiles via POST /v1/print-profiles/resolve and enforces them in /v1/mockup-jobs', async () => {
    const app = buildServer({ auth: { allowMockKey: true } });
    const viewer = await issueMockInternalJwt({ roles: ['viewer'], sub: 'viewer-1' });
    const operator = await issueMockInternalJwt({ roles: ['operator'], sub: 'op-1' });

    const resolveRes = await app.inject({
      method: 'POST',
      url: '/v1/print-profiles/resolve',
      headers: { authorization: `Bearer ${viewer.token}` },
      payload: {
        targetId: 'offer-poster-xl',
        category: 'poster',
        catalogUid: 'posters',
        variants: [
          {
            externalProductUid: 'posters_50x70_cm',
            dimensions: [
              { key: 'Width', value: '500', measureUnit: 'mm' },
              { key: 'Height', value: '700', measureUnit: 'mm' },
              { key: 'Bleed', value: '3', measureUnit: 'mm' },
            ],
          },
        ],
      },
    });
    expect(resolveRes.statusCode).toBe(200);
    const resolved = (resolveRes.json() as { items: PrintProfileDto[] }).items;
    expect(resolved).toHaveLength(1);
    const dynamicPosterProfile = resolved[0]!;
    expect(dynamicPosterProfile.source).toBe('DYNAMIC_VARIANT');

    // Upload 3600x4800 PNG (passes baseline profiles, but TOO SMALL for 50x70 cm poster)
    const smallForXlPng = await sharp({
      create: {
        width: 3600,
        height: 4800,
        channels: 4,
        background: { r: 16, g: 185, b: 129, alpha: 1 },
      },
    })
      .png()
      .toBuffer();

    const upSmall = buildMultipartBody(
      { title: 'Standard 12x16 Art' },
      { name: 'file', filename: 'std.png', contentType: 'image/png', bytes: smallForXlPng },
    );
    const upSmallRes = await app.inject({
      method: 'POST',
      url: '/v1/artwork-packages',
      headers: { authorization: `Bearer ${operator.token}`, 'content-type': upSmall.contentType },
      payload: upSmall.body,
    });
    expect(upSmallRes.statusCode).toBe(201);
    const smallArt = upSmallRes.json() as ArtworkPackageDto;

    // Submitting a mockup job with the dynamic 50x70cm profile rejects undersized artwork with 422
    const rejectedJob = await app.inject({
      method: 'POST',
      url: '/v1/mockup-jobs',
      headers: { authorization: `Bearer ${operator.token}` },
      payload: {
        targetType: 'OFFER',
        targetId: 'offer-poster-xl',
        category: 'poster',
        artworkPackageId: smallArt.id,
        printProfileId: dynamicPosterProfile.id,
        printProfile: dynamicPosterProfile,
        placement: dynamicPosterProfile.placement,
        colors: [{ colorHex: '#FFFFFF' }],
      },
    });
    expect(rejectedJob.statusCode).toBe(422);
    expect((rejectedJob.json() as { code: string }).code).toBe('ARTWORK_INCOMPATIBLE_WITH_PROFILE');

    // Smaller dynamic mug profile (~8.41x3.5 in -> 2523x1050 px) succeeds for the same artwork
    const mugResolve = await app.inject({
      method: 'POST',
      url: '/v1/print-profiles/resolve',
      headers: { authorization: `Bearer ${viewer.token}` },
      payload: {
        targetId: 'offer-mug-dyn',
        category: 'mug',
        variants: [
          {
            externalProductUid: 'mug_11oz',
            dimensions: [
              { key: 'Diameter', value: '80', measureUnit: 'mm' },
              { key: 'Height', value: '96', measureUnit: 'mm' },
            ],
          },
        ],
      },
    });
    const dynamicMugProfile = (mugResolve.json() as { items: PrintProfileDto[] }).items[0]!;
    expect(dynamicMugProfile.source).toBe('DYNAMIC_VARIANT');

    const okJob = await app.inject({
      method: 'POST',
      url: '/v1/mockup-jobs',
      headers: { authorization: `Bearer ${operator.token}` },
      payload: {
        targetType: 'OFFER',
        targetId: 'offer-mug-dyn',
        category: 'mug',
        artworkPackageId: smallArt.id,
        printProfileId: dynamicMugProfile.id,
        printProfile: dynamicMugProfile,
        placement: dynamicMugProfile.placement,
        colors: [{ colorHex: '#FFFFFF' }],
      },
    });
    expect(okJob.statusCode).toBe(202);
    expect((okJob.json() as MockupRenderJobDto).status).toBe('COMPLETED');
  });
});
