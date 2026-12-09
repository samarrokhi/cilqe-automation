import type { StudioBlankBaseDto } from '@cilqe/generated-types';
import sharp from 'sharp';
import { describe, expect, it, vi } from 'vitest';
import { UploadStudioBlankBaseUseCase } from '../../../application/use-cases/upload-studio-blank-base.use-case.js';
import { resolveStudioBlankBase } from '../../../domain/entities/studio-blank-base.js';
import type { AiMockupGeneratorPort } from '../../../domain/ports/ai-mockup-generator.port.js';
import { createCreativeStudioActivities } from '../../../interfaces/temporal/creative-render.activities.js';
import {
  InMemoryArtworkPackageRepository,
  InMemoryMockupRepository,
  InMemoryStudioBlankBaseRepository,
} from '../../persistence/in-memory-creative.repositories.js';
import { GeminiMockupAdapter } from '../gemini/gemini-mockup.adapter.js';
import { SharpBlankCalibratorAdapter } from '../imaging/sharp-blank-calibrator.adapter.js';
import { SharpImageProcessorAdapter } from '../imaging/sharp-image-processor.adapter.js';
import { SharpMockupCompositorAdapter } from '../imaging/sharp-mockup-compositor.adapter.js';
import { SharpPdfPrintSpecExtractorAdapter } from '../imaging/sharp-pdf-print-spec-extractor.adapter.js';
import { InMemoryObjectStorageAdapter } from '../storage/in-memory-object-storage.adapter.js';

async function buildSampleBlankAndArt(): Promise<{ blankPng: Buffer; artPng: Buffer }> {
  const torsoSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="1000" viewBox="0 0 1000 1000">
    <rect width="1000" height="1000" fill="#ffffff"/>
    <path d="M310,160 L430,130 Q500,190 570,130 L690,160 L840,290 L750,400 L690,350 L690,900 L310,900 L310,350 L250,400 L160,290 Z" fill="#8d9089"/>
  </svg>`;
  const artSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="800" viewBox="0 0 600 800">
    <rect x="40" y="40" width="520" height="720" rx="24" fill="#0f172a"/>
    <circle cx="300" cy="340" r="140" fill="#38bdf8"/>
  </svg>`;
  const [blankPng, artPng] = await Promise.all([
    sharp(Buffer.from(torsoSvg)).png().toBuffer(),
    sharp(Buffer.from(artSvg)).png().toBuffer(),
  ]);
  return { blankPng, artPng };
}

async function meanSampleLuminance(webpBytes: Uint8Array): Promise<number> {
  // Sample lower torso solidly inside garment below printZone on 1200x1200 canvas
  const raw = await sharp(Buffer.from(webpBytes))
    .extract({ left: 420, top: 880, width: 360, height: 140 })
    .toColorspace('b-w')
    .raw()
    .toBuffer();
  let sum = 0;
  for (let i = 0; i < raw.length; i++) sum += raw[i]!;
  return sum / Math.max(1, raw.length);
}

