import { issueMockInternalJwt } from '@cilqe/auth';
import type {
  ArtworkPackageDto,
  BlankFamilyReadinessResponseDto,
  CalibrationGridResponseDto,
  GenerateGuidedMockupPreviewResponseDto,
  MockupAssetDto,
  MockupRenderJobDto,
  PreviewStudioBlankResponseDto,
  PrintProfileDto,
  PrintSpecDocumentDto,
  PrintSpecSuggestionsResponseDto,
  ProductReferencePhotoDto,
  StudioBlankBaseDto,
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
      async generateGuidedMockup() {
        throw new Error('Upstream Gemini quota exhausted');
      },
      async synthesizePatternedBlank() {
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

  it('calibrates BlankAssetPacks on #FFFFFF, previews swatches, computes readiness, warns on opaque DTG, and enforces admin delete RBAC', async () => {
    const app = buildServer({ auth: { allowMockKey: true } });
    const viewer = await issueMockInternalJwt({ roles: ['viewer'], sub: 'viewer-1' });
    const operator = await issueMockInternalJwt({ roles: ['operator'], sub: 'op-1' });
    const admin = await issueMockInternalJwt({ roles: ['admin'], sub: 'admin-1' });

    // Create a clean 1000x1000 white-studio blank with a dark grey torso silhouette in center
    const torsoSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="1000" viewBox="0 0 1000 1000">
      <rect width="1000" height="1000" fill="#ffffff"/>
      <path d="M310,160 L430,130 Q500,190 570,130 L690,160 L840,290 L750,400 L690,350 L690,900 L310,900 L310,350 L250,400 L160,290 Z" fill="#8d9089"/>
    </svg>`;
    const whiteBgBlank = await sharp(Buffer.from(torsoSvg)).png().toBuffer();

    // Non-white dark background blank must fail with 422 INVALID_BLANK_BACKGROUND
    const darkBgBlank = await sharp({
      create: {
        width: 900,
        height: 900,
        channels: 3,
        background: { r: 40, g: 40, b: 40 },
      },
    })
      .png()
      .toBuffer();

    const darkMp = buildMultipartBody(
      {
        category: 't-shirt',
        view: 'front',
        title: 'Bad Dark BG',
        blankFamilyKey: 'fam-1',
        textilePattern: 'SOLID',
        tintMode: 'RECOLOR',
      },
      { name: 'file', filename: 'dark.png', contentType: 'image/png', bytes: darkBgBlank },
    );
    const darkRes = await app.inject({
      method: 'POST',
      url: '/v1/studio-bases',
      headers: {
        authorization: `Bearer ${operator.token}`,
        'content-type': darkMp.contentType,
      },
      payload: darkMp.body,
    });
    expect(darkRes.statusCode).toBe(422);
    expect((darkRes.json() as { code: string }).code).toBe('INVALID_BLANK_BACKGROUND');

    // Valid upload + idempotent replay + conflict
    const validMp = buildMultipartBody(
      {
        category: 't-shirt',
        view: 'front',
        title: 'Classic Tee Heather Grey',
        blankFamilyKey: 'fam-tee-1',
        textilePattern: 'HEATHER',
        tintMode: 'RECOLOR',
      },
      { name: 'file', filename: 'heather.png', contentType: 'image/png', bytes: whiteBgBlank },
    );

    const viewerCreate = await app.inject({
      method: 'POST',
      url: '/v1/studio-bases',
      headers: {
        authorization: `Bearer ${viewer.token}`,
        'content-type': validMp.contentType,
      },
      payload: validMp.body,
    });
    expect(viewerCreate.statusCode).toBe(403);

    const createdRes = await app.inject({
      method: 'POST',
      url: '/v1/studio-bases',
      headers: {
        authorization: `Bearer ${operator.token}`,
        'content-type': validMp.contentType,
        'idempotency-key': 'idem-blank-1',
      },
      payload: validMp.body,
    });
    expect(createdRes.statusCode).toBe(201);
    const createdBase = createdRes.json() as StudioBlankBaseDto;
    expect(createdBase.blankFamilyKey).toBe('fam-tee-1');
    expect(createdBase.textilePattern).toBe('HEATHER');
    expect(createdBase.tintMode).toBe('RECOLOR');
    expect(createdBase.calibrationVersion).toBe(3);
    expect(createdBase.outputSizePx).toBe(2000);
    expect(createdBase.assetPackKeys?.baseImageKey).toContain('blanks/');
    expect(createdBase.geometryCalibration?.refWidthPx).toBeGreaterThan(200);

    const replayRes = await app.inject({
      method: 'POST',
      url: '/v1/studio-bases',
      headers: {
        authorization: `Bearer ${operator.token}`,
        'content-type': validMp.contentType,
        'idempotency-key': 'idem-blank-1',
      },
      payload: validMp.body,
    });
    expect(replayRes.statusCode).toBe(200);
    expect((replayRes.json() as StudioBlankBaseDto).id).toBe(createdBase.id);

    // Fetch layer images (base & mask)
    const baseImgRes = await app.inject({
      method: 'GET',
      url: `/v1/studio-bases/${createdBase.id}/image?layer=base`,
      headers: { authorization: `Bearer ${viewer.token}` },
    });
    expect(baseImgRes.statusCode).toBe(200);
    expect(baseImgRes.headers['content-type']).toBe('image/png');

    // Update calibration increments calibrationVersion
    const patchRes = await app.inject({
      method: 'PATCH',
      url: `/v1/studio-bases/${createdBase.id}/calibration`,
      headers: { authorization: `Bearer ${operator.token}` },
      payload: {
        printZone: { xPx: 330, yPx: 235, widthPx: 340, heightPx: 454, rotationDeg: 0 },
      },
    });
    expect(patchRes.statusCode).toBe(200);
    expect((patchRes.json() as StudioBlankBaseDto).calibrationVersion).toBe(4);

    // Ephemeral preview renders without creating a persisted MockupAsset
    const previewRes = await app.inject({
      method: 'POST',
      url: `/v1/studio-bases/${createdBase.id}/preview`,
      headers: { authorization: `Bearer ${operator.token}` },
      payload: { colorHex: '#25282A' },
    });
    expect(previewRes.statusCode).toBe(200);
    const previewDto = previewRes.json() as PreviewStudioBlankResponseDto;
    expect(previewDto.previewBase64.length).toBeGreaterThan(100);
    expect(previewDto.resolvedTintMode).toBe('RECOLOR');

    // Readiness check
    const readinessRes = await app.inject({
      method: 'POST',
      url: '/v1/studio-bases/readiness',
      headers: { authorization: `Bearer ${viewer.token}` },
      payload: {
        families: [
          {
            blankFamilyKey: 'fam-tee-1',
            category: 't-shirt',
            views: ['front'],
            colors: [
              { colorHex: '#8D9089', colorName: 'Heather Grey' },
              { colorHex: '#4A5D3F', colorName: 'Woodland Camo' },
            ],
          },
        ],
      },
    });
    expect(readinessRes.statusCode).toBe(200);
    const readiness = readinessRes.json() as BlankFamilyReadinessResponseDto;
    expect(readiness.items[0]!.status).toBe('PARTIAL');
    expect(readiness.items[0]!.missingPatternColorSlugs).toEqual(['woodland-camo']);

    // Fully opaque RGBA PNG (alpha=255 everywhere) triggers opaqueBackgroundWarning: true
    const opaqueRgbaPng = await sharp({
      create: {
        width: 3600,
        height: 4800,
        channels: 4,
        background: { r: 20, g: 20, b: 20, alpha: 1 },
      },
    })
      .png()
      .toBuffer();
    const opaqueBoxMp = buildMultipartBody(
      { title: 'Opaque Cat Box', targetProfileId: 't-shirt-front' },
      { name: 'file', filename: 'cat.png', contentType: 'image/png', bytes: opaqueRgbaPng },
    );
    const opaqueBoxRes = await app.inject({
      method: 'POST',
      url: '/v1/artwork-packages',
      headers: {
        authorization: `Bearer ${operator.token}`,
        'content-type': opaqueBoxMp.contentType,
      },
      payload: opaqueBoxMp.body,
    });
    expect(opaqueBoxRes.statusCode).toBe(201);
    expect((opaqueBoxRes.json() as ArtworkPackageDto).opaqueBackgroundWarning).toBe(true);

    // Delete RBAC: operator -> 403, admin -> 204
    const opDel = await app.inject({
      method: 'DELETE',
      url: `/v1/studio-bases/${createdBase.id}`,
      headers: { authorization: `Bearer ${operator.token}` },
    });
    expect(opDel.statusCode).toBe(403);

    const adminDel = await app.inject({
      method: 'DELETE',
      url: `/v1/studio-bases/${createdBase.id}`,
      headers: { authorization: `Bearer ${admin.token}` },
    });
    expect(adminDel.statusCode).toBe(204);
  });

  it('parses PDF/image print-spec guides, enforces idempotency, streams PNG preview, and checks RBAC (AC-02, AC-03)', async () => {
    const app = buildServer({ auth: { allowMockKey: true } });
    const viewer = await issueMockInternalJwt({ roles: ['viewer'], sub: 'viewer-1' });
    const operator = await issueMockInternalJwt({ roles: ['operator'], sub: 'op-1' });

    const samplePdf = Buffer.from(
      `%PDF-1.4\n1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0.0 0.0 864.0 1152.0] >> endobj\n% Front Back 12 x 16 inches\n%%EOF\n`,
      'latin1',
    );
    const pdfMp = buildMultipartBody(
      { category: 't-shirt' },
      { name: 'file', filename: 'gelato-tee.pdf', contentType: 'application/pdf', bytes: samplePdf },
    );

    const viewerRes = await app.inject({
      method: 'POST',
      url: '/v1/print-specs/parse',
      headers: {
        authorization: `Bearer ${viewer.token}`,
        'content-type': pdfMp.contentType,
      },
      payload: pdfMp.body,
    });
    expect(viewerRes.statusCode).toBe(403);

    const parseRes = await app.inject({
      method: 'POST',
      url: '/v1/print-specs/parse',
      headers: {
        authorization: `Bearer ${operator.token}`,
        'content-type': pdfMp.contentType,
        'idempotency-key': 'spec-idem-1',
      },
      payload: pdfMp.body,
    });
    expect(parseRes.statusCode).toBe(201);
    const parsedDoc = parseRes.json() as PrintSpecDocumentDto;
    expect(parsedDoc.detectedAreas[0]?.widthInches).toBe(12);
    expect(parsedDoc.detectedAreas[0]?.heightInches).toBe(16);
    expect(parsedDoc.detectedAreas[0]?.requiredWidthPx).toBe(3600);
    expect(parsedDoc.detectedAreas[0]?.requiredHeightPx).toBe(4800);
    expect(parsedDoc.detectedAreas[0]?.minDpi).toBe(300);

    // Idempotent replay -> 200
    const replayRes = await app.inject({
      method: 'POST',
      url: '/v1/print-specs/parse',
      headers: {
        authorization: `Bearer ${operator.token}`,
        'content-type': pdfMp.contentType,
        'idempotency-key': 'spec-idem-1',
      },
      payload: pdfMp.body,
    });
    expect(replayRes.statusCode).toBe(200);
    expect((replayRes.json() as PrintSpecDocumentDto).id).toBe(parsedDoc.id);

    // Mismatched payload on same key -> 409
    const otherPdf = Buffer.from(
      `%PDF-1.4\n1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0.0 0.0 720.0 720.0] >> endobj\n%%EOF\n`,
      'latin1',
    );
    const conflictMp = buildMultipartBody(
      { category: 't-shirt' },
      { name: 'file', filename: 'other.pdf', contentType: 'application/pdf', bytes: otherPdf },
    );
    const conflictRes = await app.inject({
      method: 'POST',
      url: '/v1/print-specs/parse',
      headers: {
        authorization: `Bearer ${operator.token}`,
        'content-type': conflictMp.contentType,
        'idempotency-key': 'spec-idem-1',
      },
      payload: conflictMp.body,
    });
    expect(conflictRes.statusCode).toBe(409);

    // Viewer can read metadata & PNG preview
    const getRes = await app.inject({
      method: 'GET',
      url: `/v1/print-specs/${parsedDoc.id}`,
      headers: { authorization: `Bearer ${viewer.token}` },
    });
    expect(getRes.statusCode).toBe(200);

    const previewRes = await app.inject({
      method: 'GET',
      url: parsedDoc.previewUrl,
      headers: { authorization: `Bearer ${viewer.token}` },
    });
    expect(previewRes.statusCode).toBe(200);
    expect(previewRes.headers['content-type']).toBe('image/png');
    expect(previewRes.rawPayload.subarray(0, 4)).toEqual(Buffer.from([0x89, 0x50, 0x4e, 0x47]));

    // Encrypted PDF -> 422 INVALID_PRINT_SPEC
    const encryptedPdf = Buffer.from(
      `%PDF-1.4\n1 0 obj << /Encrypt 2 0 R /MediaBox [0 0 864 1152] >> endobj\n%%EOF`,
      'latin1',
    );
    const encryptedMp = buildMultipartBody(
      {},
      { name: 'file', filename: 'locked.pdf', contentType: 'application/pdf', bytes: encryptedPdf },
    );
    const encryptedRes = await app.inject({
      method: 'POST',
      url: '/v1/print-specs/parse',
      headers: {
        authorization: `Bearer ${operator.token}`,
        'content-type': encryptedMp.contentType,
      },
      payload: encryptedMp.body,
    });
    expect(encryptedRes.statusCode).toBe(422);
    expect((encryptedRes.json() as { code: string }).code).toBe('INVALID_PRINT_SPEC');

    // Corrupt image -> 422 INVALID_PRINT_SPEC
    const corruptMp = buildMultipartBody(
      {},
      { name: 'file', filename: 'bad.png', contentType: 'image/png', bytes: Buffer.from('not-an-image') },
    );
    const corruptRes = await app.inject({
      method: 'POST',
      url: '/v1/print-specs/parse',
      headers: {
        authorization: `Bearer ${operator.token}`,
        'content-type': corruptMp.contentType,
      },
      payload: corruptMp.body,
    });
    expect(corruptRes.statusCode).toBe(422);
  });

  it('uploads any-background reference photos, lists multi-guides, previews guided AI mockups, and runs guided mockup jobs (Spec 008)', async () => {
    const app = buildServer({ auth: { allowMockKey: true } });
    const operator = await issueMockInternalJwt({ roles: ['operator'], sub: 'op-1' });
    const viewer = await issueMockInternalJwt({ roles: ['viewer'], sub: 'view-1' });

    const darkFrontPng = await sharp({
      create: {
        width: 600,
        height: 600,
        channels: 3,
        background: { r: 24, g: 24, b: 27 },
      },
    })
      .png()
      .toBuffer();

    const darkBackPng = await sharp({
      create: {
        width: 600,
        height: 600,
        channels: 3,
        background: { r: 39, g: 39, b: 42 },
      },
    })
      .jpeg()
      .toBuffer();

    // Viewer cannot upload reference photos
    const viewerMp = buildMultipartBody(
      { blankFamilyKey: 'fam-guided-1', category: 't-shirt', view: 'front', label: 'Blocked' },
      { name: 'file', filename: 'front.png', contentType: 'image/png', bytes: darkFrontPng },
    );
    const viewerRes = await app.inject({
      method: 'POST',
      url: '/v1/reference-photos',
      headers: {
        authorization: `Bearer ${viewer.token}`,
        'content-type': viewerMp.contentType,
      },
      payload: viewerMp.body,
    });
    expect(viewerRes.statusCode).toBe(403);

    // Operator uploads dark-background Front & Back photos (any background accepted)
    const frontMp = buildMultipartBody(
      {
        blankFamilyKey: 'fam-guided-1',
        category: 't-shirt',
        view: 'front',
        label: 'Model Front Dark',
      },
      { name: 'file', filename: 'front.png', contentType: 'image/png', bytes: darkFrontPng },
    );
    const frontRes = await app.inject({
      method: 'POST',
      url: '/v1/reference-photos',
      headers: {
        authorization: `Bearer ${operator.token}`,
        'content-type': frontMp.contentType,
        'idempotency-key': 'ref-front-1',
      },
      payload: frontMp.body,
    });
    expect(frontRes.statusCode).toBe(201);
    const frontPhoto = frontRes.json() as ProductReferencePhotoDto;
    expect(frontPhoto.view).toBe('front');

    // Idempotent replay -> 200
    const replayRes = await app.inject({
      method: 'POST',
      url: '/v1/reference-photos',
      headers: {
        authorization: `Bearer ${operator.token}`,
        'content-type': frontMp.contentType,
        'idempotency-key': 'ref-front-1',
      },
      payload: frontMp.body,
    });
    expect(replayRes.statusCode).toBe(200);
    expect((replayRes.json() as ProductReferencePhotoDto).id).toBe(frontPhoto.id);

    // Idempotency conflict -> 409
    const conflictMp = buildMultipartBody(
      {
        blankFamilyKey: 'fam-guided-1',
        category: 't-shirt',
        view: 'back',
        label: 'Different View',
      },
      { name: 'file', filename: 'back.jpg', contentType: 'image/jpeg', bytes: darkBackPng },
    );
    const conflictRes = await app.inject({
      method: 'POST',
      url: '/v1/reference-photos',
      headers: {
        authorization: `Bearer ${operator.token}`,
        'content-type': conflictMp.contentType,
        'idempotency-key': 'ref-front-1',
      },
      payload: conflictMp.body,
    });
    expect(conflictRes.statusCode).toBe(409);

    // Upload second photo (Back)
    const backMp = buildMultipartBody(
      {
        blankFamilyKey: 'fam-guided-1',
        category: 't-shirt',
        view: 'back',
        label: 'Flatlay Back',
      },
      { name: 'file', filename: 'back.jpg', contentType: 'image/jpeg', bytes: darkBackPng },
    );
    const backRes = await app.inject({
      method: 'POST',
      url: '/v1/reference-photos',
      headers: {
        authorization: `Bearer ${operator.token}`,
        'content-type': backMp.contentType,
        'idempotency-key': 'ref-back-1',
      },
      payload: backMp.body,
    });
    expect(backRes.statusCode).toBe(201);
    const backPhoto = backRes.json() as ProductReferencePhotoDto;

    // Fetch image binary
    const imgRes = await app.inject({
      method: 'GET',
      url: frontPhoto.imageUrl,
      headers: { authorization: `Bearer ${viewer.token}` },
    });
    expect(imgRes.statusCode).toBe(200);
    expect(imgRes.headers['content-type']).toBe('image/png');

    // Upload two print guides (PDF + PNG) and query GET /v1/print-specs?ids=...
    const pdfGuide = Buffer.from(
      `%PDF-1.4\n1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0.0 0.0 864.0 1152.0] >> endobj\n%%EOF\n`,
      'latin1',
    );
    const pdfMp = buildMultipartBody(
      { category: 't-shirt', placement: 'default' },
      { name: 'file', filename: 'front-spec.pdf', contentType: 'application/pdf', bytes: pdfGuide },
    );
    const spec1Res = await app.inject({
      method: 'POST',
      url: '/v1/print-specs/parse',
      headers: {
        authorization: `Bearer ${operator.token}`,
        'content-type': pdfMp.contentType,
      },
      payload: pdfMp.body,
    });
    expect(spec1Res.statusCode).toBe(201);
    const spec1 = spec1Res.json() as PrintSpecDocumentDto;

    const pngGuideBytes = await sharp({
      create: { width: 3000, height: 4200, channels: 4, background: { r: 255, g: 255, b: 255, alpha: 0 } },
    })
      .withMetadata({ density: 300 })
      .png()
      .toBuffer();
    const pngMp = buildMultipartBody(
      { category: 't-shirt', placement: 'back' },
      { name: 'file', filename: 'back-spec.png', contentType: 'image/png', bytes: pngGuideBytes },
    );
    const spec2Res = await app.inject({
      method: 'POST',
      url: '/v1/print-specs/parse',
      headers: {
        authorization: `Bearer ${operator.token}`,
        'content-type': pngMp.contentType,
      },
      payload: pngMp.body,
    });
    expect(spec2Res.statusCode).toBe(201);
    const spec2 = spec2Res.json() as PrintSpecDocumentDto;

    const listSpecsRes = await app.inject({
      method: 'GET',
      url: `/v1/print-specs?ids=${encodeURIComponent(`${spec1.id},${spec2.id}`)}`,
      headers: { authorization: `Bearer ${viewer.token}` },
    });
    expect(listSpecsRes.statusCode).toBe(200);
    expect((listSpecsRes.json() as { items: PrintSpecDocumentDto[] }).items).toHaveLength(2);

    // Upload artwork
    const artBytes = await sharp({
      create: { width: 3600, height: 4800, channels: 4, background: { r: 16, g: 185, b: 129, alpha: 1 } },
    })
      .png()
      .toBuffer();
    const artMp = buildMultipartBody(
      { title: 'Emerald Badge', targetProfileId: 't-shirt-front' },
      { name: 'file', filename: 'badge.png', contentType: 'image/png', bytes: artBytes },
    );
    const artRes = await app.inject({
      method: 'POST',
      url: '/v1/artwork-packages',
      headers: {
        authorization: `Bearer ${operator.token}`,
        'content-type': artMp.contentType,
      },
      payload: artMp.body,
    });
    expect(artRes.statusCode).toBe(201);
    const artwork = artRes.json() as ArtworkPackageDto;

    // Guided preview endpoint
    const previewRes = await app.inject({
      method: 'POST',
      url: '/v1/mockups/guided-preview',
      headers: { authorization: `Bearer ${operator.token}` },
      payload: {
        category: 't-shirt',
        view: 'front',
        placement: 'default',
        artworkPackageId: artwork.id,
        referencePhotoIds: [frontPhoto.id, backPhoto.id],
        printSpecIds: [spec1.id, spec2.id],
        widthInches: 12,
        heightInches: 16,
        placementNotes: '3 inches below collar seam',
      },
    });
    expect(previewRes.statusCode).toBe(200);
    const previewBody = previewRes.json() as GenerateGuidedMockupPreviewResponseDto;
    expect(previewBody.engine).toBe('GEMINI_MOCK');
    expect(previewBody.referencePhotoCount).toBe(2);
    expect(previewBody.printGuideCount).toBe(2);
    expect(previewBody.previewBase64.length).toBeGreaterThan(100);

    // Guided mockup render job for Offer
    const jobRes = await app.inject({
      method: 'POST',
      url: '/v1/mockup-jobs',
      headers: { authorization: `Bearer ${operator.token}` },
      payload: {
        targetType: 'OFFER',
        targetId: 'offer-guided-1',
        category: 't-shirt',
        blankFamilyKey: 'fam-guided-1',
        artworkPackageId: artwork.id,
        printProfileId: 't-shirt-front',
        placement: 'default',
        colors: [{ colorHex: '#18181B', colorName: 'Black' }],
        referencePhotoIds: [frontPhoto.id],
        printSpecIds: [spec1.id],
        placementNotes: 'Center chest',
        useGuidedAi: true,
        aiScenePresets: ['minimal-studio-model'],
      },
    });
    expect(jobRes.statusCode).toBe(202);
    const jobDto = jobRes.json() as MockupRenderJobDto;
    expect(jobDto.status).toBe('COMPLETED');
    expect(jobDto.items.filter((i) => i.outcome === 'CREATED')).toHaveLength(2);

    // Guided preview endpoint with explicit colorHex recoloring
    const bluePreviewRes = await app.inject({
      method: 'POST',
      url: '/v1/mockups/guided-preview',
      headers: { authorization: `Bearer ${operator.token}` },
      payload: {
        category: 't-shirt',
        view: 'front',
        placement: 'default',
        colorHex: '#1D4ED8',
        colorName: 'Cobalt Blue',
        artworkPackageId: artwork.id,
        referencePhotoIds: [frontPhoto.id],
        printSpecIds: [spec1.id],
      },
    });
    expect(bluePreviewRes.statusCode).toBe(200);
    const bluePreviewBody = bluePreviewRes.json() as GenerateGuidedMockupPreviewResponseDto;
    const blueStats = await sharp(Buffer.from(bluePreviewBody.previewBase64, 'base64')).stats();
    expect(blueStats.channels[2]!.mean).toBeGreaterThan(blueStats.channels[0]!.mean);

    const redPreviewRes = await app.inject({
      method: 'POST',
      url: '/v1/mockups/guided-preview',
      headers: { authorization: `Bearer ${operator.token}` },
      payload: {
        category: 't-shirt',
        view: 'front',
        placement: 'default',
        colorHex: '#DC2626',
        colorName: 'Crimson Red',
        artworkPackageId: artwork.id,
        referencePhotoIds: [frontPhoto.id],
        printSpecIds: [spec1.id],
      },
    });
    expect(redPreviewRes.statusCode).toBe(200);
    const redPreviewBody = redPreviewRes.json() as GenerateGuidedMockupPreviewResponseDto;
    const redStats = await sharp(Buffer.from(redPreviewBody.previewBase64, 'base64')).stats();
    expect(redStats.channels[0]!.mean).toBeGreaterThan(redStats.channels[2]!.mean);

    // Delete reference photo
    const delRes = await app.inject({
      method: 'DELETE',
      url: `/v1/reference-photos/${backPhoto.id}`,
      headers: { authorization: `Bearer ${operator.token}` },
    });
    expect(delRes.statusCode).toBe(204);
  });

  it('supports >12 colorways (up to 36) and latestOnly=true filtering on GET /v1/mockups', async () => {
    const app = buildServer({ auth: { allowMockKey: true } });
    const operator = await issueMockInternalJwt({ roles: ['operator'], sub: 'op-1' });
    const viewer = await issueMockInternalJwt({ roles: ['viewer'], sub: 'view-1' });

    const artPng = await sharp({
      create: {
        width: 3600,
        height: 4800,
        channels: 4,
        background: { r: 34, g: 197, b: 94, alpha: 0.95 },
      },
    })
      .png()
      .toBuffer();
    const mp = buildMultipartBody(
      { title: 'Batch Colorway Test', targetProfileId: 't-shirt-front' },
      { name: 'file', filename: 'art.png', contentType: 'image/png', bytes: artPng },
    );
    const artRes = await app.inject({
      method: 'POST',
      url: '/v1/artwork-packages',
      headers: {
        authorization: `Bearer ${operator.token}`,
        'content-type': mp.contentType,
      },
      payload: mp.body,
    });
    expect(artRes.statusCode).toBe(201);
    const artwork = artRes.json() as ArtworkPackageDto;

    // Job 1 with 14 colors (> previous limit of 12)
    const fourteenColors = Array.from({ length: 14 }, (_, idx) => ({
      colorHex: `#${(0x112233 + idx * 0x080808).toString(16).padStart(6, '0').slice(0, 6)}`,
      colorName: `Color ${idx + 1}`,
    }));
    const job1Res = await app.inject({
      method: 'POST',
      url: '/v1/mockup-jobs',
      headers: {
        authorization: `Bearer ${operator.token}`,
        'idempotency-key': 'batch-14-colors-1',
      },
      payload: {
        targetType: 'OFFER',
        targetId: 'offer-latest-test',
        category: 't-shirt',
        artworkPackageId: artwork.id,
        printProfileId: 't-shirt-front',
        placement: 'default',
        colors: fourteenColors,
      },
    });
    expect(job1Res.statusCode).toBe(202);
    const job1 = job1Res.json() as MockupRenderJobDto;
    expect(job1.items.filter((i) => i.outcome === 'CREATED')).toHaveLength(14);

    // Ensure distinct timestamp ordering for Job 2
    await new Promise((r) => setTimeout(r, 15));

    const job2Res = await app.inject({
      method: 'POST',
      url: '/v1/mockup-jobs',
      headers: {
        authorization: `Bearer ${operator.token}`,
        'idempotency-key': 'batch-2-colors-2',
      },
      payload: {
        targetType: 'OFFER',
        targetId: 'offer-latest-test',
        category: 't-shirt',
        artworkPackageId: artwork.id,
        printProfileId: 't-shirt-front',
        placement: 'default',
        colors: [
          { colorHex: '#FFFFFF', colorName: 'White' },
          { colorHex: '#000000', colorName: 'Black' },
        ],
      },
    });
    expect(job2Res.statusCode).toBe(202);
    const job2 = job2Res.json() as MockupRenderJobDto;

    const allRes = await app.inject({
      method: 'GET',
      url: '/v1/mockups?offerId=offer-latest-test',
      headers: { authorization: `Bearer ${viewer.token}` },
    });
    expect(allRes.statusCode).toBe(200);
    expect((allRes.json() as { items: MockupAssetDto[] }).items).toHaveLength(16);

    const latestRes = await app.inject({
      method: 'GET',
      url: '/v1/mockups?offerId=offer-latest-test&latestOnly=true',
      headers: { authorization: `Bearer ${viewer.token}` },
    });
    expect(latestRes.statusCode).toBe(200);
    const latestItems = (latestRes.json() as { items: MockupAssetDto[] }).items;
    expect(latestItems).toHaveLength(2);
    expect(latestItems.every((m) => m.jobId === job2.jobId)).toBe(true);
  });

  it('supports photoRole, colorSlug filtering, and idempotent POST /v1/reference-photos/synthesize (Spec 009)', async () => {
    const app = buildServer({ auth: { allowMockKey: true } });
    const operator = await issueMockInternalJwt({ roles: ['operator'], sub: 'op-1' });
    const viewer = await issueMockInternalJwt({ roles: ['viewer'], sub: 'viewer-1' });

    const pngBytes = await sharp({
      create: { width: 400, height: 400, channels: 3, background: { r: 220, g: 220, b: 220 } },
    })
      .png()
      .toBuffer();
    const swatchBytes = await sharp({
      create: { width: 256, height: 256, channels: 3, background: { r: 74, g: 93, b: 63 } },
    })
      .png()
      .toBuffer();

    const makeMultipart = (fields: Record<string, string>, file: Buffer, filename = 'img.png') => {
      const boundary = '----Spec009Boundary';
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
          `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${filename}"\r\nContent-Type: image/png\r\n\r\n`,
        ),
        file,
        Buffer.from(`\r\n--${boundary}--\r\n`),
      );
      return {
        boundary,
        payload: Buffer.concat(chunks),
      };
    };

    // Missing colorSlug for PATTERN_SWATCH fails with 400 COLOR_SLUG_REQUIRED
    const missingSlugForm = makeMultipart(
      {
        blankFamilyKey: 'fam-camo-009',
        category: 't-shirt',
        view: 'front',
        photoRole: 'PATTERN_SWATCH',
      },
      swatchBytes,
      'swatch.png',
    );
    const badSwatchRes = await app.inject({
      method: 'POST',
      url: '/v1/reference-photos',
      headers: {
        authorization: `Bearer ${operator.token}`,
        'content-type': `multipart/form-data; boundary=${missingSlugForm.boundary}`,
      },
      payload: missingSlugForm.payload,
    });
    expect(badSwatchRes.statusCode).toBe(400);
    expect(badSwatchRes.json()).toMatchObject({ code: 'COLOR_SLUG_REQUIRED' });

    // Upload PRODUCT_BASE photo
    const baseForm = makeMultipart(
      {
        blankFamilyKey: 'fam-camo-009',
        category: 't-shirt',
        view: 'front',
        photoRole: 'PRODUCT_BASE',
        label: 'Master White Tee',
      },
      pngBytes,
      'base.png',
    );
    const baseRes = await app.inject({
      method: 'POST',
      url: '/v1/reference-photos',
      headers: {
        authorization: `Bearer ${operator.token}`,
        'content-type': `multipart/form-data; boundary=${baseForm.boundary}`,
      },
      payload: baseForm.payload,
    });
    expect(baseRes.statusCode).toBe(201);
    const basePhoto = baseRes.json() as { id: string; photoRole: string };
    expect(basePhoto.photoRole).toBe('PRODUCT_BASE');

    // Upload PATTERN_SWATCH photo
    const swatchForm = makeMultipart(
      {
        blankFamilyKey: 'fam-camo-009',
        category: 't-shirt',
        view: 'front',
        photoRole: 'PATTERN_SWATCH',
        colorSlug: 'woodland-camo',
        textilePattern: 'PATTERNED',
        patternSubtype: 'ALLOVER_REPEAT',
        label: 'Woodland Camo Swatch',
      },
      swatchBytes,
      'camo-swatch.png',
    );
    const swatchRes = await app.inject({
      method: 'POST',
      url: '/v1/reference-photos',
      headers: {
        authorization: `Bearer ${operator.token}`,
        'content-type': `multipart/form-data; boundary=${swatchForm.boundary}`,
      },
      payload: swatchForm.payload,
    });
    expect(swatchRes.statusCode).toBe(201);
    const swatchPhoto = swatchRes.json() as { id: string; colorSlug: string; photoRole: string };
    expect(swatchPhoto.photoRole).toBe('PATTERN_SWATCH');
    expect(swatchPhoto.colorSlug).toBe('woodland-camo');

    // Filter by photoRole & colorSlug
    const filteredRes = await app.inject({
      method: 'GET',
      url: '/v1/reference-photos?blankFamilyKey=fam-camo-009&photoRole=PATTERN_SWATCH&colorSlug=woodland-camo',
      headers: { authorization: `Bearer ${viewer.token}` },
    });
    expect(filteredRes.statusCode).toBe(200);
    expect((filteredRes.json() as { items: Array<{ id: string }> }).items.map((p) => p.id)).toEqual([
      swatchPhoto.id,
    ]);

    // Viewer RBAC on synthesize -> 403
    const synthPayload = {
      blankFamilyKey: 'fam-camo-009',
      category: 't-shirt',
      view: 'front',
      baseReferencePhotoId: basePhoto.id,
      swatchReferencePhotoId: swatchPhoto.id,
      colorSlug: 'woodland-camo',
      colorName: 'Woodland Camo',
      textilePattern: 'PATTERNED',
      patternSubtype: 'ALLOVER_REPEAT',
    };
    const viewerSynthRes = await app.inject({
      method: 'POST',
      url: '/v1/reference-photos/synthesize',
      headers: { authorization: `Bearer ${viewer.token}` },
      payload: synthPayload,
    });
    expect(viewerSynthRes.statusCode).toBe(403);

    // Operator synthesize -> 201, replay -> 200, conflict -> 409
    const synth1 = await app.inject({
      method: 'POST',
      url: '/v1/reference-photos/synthesize',
      headers: {
        authorization: `Bearer ${operator.token}`,
        'idempotency-key': 'synth-idem-1',
      },
      payload: synthPayload,
    });
    expect(synth1.statusCode).toBe(201);
    const synthBody1 = synth1.json() as {
      photo: { id: string; photoRole: string; colorSlug: string };
      engine: string;
      replayed: boolean;
    };
    expect(synthBody1.photo.photoRole).toBe('COLORWAY_EXACT');
    expect(synthBody1.photo.colorSlug).toBe('woodland-camo');
    expect(synthBody1.engine).toBe('GEMINI_MOCK');
    expect(synthBody1.replayed).toBe(false);

    const synthReplay = await app.inject({
      method: 'POST',
      url: '/v1/reference-photos/synthesize',
      headers: {
        authorization: `Bearer ${operator.token}`,
        'idempotency-key': 'synth-idem-1',
      },
      payload: synthPayload,
    });
    expect(synthReplay.statusCode).toBe(200);
    expect((synthReplay.json() as { photo: { id: string }; replayed: boolean }).replayed).toBe(
      true,
    );

    const synthConflict = await app.inject({
      method: 'POST',
      url: '/v1/reference-photos/synthesize',
      headers: {
        authorization: `Bearer ${operator.token}`,
        'idempotency-key': 'synth-idem-1',
      },
      payload: { ...synthPayload, colorName: 'Desert Camo' },
    });
    expect(synthConflict.statusCode).toBe(409);
  });

  it('validates visualCalibration bounds, renders synthetic guide previews, and falls back gracefully if target photo was deleted (Spec 010)', async () => {
    const app = buildServer({ auth: { allowMockKey: true } });
    const viewer = await issueMockInternalJwt({ roles: ['viewer'], sub: 'viewer-1' });
    const operator = await issueMockInternalJwt({ roles: ['operator'], sub: 'op-1' });

    const artPng = await sharp({
      create: {
        width: 3600,
        height: 4800,
        channels: 4,
        background: { r: 225, g: 29, b: 72, alpha: 0.9 },
      },
    })
      .png()
      .toBuffer();
    const artMulti = buildMultipartBody(
      { title: 'Spec 010 Framed Art' },
      { name: 'file', filename: 'art.png', contentType: 'image/png', bytes: artPng },
    );
    const artRes = await app.inject({
      method: 'POST',
      url: '/v1/artwork-packages',
      headers: {
        authorization: `Bearer ${operator.token}`,
        'content-type': artMulti.contentType,
      },
      payload: artMulti.body,
    });
    expect(artRes.statusCode).toBe(201);
    const artDto = artRes.json() as ArtworkPackageDto;
    expect(artDto.hardBorderNearEdgeWarning).toBe(true);

    const blankPhoto = await sharp({
      create: { width: 800, height: 800, channels: 3, background: { r: 210, g: 215, b: 220 } },
    })
      .png()
      .toBuffer();
    const photoMulti = buildMultipartBody(
      { blankFamilyKey: 'fam-010-vis', category: 'hoodie', view: 'front', label: 'Hoodie Front' },
      { name: 'file', filename: 'hoodie.png', contentType: 'image/png', bytes: blankPhoto },
    );
    const photoRes = await app.inject({
      method: 'POST',
      url: '/v1/reference-photos',
      headers: {
        authorization: `Bearer ${operator.token}`,
        'content-type': photoMulti.contentType,
      },
      payload: photoMulti.body,
    });
    expect(photoRes.statusCode).toBe(201);
    const photoDto = photoRes.json() as ProductReferencePhotoDto;

    // 1. Out-of-bounds visualCalibration -> 400 INVALID_VISUAL_CALIBRATION
    const invalidRes = await app.inject({
      method: 'POST',
      url: '/v1/mockups/guided-preview',
      headers: { authorization: `Bearer ${operator.token}` },
      payload: {
        category: 'hoodie',
        view: 'front',
        placement: 'default',
        artworkPackageId: artDto.id,
        referencePhotoIds: [photoDto.id],
        specProvenance: 'VISUAL_CALIBRATED',
        visualCalibration: {
          referencePhotoId: photoDto.id,
          region: {
            xNorm: 0.8,
            yNorm: 0.2,
            widthNorm: 0.4,
            heightNorm: 0.3,
            anchorMode: 'TOP_CENTER',
          },
          updatedAt: '2026-12-17T00:00:00.000Z',
        },
      },
    });
    expect(invalidRes.statusCode).toBe(400);
    expect((invalidRes.json() as { code: string }).code).toBe('INVALID_VISUAL_CALIBRATION');

    // 2. Valid visualCalibration with no printSpecIds -> 200 with usedSyntheticGuide: true & original photo intact
    const validRes = await app.inject({
      method: 'POST',
      url: '/v1/mockups/guided-preview',
      headers: { authorization: `Bearer ${operator.token}` },
      payload: {
        category: 'hoodie',
        view: 'front',
        placement: 'default',
        artworkPackageId: artDto.id,
        referencePhotoIds: [photoDto.id],
        printSpecIds: [],
        specProvenance: 'VISUAL_CALIBRATED',
        visualCalibration: {
          referencePhotoId: photoDto.id,
          region: {
            xNorm: 0.28,
            yNorm: 0.22,
            widthNorm: 0.44,
            heightNorm: 0.42,
            anchorMode: 'TOP_CENTER',
          },
          exclusionZones: [
            { kind: 'POCKET', xNorm: 0.25, yNorm: 0.72, widthNorm: 0.5, heightNorm: 0.2 },
          ],
          updatedAt: '2026-12-17T00:00:00.000Z',
        },
      },
    });
    expect(validRes.statusCode).toBe(200);
    const validBody = validRes.json() as GenerateGuidedMockupPreviewResponseDto;
    expect(validBody.usedSyntheticGuide).toBe(true);
    expect(validBody.printGuideCount).toBe(1);
    expect(validBody.engine).toBe('GEMINI_MOCK');

    const storedPhotoRes = await app.inject({
      method: 'GET',
      url: `/v1/reference-photos/${photoDto.id}/image`,
      headers: { authorization: `Bearer ${operator.token}` },
    });
    expect(storedPhotoRes.statusCode).toBe(200);

    // 3. Deleted visualCalibration.referencePhotoId falls back gracefully to primary photo
    const fallbackRes = await app.inject({
      method: 'POST',
      url: '/v1/mockups/guided-preview',
      headers: { authorization: `Bearer ${operator.token}` },
      payload: {
        category: 'hoodie',
        view: 'front',
        placement: 'default',
        artworkPackageId: artDto.id,
        referencePhotoIds: [photoDto.id],
        printSpecIds: [],
        visualCalibration: {
          referencePhotoId: 'deleted-photo-id',
          region: {
            xNorm: 0.3,
            yNorm: 0.25,
            widthNorm: 0.4,
            heightNorm: 0.4,
            anchorMode: 'CENTER',
          },
          updatedAt: '2026-12-17T00:00:00.000Z',
        },
      },
    });
    expect(fallbackRes.statusCode).toBe(200);
    expect((fallbackRes.json() as GenerateGuidedMockupPreviewResponseDto).usedSyntheticGuide).toBe(
      true,
    );

    // 4. Adversarial checks: viewer RBAC -> 403 on guided-preview; out-of-bounds visualCalibration -> 400 on /v1/mockup-jobs
    const viewerGuidedRes = await app.inject({
      method: 'POST',
      url: '/v1/mockups/guided-preview',
      headers: { authorization: `Bearer ${viewer.token}` },
      payload: {
        category: 'hoodie',
        view: 'front',
        placement: 'default',
        artworkPackageId: artDto.id,
        referencePhotoIds: [photoDto.id],
      },
    });
    expect(viewerGuidedRes.statusCode).toBe(403);

    const invalidJobRes = await app.inject({
      method: 'POST',
      url: '/v1/mockup-jobs',
      headers: { authorization: `Bearer ${operator.token}` },
      payload: {
        targetType: 'OFFER',
        targetId: 'offer-010-adv',
        category: 'hoodie',
        artworkPackageId: artDto.id,
        printProfileId: 'hoodie-front',
        placement: 'default',
        colors: [{ colorHex: '#1F2429' }],
        visualCalibration: {
          referencePhotoId: photoDto.id,
          region: {
            xNorm: 0.9,
            yNorm: 0.2,
            widthNorm: 0.3,
            heightNorm: 0.4,
            anchorMode: 'CENTER',
          },
          updatedAt: '2026-12-17T00:00:00.000Z',
        },
      },
    });
    expect(invalidJobRes.statusCode).toBe(400);
    expect((invalidJobRes.json() as { code: string }).code).toBe('INVALID_VISUAL_CALIBRATION');
  });

  it('supports sentinel-safe print-spec suggestions (AC-02) and 300 DPI calibration grids with memory guard (AC-03)', async () => {
    const app = buildServer();
    const operator = await issueMockInternalJwt({ sub: 'op-011', roles: ['operator'] });
    const viewer = await issueMockInternalJwt({ sub: 'viewer-011', roles: ['viewer'] });

    const guidePngA = await sharp({
      create: {
        width: 3600,
        height: 4800,
        channels: 4,
        background: { r: 255, g: 255, b: 255, alpha: 0 },
      },
    })
      .withMetadata({ density: 300 })
      .png()
      .toBuffer();

    const guidePngB = await sharp({
      create: {
        width: 3500,
        height: 4700,
        channels: 4,
        background: { r: 245, g: 245, b: 245, alpha: 1 },
      },
    })
      .withMetadata({ density: 300 })
      .png()
      .toBuffer();

    const bcMp = buildMultipartBody(
      {
        category: 't-shirt',
        placement: 'default',
        manufacturer: 'Bella+Canvas',
        manufacturerSku: '3001',
        catalogUid: 'apparel_product_bc3001',
        blankFamilyKey: 'bella-canvas-3001',
      },
      { name: 'file', filename: 'bc3001.png', contentType: 'image/png', bytes: guidePngA },
    );
    const bcParseRes = await app.inject({
      method: 'POST',
      url: '/v1/print-specs/parse',
      headers: {
        authorization: `Bearer ${operator.token}`,
        'content-type': bcMp.contentType,
      },
      payload: bcMp.body,
    });
    expect(bcParseRes.statusCode).toBe(201);
    const bcSpec = bcParseRes.json() as PrintSpecDocumentDto;
    expect(bcSpec.manufacturer).toBe('Bella+Canvas');
    expect(bcSpec.manufacturerSku).toBe('3001');

    const unbrandedMp = buildMultipartBody(
      {
        category: 't-shirt',
        placement: 'default',
        manufacturer: 'none',
        manufacturerSku: 'none',
        blankFamilyKey: 'generic-tee',
      },
      { name: 'file', filename: 'generic.png', contentType: 'image/png', bytes: guidePngB },
    );
    const unbrandedParseRes = await app.inject({
      method: 'POST',
      url: '/v1/print-specs/parse',
      headers: {
        authorization: `Bearer ${operator.token}`,
        'content-type': unbrandedMp.contentType,
      },
      payload: unbrandedMp.body,
    });
    expect(unbrandedParseRes.statusCode).toBe(201);

    // Exact manufacturer & SKU suggestion as viewer
    const suggestBcRes = await app.inject({
      method: 'GET',
      url: '/v1/print-specs/suggestions?category=t-shirt&manufacturer=Bella%2BCanvas&manufacturerSku=3001',
      headers: { authorization: `Bearer ${viewer.token}` },
    });
    expect(suggestBcRes.statusCode).toBe(200);
    const bcSuggestions = suggestBcRes.json() as PrintSpecSuggestionsResponseDto;
    expect(bcSuggestions.items.length).toBeGreaterThanOrEqual(1);
    expect(bcSuggestions.items[0]?.spec.id).toBe(bcSpec.id);
    expect(bcSuggestions.items[0]?.matchConfidence).toBe('EXACT_MANUFACTURER_SKU');

    // Sentinel query ("manufacturer=none") must NEVER match as EXACT_MANUFACTURER_SKU
    const suggestSentinelRes = await app.inject({
      method: 'GET',
      url: '/v1/print-specs/suggestions?category=t-shirt&manufacturer=none&manufacturerSku=none',
      headers: { authorization: `Bearer ${viewer.token}` },
    });
    expect(suggestSentinelRes.statusCode).toBe(200);
    const sentinelItems = (suggestSentinelRes.json() as PrintSpecSuggestionsResponseDto).items;
    expect(sentinelItems.some((s) => s.matchConfidence === 'EXACT_MANUFACTURER_SKU')).toBe(false);

    // Viewer RBAC on calibration grid generation -> 403
    const viewerGridRes = await app.inject({
      method: 'POST',
      url: '/v1/print-specs/calibration-grid',
      headers: { authorization: `Bearer ${viewer.token}` },
      payload: { widthInches: 12, heightInches: 16, minDpi: 300, requireAlpha: true },
    });
    expect(viewerGridRes.statusCode).toBe(403);

    // Memory guardrail: 40x40 @ 300 DPI = 12000x12000 -> 422 CALIBRATION_GRID_TOO_LARGE
    const tooLargeRes = await app.inject({
      method: 'POST',
      url: '/v1/print-specs/calibration-grid',
      headers: { authorization: `Bearer ${operator.token}` },
      payload: { widthInches: 40, heightInches: 40, minDpi: 300, requireAlpha: true },
    });
    expect(tooLargeRes.statusCode).toBe(422);
    expect((tooLargeRes.json() as { code: string }).code).toBe('CALIBRATION_GRID_TOO_LARGE');

    // Valid 12x16 @ 300 DPI calibration grid + deterministic hash deduplication + image download
    const gridReq = {
      widthInches: 12,
      heightInches: 16,
      minDpi: 300,
      requireAlpha: true,
      label: 'Bella+Canvas 3001 Front',
    };
    const gridRes = await app.inject({
      method: 'POST',
      url: '/v1/print-specs/calibration-grid',
      headers: { authorization: `Bearer ${operator.token}` },
      payload: gridReq,
    });
    expect(gridRes.statusCode).toBe(200);
    const gridDto = gridRes.json() as CalibrationGridResponseDto;
    expect(gridDto.widthPx).toBe(3600);
    expect(gridDto.heightPx).toBe(4800);
    expect(gridDto.dpi).toBe(300);
    expect(gridDto.requireAlpha).toBe(true);

    const gridResReplay = await app.inject({
      method: 'POST',
      url: '/v1/print-specs/calibration-grid',
      headers: { authorization: `Bearer ${operator.token}` },
      payload: gridReq,
    });
    expect(gridResReplay.statusCode).toBe(200);
    expect((gridResReplay.json() as CalibrationGridResponseDto).contentHash).toBe(
      gridDto.contentHash,
    );

    const imageRes = await app.inject({
      method: 'GET',
      url: gridDto.imageUrl,
      headers: { authorization: `Bearer ${viewer.token}` },
    });
    expect(imageRes.statusCode).toBe(200);
    expect(imageRes.headers['content-type']).toBe('image/png');
    const imgMeta = await sharp(imageRes.rawPayload).metadata();
    expect(imgMeta.width).toBe(3600);
    expect(imgMeta.height).toBe(4800);
    expect(imgMeta.hasAlpha).toBe(true);

    const missingImgRes = await app.inject({
      method: 'GET',
      url: `/v1/print-specs/calibration-grid/${'0'.repeat(64)}/image`,
      headers: { authorization: `Bearer ${viewer.token}` },
    });
    expect(missingImgRes.statusCode).toBe(404);

    // Adversarial edge cases: path traversal and non-hex hashes must return 404 safely
    const traversalImgRes = await app.inject({
      method: 'GET',
      url: '/v1/print-specs/calibration-grid/..%2Fetc%2Fpasswd/image',
      headers: { authorization: `Bearer ${viewer.token}` },
    });
    expect(traversalImgRes.statusCode).toBe(404);
    expect((traversalImgRes.json() as { code: string }).code).toBe('CALIBRATION_GRID_NOT_FOUND');

    const malformedImgRes = await app.inject({
      method: 'GET',
      url: '/v1/print-specs/calibration-grid/not-a-hex-hash/image',
      headers: { authorization: `Bearer ${viewer.token}` },
    });
    expect(malformedImgRes.statusCode).toBe(404);
    expect((malformedImgRes.json() as { code: string }).code).toBe('CALIBRATION_GRID_NOT_FOUND');
  });
});
