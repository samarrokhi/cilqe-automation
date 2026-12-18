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
import { SharpCalibrationGridAdapter } from '../imaging/sharp-calibration-grid.adapter.js';
import { SharpImageProcessorAdapter } from '../imaging/sharp-image-processor.adapter.js';
import { SharpMockupCompositorAdapter } from '../imaging/sharp-mockup-compositor.adapter.js';
import { SharpPdfPrintSpecExtractorAdapter } from '../imaging/sharp-pdf-print-spec-extractor.adapter.js';
import { SharpSyntheticGuideAdapter } from '../imaging/sharp-synthetic-guide.adapter.js';
import {
  computeGuidedTextileMaps,
  extractExteriorWhiteMask,
  renderTiledPatternCanvasLinear,
} from '../imaging/textile-recolor.js';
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
  // Sample lower torso solidly inside garment below printZone on 2000x2000 canvas
  const raw = await sharp(Buffer.from(webpBytes))
    .extract({ left: 700, top: 1460, width: 600, height: 240 })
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

    expect(lightRender.widthPx).toBe(2000);
    expect(lightRender.heightPx).toBe(2000);
    expect(darkRender.widthPx).toBe(2000);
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
      synthesizePatternedBlank: vi.fn(async (inp) => gemini.synthesizePatternedBlank(inp)),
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

    expect(rendered.widthPx).toBe(2000);
    expect(rendered.heightPx).toBe(2000);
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

  it('prevents rim halos, de-heathers SOLID without losing collar seams, synthesizes HEATHER, keeps black ink neutral, and fits PrintProfile aspect ratio', async () => {
    // Build a synthetic 2000x2000 heather-noisy torso blank on pure white background with a crisp dark collar seam
    const size = 2000;
    const rawBlank = Buffer.alloc(size * size * 3, 255);
    for (let y = 260; y < 1800; y++) {
      for (let x = 560; x < 1440; x++) {
        const i = (y * size + x) * 3;
        const slub = ((Math.floor(x / 6) * 37 + Math.floor(y / 2) * 53) % 25) - 12; // +/-12 horizontal heather slub
        const fold = Math.round(5 * Math.sin(y / 95));
        // Crisp 6px dark collar seam / neck-tape band across y=320..326
        const collarSeam = y >= 320 && y <= 326 && x >= 760 && x <= 1240 ? -42 : 0;
        // 45-degree diagonal sleeve-cuff stitch crease across (x=580..680, y=1300..1400)
        const diagSeam =
          y >= 1300 && y <= 1400 && Math.abs(x - (y - 1300 + 580)) <= 2 ? -36 : 0;
        const lum = Math.max(70, Math.min(200, 145 + slub + fold + collarSeam + diagSeam));
        rawBlank[i] = lum;
        rawBlank[i + 1] = lum;
        rawBlank[i + 2] = lum;
      }
    }
    const blankPng = await sharp(rawBlank, { raw: { width: size, height: size, channels: 3 } })
      .png()
      .toBuffer();

    const blackBoxSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="800" viewBox="0 0 600 800">
      <rect width="600" height="800" fill="#080808"/>
      <line x1="100" y1="100" x2="500" y2="700" stroke="#ffffff" stroke-width="2"/>
    </svg>`;
    const blackBoxArt = await sharp(Buffer.from(blackBoxSvg)).png().toBuffer();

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
    const [greenSolid, greenHeather, navySolid, redSolid, landscapeRender] = await Promise.all([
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
        colorHex: '#D20031',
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

    // 1. Zero rim halo on saturated green (#00A74A): +6px vs +20px inside x=560 edge at y=1500
    const greenRaw = await sharp(greenSolid.bytes).removeAlpha().raw().toBuffer();
    const lumAt = (buf: Buffer, x: number, y: number) => {
      const idx = (y * size + x) * 3;
      return 0.299 * buf[idx]! + 0.587 * buf[idx + 1]! + 0.114 * buf[idx + 2]!;
    };
    expect(Math.abs(lumAt(greenRaw, 566, 1500) - lumAt(greenRaw, 580, 1500))).toBeLessThanOrEqual(8);

    // 2. Guided-filter de-heathering eliminates >70% torso variance while retaining collar seam contrast
    const chestStd = async (bytes: Uint8Array) => {
      const buf = await sharp(bytes)
        .extract({ left: 700, top: 1460, width: 600, height: 240 })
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
    expect(greenSolidStd).toBeLessThan(greenHeatherStd * 0.45);

    // Collar seam at y=323 and 45-degree diagonal stitch at (x=630, y=1350) remain visible on SOLID red
    const redRaw = await sharp(redSolid.bytes).removeAlpha().raw().toBuffer();
    expect(lumAt(redRaw, 1000, 300) - lumAt(redRaw, 1000, 323)).toBeGreaterThan(8);
    expect(lumAt(redRaw, 630, 1325) - lumAt(redRaw, 630, 1350)).toBeGreaterThan(6);

    // 3. Neutral black ink on Navy (#263147): |B - R| <= 4 inside artwork (not blue-tinted)
    const navyRaw = await sharp(navySolid.bytes).removeAlpha().raw().toBuffer();
    const artIdx = (750 * size + 900) * 3;
    expect(Math.abs(navyRaw[artIdx + 2]! - navyRaw[artIdx]!)).toBeLessThanOrEqual(4);

    // 4. Straight vertical artwork edge without jagged >1px steps
    const edges: number[] = [];
    for (let y = 500; y <= 1280; y += 8) {
      for (let x = 620; x < 700; x++) {
        if (lumAt(greenRaw, x, y) < 45) {
          edges.push(x);
          break;
        }
      }
    }
    expect(edges.length).toBeGreaterThan(80);
    expect(Math.max(...edges) - Math.min(...edges)).toBeLessThanOrEqual(2);

    // 5. Landscape 10x6 PrintProfile fits inside upper chest (does not cover lower y=1250 belly)
    const landRaw = await sharp(landscapeRender.bytes).removeAlpha().raw().toBuffer();
    expect(lumAt(landRaw, 1000, 580)).toBeLessThan(40); // Inside 10x6 print
    expect(lumAt(landRaw, 1000, 1250)).toBeGreaterThan(45); // Below 10x6 print (fabric, not ink)

    // 6. Legacy 1000x1000 blank (even after PATCH bumping calibrationVersion=2) upscales to 2000x2000 cleanly
    const legacyBaseImg = await sharp({
      create: { width: 1000, height: 1000, channels: 3, background: { r: 255, g: 255, b: 255 } },
    })
      .composite([
        {
          input: await sharp({
            create: { width: 520, height: 760, channels: 3, background: { r: 150, g: 150, b: 150 } },
          })
            .png()
            .toBuffer(),
          left: 240,
          top: 120,
        },
      ])
      .png()
      .toBuffer();
    const legacyMaskImg = await sharp({
      create: { width: 1000, height: 1000, channels: 3, background: { r: 0, g: 0, b: 0 } },
    })
      .composite([
        {
          input: await sharp({
            create: { width: 520, height: 760, channels: 3, background: { r: 255, g: 255, b: 255 } },
          })
            .png()
            .toBuffer(),
          left: 240,
          top: 120,
        },
      ])
      .toColorspace('b-w')
      .png()
      .toBuffer();
    await Promise.all([
      storage.putObjectIfAbsent({ key: 'blanks/legacy/base.png', body: legacyBaseImg, contentType: 'image/png' }),
      storage.putObjectIfAbsent({ key: 'blanks/legacy/mask.png', body: legacyMaskImg, contentType: 'image/png' }),
      storage.putObjectIfAbsent({ key: 'blanks/legacy/disp.png', body: legacyBaseImg, contentType: 'image/png' }),
      storage.putObjectIfAbsent({ key: 'blanks/legacy/light.png', body: legacyBaseImg, contentType: 'image/png' }),
    ]);

    const legacyDto: StudioBlankBaseDto = {
      id: 'legacy-v2-1000',
      category: 't-shirt',
      view: 'front',
      title: 'Legacy 1000px Blank',
      printZone: { xPx: 330, yPx: 230, widthPx: 340, heightPx: 460, rotationDeg: 0 },
      outputSizePx: 1000,
      calibrationVersion: 2,
      textilePattern: 'SOLID',
      tintMode: 'RECOLOR',
      assetPackKeys: {
        baseImageKey: 'blanks/legacy/base.png',
        maskImageKey: 'blanks/legacy/mask.png',
        displacementMapKey: 'blanks/legacy/disp.png',
        lightingMapKey: 'blanks/legacy/light.png',
      },
      geometryCalibration: {
        centerXSlope: 0,
        centerXIntercept: 500,
        widthSlope: 0,
        widthIntercept: 520,
        refWidthPx: 520,
        drapeCurveFactor: 0.02,
        wrinkleScalePx: 1.8,
        inkProfile: 'AUTO',
      },
    };

    const [legacyUpgraded, legacySynthHeather] = await Promise.all([
      compositor.renderStudioComposite({
        studioBase: legacyDto,
        colorHex: '#1D4ED8',
        textilePattern: 'SOLID',
        artworkBytes: blackBoxArt,
        xOffsetPx: 0,
        yOffsetPx: 0,
        scale: 1,
      }),
      compositor.renderStudioComposite({
        studioBase: legacyDto,
        colorHex: '#94A3B8',
        textilePattern: 'HEATHER',
        artworkBytes: blackBoxArt,
        xOffsetPx: 0,
        yOffsetPx: 0,
        scale: 1,
      }),
    ]);

    expect(legacyUpgraded.widthPx).toBe(2000);
    expect(legacyUpgraded.heightPx).toBe(2000);
    expect(legacySynthHeather.widthPx).toBe(2000);

    // 7. SOLID -> HEATHER synthesis produces measurable marled texture vs SOLID
    const [solidLegacyStd, heatherSynthStd] = await Promise.all([
      chestStd(legacyUpgraded.bytes),
      chestStd(legacySynthHeather.bytes),
    ]);
    expect(heatherSynthStd).toBeGreaterThan(solidLegacyStd * 1.5 + 1.0);

    // 8. tintMode === 'NONE' composites cleanly onto #ECEFF3 studio backdrop instead of #FFFFFF
    const noneDto: StudioBlankBaseDto = { ...legacyDto, id: 'legacy-none', tintMode: 'NONE' };
    const noneRender = await compositor.renderStudioComposite({
      studioBase: noneDto,
      colorHex: '#FF0000',
      textilePattern: 'PATTERNED',
      artworkBytes: blackBoxArt,
      xOffsetPx: 0,
      yOffsetPx: 0,
      scale: 1,
    });
    const noneRaw = await sharp(noneRender.bytes).removeAlpha().raw().toBuffer();
    expect(noneRaw[0]).toBeGreaterThanOrEqual(234);
    expect(noneRaw[0]).toBeLessThanOrEqual(238);
    expect(noneRaw[2]).toBeGreaterThanOrEqual(241);
    expect(noneRaw[2]).toBeLessThanOrEqual(245);
  });

  it('preserves native stitch and ribbing detail when rendering SOLID from a SOLID blank', async () => {
    const size = 2000;
    const rawBlank = Buffer.alloc(size * size * 3, 255);
    for (let y = 260; y < 1800; y++) {
      for (let x = 560; x < 1440; x++) {
        const i = (y * size + x) * 3;
        // Clean solid cotton blank with fine 2px stitch line at y=1550
        const stitch = y >= 1549 && y <= 1551 && x >= 700 && x <= 1300 ? -18 : 0;
        const lum = 185 + stitch;
        rawBlank[i] = lum;
        rawBlank[i + 1] = lum;
        rawBlank[i + 2] = lum;
      }
    }
    const solidBlankPng = await sharp(rawBlank, { raw: { width: size, height: size, channels: 3 } })
      .png()
      .toBuffer();
    const { artPng } = await buildSampleBlankAndArt();

    const storage = new InMemoryObjectStorageAdapter();
    const repo = new InMemoryStudioBlankBaseRepository();
    const calibrator = new SharpBlankCalibratorAdapter();
    const uploadBase = new UploadStudioBlankBaseUseCase(repo, calibrator, storage);
    const uploaded = await uploadBase.execute({
      fileBytes: solidBlankPng,
      category: 't-shirt',
      view: 'front',
      title: 'Clean Solid Cotton Tee',
      blankFamilyKey: 'fam-solid',
      textilePattern: 'SOLID',
      tintMode: 'RECOLOR',
      createdBy: 'op-1',
    });
    expect(uploaded.ok).toBe(true);
    if (!uploaded.ok) return;

    const compositor = new SharpMockupCompositorAdapter(storage);
    const rendered = await compositor.renderStudioComposite({
      studioBase: uploaded.value.blankBase,
      colorHex: '#E873A6',
      textilePattern: 'SOLID',
      artworkBytes: artPng,
      xOffsetPx: 0,
      yOffsetPx: 0,
      scale: 1,
    });
    const raw = await sharp(rendered.bytes).removeAlpha().raw().toBuffer();
    const lumAt = (x: number, y: number) => {
      const idx = (y * size + x) * 3;
      return 0.299 * raw[idx]! + 0.587 * raw[idx + 1]! + 0.114 * raw[idx + 2]!;
    };
    // Fine 2px stitch dip (18/185 ~= 10% luminance drop) stays crisp (>12 sRGB dip)
    expect(lumAt(1000, 1530) - lumAt(1000, 1550)).toBeGreaterThan(12);
  });

  it('keeps interior #FFFFFF stripes opaque via extractExteriorWhiteMask and supports tiled swatch warping + borrowed lighting (Spec 009)', async () => {
    const w = 200;
    const h = 200;
    const rgb = Buffer.alloc(w * h * 3, 255);
    // Draw a shirt rectangle [40..160, 40..160] with a dark border and an interior pure-white stripe [60..140, 85..115]
    for (let y = 40; y < 160; y++) {
      for (let x = 40; x < 160; x++) {
        const isWhiteStripe = y >= 85 && y <= 115 && x >= 55 && x <= 145;
        if (!isWhiteStripe) {
          const i = (y * w + x) * 3;
          rgb[i] = 30;
          rgb[i + 1] = 45;
          rgb[i + 2] = 75;
        }
      }
    }

    const mask = extractExteriorWhiteMask(rgb, w, h, 3);
    // Exterior white corner is transparent (0)
    expect(mask[5 * w + 5]).toBe(0);
    // Interior #FFFFFF stripe remains 100% opaque (255)
    expect(mask[100 * w + 100]).toBe(255);

    // Tiled swatch rendering produces non-uniform patterned linear RGB over garment folds
    const lumBuf = new Uint8Array(w * h);
    for (let p = 0; p < w * h; p++) {
      const i = p * 3;
      lumBuf[p] = Math.round(0.299 * rgb[i]! + 0.587 * rgb[i + 1]! + 0.114 * rgb[i + 2]!);
    }
    const maps = await computeGuidedTextileMaps(lumBuf, mask, w, h);
    const swatchRgb = Buffer.alloc(32 * 32 * 3);
    for (let y = 0; y < 32; y++) {
      for (let x = 0; x < 32; x++) {
        const i = (y * 32 + x) * 3;
        const checker = ((x >> 3) + (y >> 3)) % 2 === 0;
        swatchRgb[i] = checker ? 60 : 190;
        swatchRgb[i + 1] = checker ? 110 : 150;
        swatchRgb[i + 2] = checker ? 50 : 90;
      }
    }
    const outLin = new Float32Array(w * h * 3);
    renderTiledPatternCanvasLinear({
      width: w,
      height: h,
      maskAlpha: mask,
      maps,
      medianChestLum: 120,
      swatchRgb,
      swatchW: 32,
      swatchH: 32,
      outLinearRgb: outLin,
    });
    const pA = (100 * w + 70) * 3;
    const pB = (100 * w + 90) * 3;
    const diff =
      Math.abs(outLin[pA]! - outLin[pB]!) +
      Math.abs(outLin[pA + 1]! - outLin[pB + 1]!) +
      Math.abs(outLin[pA + 2]! - outLin[pB + 2]!);
    expect(diff).toBeGreaterThan(0.02);

    // Borrowed lightingSourceBase renders patterned NONE base cleanly without crashing
    const { blankPng, artPng } = await buildSampleBlankAndArt();
    const storage = new InMemoryObjectStorageAdapter();
    const repo = new InMemoryStudioBlankBaseRepository();
    const calibrator = new SharpBlankCalibratorAdapter();
    const uploadBase = new UploadStudioBlankBaseUseCase(repo, calibrator, storage);

    const solidRes = await uploadBase.execute({
      fileBytes: blankPng,
      category: 't-shirt',
      view: 'front',
      title: 'Clean Solid Base',
      blankFamilyKey: 'fam-borrowed',
      textilePattern: 'SOLID',
      tintMode: 'RECOLOR',
      createdBy: 'op-1',
    });
    const camoRes = await uploadBase.execute({
      fileBytes: blankPng,
      category: 't-shirt',
      view: 'front',
      title: 'Camo Exact Base',
      blankFamilyKey: 'fam-borrowed',
      textilePattern: 'PATTERNED',
      tintMode: 'NONE',
      colorSlug: 'woodland-camo',
      createdBy: 'op-1',
    });
    expect(solidRes.ok && camoRes.ok).toBe(true);
    if (!solidRes.ok || !camoRes.ok) return;

    const compositor = new SharpMockupCompositorAdapter(storage);
    const out = await compositor.renderStudioComposite({
      studioBase: camoRes.value.blankBase,
      lightingSourceBase: solidRes.value.blankBase,
      colorHex: '#475569',
      textilePattern: 'PATTERNED',
      artworkBytes: artPng,
      xOffsetPx: 0,
      yOffsetPx: 0,
      scale: 1,
    });
    expect(out.widthPx).toBe(2000);
    expect(out.heightPx).toBe(2000);
  });

  it('supports offline synthesizePatternedBlank and 2K/swatch/contrast prompts in GeminiMockupAdapter (Spec 009)', async () => {
    const { blankPng, artPng } = await buildSampleBlankAndArt();
    const swatchPng = await sharp({
      create: { width: 128, height: 128, channels: 3, background: { r: 78, g: 112, b: 64 } },
    })
      .png()
      .toBuffer();

    const mockAdapter = new GeminiMockupAdapter({ mode: 'mock' });
    const synthOut = await mockAdapter.synthesizePatternedBlank({
      category: 't-shirt',
      view: 'front',
      basePhoto: { bytes: blankPng, mimeType: 'image/png', view: 'front', label: 'Base' },
      patternSwatch: { bytes: swatchPng, mimeType: 'image/png', label: 'Camo Swatch' },
      colorSlug: 'woodland-camo',
      colorName: 'Woodland Camo',
      textilePattern: 'PATTERNED',
      patternSubtype: 'ALLOVER_REPEAT',
    });
    expect(synthOut.widthPx).toBe(2000);
    expect(synthOut.heightPx).toBe(2000);
    expect(synthOut.mimeType).toBe('image/webp');

    const guidedMock = await mockAdapter.generateGuidedMockup({
      category: 't-shirt',
      view: 'front',
      placement: 'default',
      artworkBytes: artPng,
      artworkMimeType: 'image/png',
      referencePhotos: [{ bytes: blankPng, mimeType: 'image/png', view: 'front', label: 'Base' }],
      printGuides: [],
      patternSwatch: { bytes: swatchPng, mimeType: 'image/png', label: 'Camo Swatch' },
      colorHex: '#475569',
      colorName: 'Woodland Camo',
      colorSlug: 'woodland-camo',
      textilePattern: 'PATTERNED',
      resolutionMode: 'SWATCH_TRANSFER',
    });
    expect(guidedMock.widthPx).toBe(2000);
    expect(guidedMock.heightPx).toBe(2000);
  });

  it('renders SharpSyntheticGuideAdapter overlays, detects hard border warnings, and honors calibrated mock placement (Spec 010)', async () => {
    const { blankPng, artPng } = await buildSampleBlankAndArt();
    const blankSnapshot = Uint8Array.from(blankPng);

    // 1. SharpSyntheticGuideAdapter produces valid PNG without mutating input bytes
    const guideAdapter = new SharpSyntheticGuideAdapter();
    const guide = await guideAdapter.renderSyntheticGuide({
      referencePhotoBytes: blankPng,
      category: 'hoodie',
      placement: 'default',
      widthInches: 12,
      heightInches: 14,
      visualCalibration: {
        referencePhotoId: 'ref-1',
        region: {
          xNorm: 0.3,
          yNorm: 0.25,
          widthNorm: 0.4,
          heightNorm: 0.42,
          anchorMode: 'TOP_CENTER',
        },
        exclusionZones: [
          {
            kind: 'POCKET',
            label: 'Kangaroo Pocket',
            xNorm: 0.28,
            yNorm: 0.72,
            widthNorm: 0.44,
            heightNorm: 0.18,
          },
        ],
        updatedAt: '2026-12-17T00:00:00.000Z',
      },
    });
    const guideMeta = await sharp(Buffer.from(guide.pngBytes)).metadata();
    expect(guideMeta.format).toBe('png');
    expect(guideMeta.width).toBe(1000);
    expect(guideMeta.height).toBe(1000);
    expect(guide.summary).toContain('TOP_CENTER');
    expect(guide.summary).toContain('Kangaroo Pocket');
    expect(Buffer.compare(blankPng, Buffer.from(blankSnapshot))).toBe(0);

    // 2. SharpImageProcessorAdapter hardBorderNearEdgeWarning: solid border vs floating transparent art
    const processor = new SharpImageProcessorAdapter();
    const solidBorderArt = await sharp({
      create: { width: 400, height: 400, channels: 4, background: { r: 20, g: 30, b: 40, alpha: 1 } },
    })
      .png()
      .toBuffer();
    const solidInspected = await processor.inspectAndNormalize(solidBorderArt, 'image/png');
    expect(solidInspected.hardBorderNearEdgeWarning).toBe(true);

    const floatingSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400">
      <circle cx="200" cy="200" r="80" fill="#ef4444"/>
    </svg>`;
    const floatingArt = await sharp(Buffer.from(floatingSvg)).png().toBuffer();
    const floatingInspected = await processor.inspectAndNormalize(floatingArt, 'image/png');
    expect(floatingInspected.hardBorderNearEdgeWarning).toBe(false);

    // 3. Mock-mode placement responds measurably to visualCalibration region (top-left vs bottom-right)
    const brightArt = await sharp({
      create: { width: 200, height: 200, channels: 4, background: { r: 245, g: 40, b: 40, alpha: 1 } },
    })
      .png()
      .toBuffer();
    const mockAdapter = new GeminiMockupAdapter({ mode: 'mock' });
    const topLeftOut = await mockAdapter.generateGuidedMockup({
      category: 't-shirt',
      view: 'front',
      placement: 'default',
      artworkBytes: brightArt,
      artworkMimeType: 'image/png',
      referencePhotos: [{ bytes: blankPng, mimeType: 'image/png', view: 'front', label: 'Base' }],
      printGuides: [],
      visualCalibration: {
        referencePhotoId: 'ref-1',
        region: {
          xNorm: 0.32,
          yNorm: 0.25,
          widthNorm: 0.18,
          heightNorm: 0.18,
          anchorMode: 'TOP_CENTER',
        },
        updatedAt: '2026-12-17T00:00:00.000Z',
      },
    });
    const bottomRightOut = await mockAdapter.generateGuidedMockup({
      category: 't-shirt',
      view: 'front',
      placement: 'default',
      artworkBytes: brightArt,
      artworkMimeType: 'image/png',
      referencePhotos: [{ bytes: blankPng, mimeType: 'image/png', view: 'front', label: 'Base' }],
      printGuides: [],
      visualCalibration: {
        referencePhotoId: 'ref-1',
        region: {
          xNorm: 0.5,
          yNorm: 0.65,
          widthNorm: 0.18,
          heightNorm: 0.18,
          anchorMode: 'BOTTOM_CENTER',
        },
        updatedAt: '2026-12-17T00:00:00.000Z',
      },
    });
    expect(topLeftOut.contentHash).not.toBe(bottomRightOut.contentHash);
    expect(artPng.byteLength).toBeGreaterThan(0);
  });

  it('renders transparent 300 DPI RGBA and opaque white RGB calibration grids (Spec 011)', async () => {
    const adapter = new SharpCalibrationGridAdapter();

    const alphaGrid = await adapter.renderCalibrationGrid({
      widthInches: 2,
      heightInches: 3,
      dpi: 300,
      bleedMarginPx: 0,
      safeMarginPx: 90,
      requireAlpha: true,
      label: 'Bella+Canvas 3001 Front',
    });
    const alphaMeta = await sharp(alphaGrid.pngBytes).metadata();
    expect(alphaMeta.format).toBe('png');
    expect(alphaMeta.width).toBe(600);
    expect(alphaMeta.height).toBe(900);
    expect(alphaMeta.hasAlpha).toBe(true);
    expect(alphaMeta.density).toBe(300);

    // Interior empty corner offset away from border/ticks must stay transparent
    const { data: cornerRaw, info: cornerInfo } = await sharp(alphaGrid.pngBytes)
      .extract({ left: 20, top: 20, width: 1, height: 1 })
      .raw()
      .toBuffer({ resolveWithObject: true });
    expect(cornerInfo.channels).toBe(4);
    expect(cornerRaw[3]).toBe(0);

    const opaqueGrid = await adapter.renderCalibrationGrid({
      widthInches: 2,
      heightInches: 2,
      dpi: 300,
      bleedMarginPx: 30,
      safeMarginPx: 90,
      requireAlpha: false,
      label: '11oz Mug Wrap',
    });
    const opaqueMeta = await sharp(opaqueGrid.pngBytes).metadata();
    expect(opaqueMeta.format).toBe('png');
    expect(opaqueMeta.width).toBe(600);
    expect(opaqueMeta.height).toBe(600);
    expect(opaqueMeta.hasAlpha).toBe(false);
  });

  it('preserves face, hair, shorts, and studio wall on portrait on-model photos while recoloring only the garment without dark rim halos', async () => {
    const W = 918;
    const H = 1149;

    const buildPortraitModelJpeg = async (withMidriffGap: boolean): Promise<Buffer> => {
      const raw = Buffer.alloc(W * H * 3);
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const i = (y * W + x) * 3;
          let r = 232;
          let g = 231;
          let b = 226;

          // Hair halo extending down to touch both shirt shoulders (closing loop around face/neck)
          if (Math.hypot((x - 459) / 135, (y - 190) / 165) <= 1) {
            r = 56;
            g = 42;
            b = 34;
          }
          // Face, neck, and optional exposed midriff skin
          const inFaceOrNeck =
            Math.hypot((x - 459) / 62, (y - 155) / 82) <= 1 ||
            (x >= 425 && x <= 493 && y >= 225 && y <= 320);
          const inMidriff = withMidriffGap && x >= 324 && x <= 594 && y >= 666 && y <= 692;
          if (inFaceOrNeck || inMidriff) {
            r = 214;
            g = 166;
            b = 132;
          }
          // Arms below sleeves
          if (((x >= 260 && x <= 320) || (x >= 598 && x <= 658)) && y >= 490 && y <= 760) {
            r = 214;
            g = 166;
            b = 132;
          }
          // Dark charcoal shorts below cropped shirt hem
          const shortsTop = withMidriffGap ? 693 : 666;
          if (x >= 322 && x <= 596 && y >= shortsTop && y <= 1120) {
            r = 48;
            g = 50;
            b = 54;
          }
          // Black cropped t-shirt torso & sleeves
          const inTorso = x >= 320 && x <= 598 && y >= 310 && y <= 665;
          const inLeftSleeve = x >= 245 && x < 320 && y >= 325 && y <= 490;
          const inRightSleeve = x > 598 && x <= 673 && y >= 325 && y <= 490;
          if (inTorso || inLeftSleeve || inRightSleeve) {
            const fold = Math.round(4 * Math.sin(y / 35));
            const inSideSeamShadow =
              y >= 490 && y <= 660 && ((x >= 320 && x <= 327) || (x >= 591 && x <= 598));
            if (inSideSeamShadow) {
              r = 14;
              g = 15;
              b = 16;
            } else {
              r = 30 + fold;
              g = 32 + fold;
              b = 34 + fold;
            }
          } else if (x === 244 && y >= 325 && y <= 490) {
            // 1px optical antialiasing transition between wall (#E8E7E2) and black sleeve
            r = 131;
            g = 132;
            b = 130;
          }
          // Overlapping dark curly hair locks hanging continuously down from upper hair onto shoulders
          if (
            Math.hypot((x - 350) / 18, (y - 318) / 30) <= 1 ||
            Math.hypot((x - 568) / 18, (y - 318) / 30) <= 1
          ) {
            r = 42;
            g = 30;
            b = 24;
          }

          raw[i] = r;
          raw[i + 1] = g;
          raw[i + 2] = b;
        }
      }
      return sharp(raw, { raw: { width: W, height: H, channels: 3 } })
        .jpeg({ quality: 92 })
        .toBuffer();
    };

    const { artPng } = await buildSampleBlankAndArt();
    const adapter = new GeminiMockupAdapter({ mode: 'mock' });
    const renderForPhoto = async (photoBytes: Buffer) =>
      adapter.generateGuidedMockup({
        category: 't-shirt',
        view: 'front',
        placement: 'default',
        colorHex: '#D5D8DC',
        colorName: 'Ash',
        colorSlug: 'ash',
        artworkBytes: artPng,
        artworkMimeType: 'image/png',
        referencePhotos: [
          {
            bytes: photoBytes,
            mimeType: 'image/jpeg',
            view: 'front',
            label: 'Model Front',
          },
        ],
        printGuides: [],
        visualCalibration: {
          referencePhotoId: 'ref-model',
          region: {
            xNorm: 0.4,
            yNorm: 0.35,
            widthNorm: 0.21,
            heightNorm: 0.27,
            anchorMode: 'TOP_CENTER',
          },
          updatedAt: '2026-12-17T00:00:00.000Z',
        },
      });

    // Case A: cropped shirt with exposed midriff + antialiased sleeve transition
    const midriffOut = await renderForPhoto(await buildPortraitModelJpeg(true));
    expect(midriffOut.widthPx).toBe(2000);
    expect(midriffOut.heightPx).toBe(2000);

    const { data: outRaw } = await sharp(midriffOut.bytes)
      .toColorspace('srgb')
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });

    const fitScale = 2000 / H;
    const fitW = Math.round(W * fitScale);
    const offX = Math.floor((2000 - fitW) / 2);

    const sampleAt = (buf: Buffer, cx: number, cy: number): [number, number, number] => {
      const idx = (Math.round(cy) * 2000 + Math.round(cx)) * 3;
      return [buf[idx]!, buf[idx + 1]!, buf[idx + 2]!];
    };

    // 1. Left pillarbox & wall remain untouched (#E8E7E2)
    const [padR, padG, padB] = sampleAt(outRaw, 40, 1000);
    expect(Math.abs(padR - 232)).toBeLessThan(20);
    expect(Math.abs(padG - 231)).toBeLessThan(20);
    expect(Math.abs(padB - 226)).toBeLessThan(20);

    // 2. Face, neck, and exposed midriff keep warm skin tone
    const [faceR, faceG, faceB] = sampleAt(outRaw, offX + 459 * fitScale, 155 * fitScale);
    expect(faceR).toBeGreaterThan(175);
    expect(faceR - faceB).toBeGreaterThan(40);
    expect(faceG).toBeGreaterThan(faceB);
    const [neckR, , neckB] = sampleAt(outRaw, offX + 459 * fitScale, 265 * fitScale);
    expect(neckR).toBeGreaterThan(175);
    expect(neckR - neckB).toBeGreaterThan(40);
    const [midR, , midB] = sampleAt(outRaw, offX + 459 * fitScale, 678 * fitScale);
    expect(midR).toBeGreaterThan(165);
    expect(midR - midB).toBeGreaterThan(35);

    // 3. Bottom hem (3px above cropped edge) is cleanly recolored to Ash (no black hem bar)
    const [hemR, hemG, hemB] = sampleAt(outRaw, offX + 459 * fitScale, 662 * fitScale);
    expect(hemR).toBeGreaterThan(150);
    expect(hemG).toBeGreaterThan(150);
    expect(hemB).toBeGreaterThan(150);

    // 4. Sleeve-to-wall edge shows NO dark rim halo across the entire transition
    for (let sx = 240; sx <= 255; sx++) {
      const [er, eg, eb] = sampleAt(outRaw, offX + sx * fitScale, 400 * fitScale);
      expect(Math.min(er, eg, eb)).toBeGreaterThan(145);
    }

    // 5. Shoulder-hair curls keep dark hair tone (zero light confetti speckles)
    const [leftCurlR] = sampleAt(outRaw, offX + 350 * fitScale, 332 * fitScale);
    const [rightCurlR] = sampleAt(outRaw, offX + 568 * fitScale, 332 * fitScale);
    expect(leftCurlR).toBeLessThan(100);
    expect(rightCurlR).toBeLessThan(100);

    // 6. Continuous smooth inner side seam without shadow-notch bites (y=500..655)
    for (let sy = 500; sy <= 655; sy += 15) {
      const [sr, sg, sb] = sampleAt(outRaw, offX + 324 * fitScale, sy * fitScale);
      expect(Math.min(sr, sg, sb)).toBeGreaterThan(145);
    }

    // 7. Clean crewneck collar corners next to neck
    const [lCollarR, lCollarG, lCollarB] = sampleAt(outRaw, offX + 412 * fitScale, 316 * fitScale);
    const [rCollarR, rCollarG, rCollarB] = sampleAt(outRaw, offX + 506 * fitScale, 316 * fitScale);
    expect(Math.min(lCollarR, lCollarG, lCollarB)).toBeGreaterThan(145);
    expect(Math.min(rCollarR, rCollarG, rCollarB)).toBeGreaterThan(145);

    // 8. Shorts stay dark
    const [shortsR, shortsG, shortsB] = sampleAt(outRaw, offX + 459 * fitScale, 800 * fitScale);
    expect(shortsR).toBeLessThan(95);
    expect(shortsG).toBeLessThan(95);
    expect(shortsB).toBeLessThan(95);

    // Case B: dark charcoal shorts touching cropped hem directly (no midriff gap) still stay dark
    const touchingOut = await renderForPhoto(await buildPortraitModelJpeg(false));
    const { data: touchingRaw } = await sharp(touchingOut.bytes)
      .toColorspace('srgb')
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const [tShortsR, tShortsG, tShortsB] = sampleAt(
      touchingRaw,
      offX + 459 * fitScale,
      800 * fitScale,
    );
    expect(tShortsR).toBeLessThan(95);
    expect(tShortsG).toBeLessThan(95);
    expect(tShortsB).toBeLessThan(95);
  });
});