describe('creative-studio Imaging & Gemini Adapters', () => {
  it('renders photoreal RECOLOR, NONE pattern, LRU cache invalidation, and SVG fallback', async () => {
    const { blankPng, artPng } = await buildSampleBlankAndArt();
    const storage = new InMemoryObjectStorageAdapter();
    const repo = new InMemoryStudioBlankBaseRepository();
    const calibrator = new SharpBlankCalibratorAdapter();
    const uploadBase = new UploadStudioBlankBaseUseCase(repo, calibrator, storage);

    const uploaded = await uploadBase.execute({
      fileBytes: blankPng,
      category: 't-shirt',
      view: 'front',
      title: 'Classic Tee Heather',
      blankFamilyKey: 'fam-tee',
      textilePattern: 'HEATHER',
      tintMode: 'RECOLOR',
      createdBy: 'op-1',
    });
    expect(uploaded.ok).toBe(true);
    if (!uploaded.ok) return;

    const baseDto = uploaded.value.blankBase;
    const compositor = new SharpMockupCompositorAdapter(storage);

    const lightRender = await compositor.renderStudioComposite({
      studioBase: baseDto,
      colorHex: '#F4F3EF',
      textilePattern: 'HEATHER',
      artworkBytes: artPng,
      xOffsetPx: 0,
      yOffsetPx: 0,
      scale: 1,
    });
    const darkRender = await compositor.renderStudioComposite({
      studioBase: baseDto,
      colorHex: '#25282A',
      textilePattern: 'HEATHER',
      artworkBytes: artPng,
      xOffsetPx: 0,
      yOffsetPx: 0,
      scale: 1,
    });

    expect(lightRender.widthPx).toBe(1200);
    expect(lightRender.heightPx).toBe(1200);
    expect(darkRender.widthPx).toBe(1200);
    expect(lightRender.contentHash).not.toBe(darkRender.contentHash);

    const [lightLum, darkLum] = await Promise.all([
      meanSampleLuminance(lightRender.bytes),
      meanSampleLuminance(darkRender.bytes),
    ]);
    expect(lightLum).toBeGreaterThan(darkLum + 100);

    // tintMode: NONE preserves original garment pixels regardless of colorHex
    const noneBase: StudioBlankBaseDto = {
      ...baseDto,
      id: `${baseDto.id}-none`,
      tintMode: 'NONE',
      textilePattern: 'PATTERNED',
      colorSlug: 'camo',
    };
    const noneA = await compositor.renderStudioComposite({
      studioBase: noneBase,
      colorHex: '#FF0000',
      textilePattern: 'PATTERNED',
      artworkBytes: artPng,
      xOffsetPx: 0,
      yOffsetPx: 0,
      scale: 1,
    });
    const noneB = await compositor.renderStudioComposite({
      studioBase: noneBase,
      colorHex: '#0000FF',
      textilePattern: 'PATTERNED',
      artworkBytes: artPng,
      xOffsetPx: 0,
      yOffsetPx: 0,
      scale: 1,
    });
    // Print shading is identical too because base pixels weren't tinted differently
    expect(noneA.contentHash).toBe(noneB.contentHash);

    // Updating calibrationVersion + printZone changes render output (no stale cache)
    const recalibrated: StudioBlankBaseDto = {
      ...baseDto,
      calibrationVersion: (baseDto.calibrationVersion ?? 1) + 1,
      printZone: { ...baseDto.printZone, yPx: baseDto.printZone.yPx + 35 },
    };
    const shiftedRender = await compositor.renderStudioComposite({
      studioBase: recalibrated,
      colorHex: '#25282A',
      textilePattern: 'HEATHER',
      artworkBytes: artPng,
      xOffsetPx: 0,
      yOffsetPx: 0,
      scale: 1,
    });
    expect(shiftedRender.contentHash).not.toBe(darkRender.contentHash);

    // Tier 3 SVG fallback renders 1200x1200 WebP cleanly
    const svgBase = resolveStudioBlankBase('t-shirt', 'front');
    const svgRender = await compositor.renderStudioComposite({
      studioBase: svgBase,
      colorHex: '#25282A',
      artworkBytes: artPng,
      xOffsetPx: 0,
      yOffsetPx: 0,
      scale: 1,
    });
    expect(svgRender.widthPx).toBe(1200);
    expect(svgRender.heightPx).toBe(1200);
  });

  it('supports dual-reference GeminiMockupAdapter in mock mode and wires original artwork in Temporal activities', async () => {
    const { artPng } = await buildSampleBlankAndArt();
    const svgBase = resolveStudioBlankBase('t-shirt', 'front');
    const compositor = new SharpMockupCompositorAdapter();
    const composite = await compositor.renderStudioComposite({
      studioBase: svgBase,
      colorHex: '#8D9089',
      artworkBytes: artPng,
      xOffsetPx: 0,
      yOffsetPx: 0,
      scale: 1,
    });

    const gemini = new GeminiMockupAdapter({ mode: 'mock' });
    const mockAi = await gemini.generateLifestyleScene({
      category: 't-shirt',
      colorHex: '#8D9089',
      colorName: 'Heather Grey',
      textilePattern: 'HEATHER',
      view: 'front',
      scenePreset: 'urban-streetwear',
      studioCompositeBytes: composite.bytes,
      artworkBytes: artPng,
      artworkMimeType: 'image/png',
    });
    expect(mockAi.widthPx).toBe(1200);
    expect(mockAi.heightPx).toBe(1200);
    expect(mockAi.mimeType).toBe('image/webp');

    // Verify Temporal activity fetches and passes both studioCompositeBytes and artworkBytes
    const artworkRepo = new InMemoryArtworkPackageRepository();
    const mockupRepo = new InMemoryMockupRepository();
    const storage = new InMemoryObjectStorageAdapter();
    await storage.putObjectIfAbsent({
      key: 'artwork/hash-1.png',
      body: artPng,
      contentType: 'image/png',
    });
    await artworkRepo.save(
      {
        id: 'art-1',
        title: 'Test Art',
        contentHash: 'hash-1',
        storageKey: 'artwork/hash-1.png',
        thumbnailKey: 'artwork/hash-1.thumb.webp',
        mimeType: 'image/png',
        widthPx: 600,
        heightPx: 800,
        hasAlpha: true,
        colorSpace: 'srgb',
        fileSizeBytes: artPng.byteLength,
        compatibleProfileIds: ['t-shirt-front'],
        preflightChecks: [],
        uploadedBy: 'op-1',
        createdAt: new Date().toISOString(),
      },
      { idempotencyKey: null, requestHash: null },
    );

    const spyAi: AiMockupGeneratorPort = {
      generateLifestyleScene: vi.fn(async (inp) => gemini.generateLifestyleScene(inp)),
      generateGuidedMockup: vi.fn(async (inp) => gemini.generateGuidedMockup(inp)),
    };
    const activities = createCreativeStudioActivities({
      artworkRepository: artworkRepo,
      mockupRepository: mockupRepo,
      objectStorage: storage,
      compositor,
      aiGenerator: spyAi,
    });

    const studioOut = await activities.renderStudioComposite({
      jobId: 'job-1',
      targetType: 'OFFER',
      targetId: 'offer-1',
      category: 't-shirt',
      artworkPackageId: 'art-1',
      printProfileId: 't-shirt-front',
      placement: 'default',
      colorHex: '#8D9089',
      colorName: 'Heather Grey',
      textilePattern: 'HEATHER',
      view: 'front',
      xOffsetPx: 0,
      yOffsetPx: 0,
      scale: 1,
    });

    await activities.generateAiLifestyleScene({
      jobId: 'job-1',
      targetType: 'OFFER',
      targetId: 'offer-1',
      category: 't-shirt',
      artworkPackageId: 'art-1',
      referenceMockupAssetId: studioOut.mockupAssetId,
      colorHex: '#8D9089',
      colorName: 'Heather Grey',
      textilePattern: 'HEATHER',
      view: 'front',
      scenePreset: 'minimal-studio-model',
    });

    expect(spyAi.generateLifestyleScene).toHaveBeenCalledWith(
      expect.objectContaining({
        colorName: 'Heather Grey',
        textilePattern: 'HEATHER',
        artworkMimeType: 'image/png',
        artworkBytes: expect.any(Uint8Array),
        studioCompositeBytes: expect.any(Uint8Array),
      }),
    );
  });

  it('extracts print dimensions and placements from PDF MediaBox/text and 300 DPI PNG guides', async () => {
    const extractor = new SharpPdfPrintSpecExtractorAdapter();
    const minimalPdf = Buffer.from(
      `%PDF-1.4\n1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0.0 0.0 864.0 1152.0] >> endobj\n% Front Back Maximum print area: 12 x 16 inches\n%%EOF\n`,
      'latin1',
    );

    const parsedPdf = await extractor.parsePrintSpec({
      bytes: minimalPdf,
      filename: 'gelato-tee-guide.pdf',
      declaredMimeType: 'application/pdf',
    });

    expect(parsedPdf.sourceMimeType).toBe('application/pdf');
    expect(parsedPdf.pageCount).toBe(1);
    expect(parsedPdf.detectedAreas.map((a) => a.placement)).toEqual(['default', 'back']);
    expect(parsedPdf.detectedAreas[0]?.widthInches).toBe(12);
    expect(parsedPdf.detectedAreas[0]?.heightInches).toBe(16);
    expect(parsedPdf.detectedAreas[0]?.requiredWidthPx).toBe(3600);
    expect(parsedPdf.detectedAreas[0]?.requiredHeightPx).toBe(4800);
    expect(parsedPdf.previewPngBytes.byteLength).toBeGreaterThan(200);

    const pngMeta = await sharp(Buffer.from(parsedPdf.previewPngBytes)).metadata();
    expect(pngMeta.format).toBe('png');

    const guidePng = await sharp({
      create: { width: 3600, height: 4800, channels: 4, background: { r: 255, g: 255, b: 255, alpha: 0 } },
    })
      .withMetadata({ density: 300 })
      .png()
      .toBuffer();

    const parsedPng = await extractor.parsePrintSpec({
      bytes: guidePng,
      filename: 'sleeve-guide.png',
      declaredMimeType: 'image/png',
      placementHint: 'sleeve_left',
    });
    expect(parsedPng.detectedAreas[0]?.placement).toBe('sleeve_left');
    expect(parsedPng.detectedAreas[0]?.widthInches).toBe(12);
    expect(parsedPng.detectedAreas[0]?.heightInches).toBe(16);
  });

  it('accepts non-white product reference photos and generates guided mockups offline in mock mode (Spec 008)', async () => {
    const processor = new SharpImageProcessorAdapter();
    const darkLifestylePhoto = await sharp({
      create: {
        width: 800,
        height: 800,
        channels: 3,
        background: { r: 30, g: 41, b: 59 },
      },
    })
      .jpeg()
      .toBuffer();

    const inspected = await processor.inspectReferencePhoto(darkLifestylePhoto, 'image/jpeg');
    expect(inspected.widthPx).toBe(800);
    expect(inspected.heightPx).toBe(800);
    expect(inspected.mimeType).toBe('image/jpeg');

    const { artPng } = await buildSampleBlankAndArt();
    const gemini = new GeminiMockupAdapter({ mode: 'mock' });
    const rendered = await gemini.generateGuidedMockup({
      category: 't-shirt',
      view: 'front',
      placement: 'default',
      artworkBytes: artPng,
      artworkMimeType: 'image/png',
      referencePhotos: [
        {
          bytes: inspected.normalizedBytes,
          mimeType: inspected.mimeType,
          view: 'front',
          label: 'Charcoal Model Front',
        },
      ],
      printGuides: [
        {
          bytes: Buffer.from('guide'),
          mimeType: 'application/pdf',
          filename: 'front-guide.pdf',
          summary: 'Front: 12x16 in',
        },
      ],
      widthInches: 12,
      heightInches: 16,
      placementNotes: 'Centered 3 in below collar',
    });

    expect(rendered.widthPx).toBe(1200);
    expect(rendered.heightPx).toBe(1200);
    expect(rendered.mimeType).toBe('image/webp');
    expect(rendered.contentHash.length).toBeGreaterThan(10);
  });

  it('recolors the foreground product pixels in generateGuidedMockup to match colorHex', async () => {
    const adapter = new GeminiMockupAdapter({ mode: 'mock' });
    const { blankPng, artPng } = await buildSampleBlankAndArt();

    const blueResult = await adapter.generateGuidedMockup({
      category: 't-shirt',
      view: 'front',
      placement: 'default',
      colorHex: '#1D4ED8',
      colorName: 'Cobalt Blue',
      referencePhotos: [{ view: 'front', mimeType: 'image/png', label: 'Front blank', bytes: blankPng }],
      printGuides: [],
      artworkBytes: artPng,
      artworkMimeType: 'image/png',
    });

    const redResult = await adapter.generateGuidedMockup({
      category: 't-shirt',
      view: 'front',
      placement: 'default',
      colorHex: '#DC2626',
      colorName: 'Crimson Red',
      referencePhotos: [{ view: 'front', mimeType: 'image/png', label: 'Front blank', bytes: blankPng }],
      printGuides: [],
      artworkBytes: artPng,
      artworkMimeType: 'image/png',
    });

    const blueStats = await sharp(blueResult.bytes).stats();
    const redStats = await sharp(redResult.bytes).stats();

    expect(blueStats.channels[2]!.mean).toBeGreaterThan(blueStats.channels[0]!.mean);
    expect(redStats.channels[0]!.mean).toBeGreaterThan(redStats.channels[2]!.mean);
  });

  it('prevents rim halos, smooths de-heathered SOLID tees, keeps black ink neutral, and fits PrintProfile aspect ratio', async () => {
    // Build a synthetic 1200x1200 heather-noisy torso blank on pure white background with collar shading
    const size = 1200;
    const rawBlank = Buffer.alloc(size * size * 3, 255);
    for (let y = 160; y < 1080; y++) {
      for (let x = 340; x < 860; x++) {
        const i = (y * size + x) * 3;
        const slub = ((Math.floor(x / 4) * 37 + y * 53) % 25) - 12; // +/-12 horizontal heather slub
        const fold = Math.round(3 * Math.sin(y / 60));
        const lum = Math.max(80, Math.min(200, 145 + slub + fold));
        rawBlank[i] = lum;
        rawBlank[i + 1] = lum;
        rawBlank[i + 2] = lum;
      }
    }
    const blankPng = await sharp(rawBlank, { raw: { width: size, height: size, channels: 3 } })
      .png()
      .toBuffer();

    const blackBoxArt = await sharp({
      create: { width: 600, height: 800, channels: 4, background: { r: 8, g: 8, b: 8, alpha: 1 } },
    })
      .png()
      .toBuffer();

    const storage = new InMemoryObjectStorageAdapter();
    const repo = new InMemoryStudioBlankBaseRepository();
    const calibrator = new SharpBlankCalibratorAdapter();
    const uploadBase = new UploadStudioBlankBaseUseCase(repo, calibrator, storage);

    const uploaded = await uploadBase.execute({
      fileBytes: blankPng,
      category: 't-shirt',
      view: 'front',
      title: 'Noisy Heather Tee',
      blankFamilyKey: 'fam-quality',
      textilePattern: 'HEATHER',
      tintMode: 'RECOLOR',
      createdBy: 'op-1',
    });
    expect(uploaded.ok).toBe(true);
    if (!uploaded.ok) return;

    const compositor = new SharpMockupCompositorAdapter(storage);
    const [greenSolid, greenHeather, navySolid, landscapeRender] = await Promise.all([
      compositor.renderStudioComposite({
        studioBase: uploaded.value.blankBase,
        colorHex: '#00A74A',
        textilePattern: 'SOLID',
        artworkBytes: blackBoxArt,
        xOffsetPx: 0,
        yOffsetPx: 0,
        scale: 1,
      }),
      compositor.renderStudioComposite({
        studioBase: uploaded.value.blankBase,
        colorHex: '#00A74A',
        textilePattern: 'HEATHER',
        artworkBytes: blackBoxArt,
        xOffsetPx: 0,
        yOffsetPx: 0,
        scale: 1,
      }),
      compositor.renderStudioComposite({
        studioBase: uploaded.value.blankBase,
        colorHex: '#263147',
        textilePattern: 'SOLID',
        artworkBytes: blackBoxArt,
        xOffsetPx: 0,
        yOffsetPx: 0,
        scale: 1,
      }),
      compositor.renderStudioComposite({
        studioBase: uploaded.value.blankBase,
        colorHex: '#263147',
        textilePattern: 'SOLID',
        artworkBytes: blackBoxArt,
        xOffsetPx: 0,
        yOffsetPx: 0,
        scale: 1,
        widthInches: 10,
        heightInches: 6,
      }),
    ]);

    // 1. Zero rim halo on saturated green (#00A74A): +3px vs +12px inside x=340 edge at y=900
    const greenRaw = await sharp(greenSolid.bytes).removeAlpha().raw().toBuffer();
    const lumAt = (buf: Buffer, x: number, y: number) => {
      const idx = (y * size + x) * 3;
      return 0.299 * buf[idx]! + 0.587 * buf[idx + 1]! + 0.114 * buf[idx + 2]!;
    };
    expect(Math.abs(lumAt(greenRaw, 343, 900) - lumAt(greenRaw, 352, 900))).toBeLessThanOrEqual(8);

    // 2. Smooth de-heathered SOLID fabric vs HEATHER on torso outside printZone (x=420..780, y=880..1020)
    const chestStd = async (bytes: Uint8Array) => {
      const buf = await sharp(bytes)
        .extract({ left: 420, top: 880, width: 360, height: 140 })
        .grayscale()
        .raw()
        .toBuffer();
      let sum = 0;
      for (let i = 0; i < buf.length; i++) sum += buf[i]!;
      const mean = sum / buf.length;
      let sq = 0;
      for (let i = 0; i < buf.length; i++) sq += (buf[i]! - mean) ** 2;
      return Math.sqrt(sq / buf.length);
    };
    const [greenSolidStd, greenHeatherStd] = await Promise.all([
      chestStd(greenSolid.bytes),
      chestStd(greenHeather.bytes),
    ]);
    expect(greenSolidStd).toBeLessThan(greenHeatherStd * 0.75);

    // 3. Neutral black ink on Navy (#263147): |B - R| <= 4 inside artwork (not blue-tinted)
    const navyRaw = await sharp(navySolid.bytes).removeAlpha().raw().toBuffer();
    const artIdx = (450 * size + 550) * 3;
    expect(Math.abs(navyRaw[artIdx + 2]! - navyRaw[artIdx]!)).toBeLessThanOrEqual(4);

    // 4. Straight vertical artwork edge without jagged >2px jumps or >2px bottom flare
    const edges: number[] = [];
    for (let y = 300; y <= 760; y += 4) {
      for (let x = 370; x < 430; x++) {
        if (lumAt(greenRaw, x, y) < 45) {
          edges.push(x);
          break;
        }
      }
    }
    expect(edges.length).toBeGreaterThan(80);
    expect(Math.max(...edges) - Math.min(...edges)).toBeLessThanOrEqual(2);

    // 5. Landscape 10x6 PrintProfile fits inside upper chest (does not cover lower y=750 belly)
    const landRaw = await sharp(landscapeRender.bytes).removeAlpha().raw().toBuffer();
    expect(lumAt(landRaw, 600, 350)).toBeLessThan(40); // Inside 10x6 print
    expect(lumAt(landRaw, 600, 750)).toBeGreaterThan(45); // Below 10x6 print (fabric, not ink)
  });
});
