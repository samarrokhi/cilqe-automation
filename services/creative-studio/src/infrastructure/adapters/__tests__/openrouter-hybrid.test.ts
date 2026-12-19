import sharp from 'sharp';
import { describe, expect, it, vi } from 'vitest';
import type { AiMockupGeneratorPort } from '../../../domain/ports/ai-mockup-generator.port.js';
import type {
  GarmentCalibrationLayers,
  GarmentCalibrationVisionPort,
} from '../../../domain/ports/garment-calibration-vision.port.js';
import type { GarmentRelightPort } from '../../../domain/ports/garment-relight.port.js';
import {
  compositeGuidedDtgMockup,
  deltaE2000,
  pickNearestAspectRatio,
  rgbToLabD65,
} from '../imaging/guided-dtg-compositor.js';
import { HybridAiMockupAdapter } from '../imaging/hybrid-ai-mockup.adapter.js';
import { parseHexRgb } from '../imaging/textile-recolor.js';
import { OpenRouterRelightAdapter } from '../openrouter/openrouter-relight.adapter.js';
import { HttpVisionCalibrationAdapter } from '../vision/http-vision-calibration.adapter.js';

describe('OpenRouter, Vision Calibration & Hybrid DTG Pipeline (ADR-0013)', () => {
  it('picks nearest aspect ratio without cropping portrait ratios to square', () => {
    expect(pickNearestAspectRatio(918, 1149)).toBe('4:5');
    expect(pickNearestAspectRatio(1000, 1000)).toBe('1:1');
    expect(pickNearestAspectRatio(1920, 1080)).toBe('16:9');
  });

  it('refuses outbound calls in mock mode and supports /api/v1/images + chat/completions fallback', async () => {
    const outPng = await sharp({
      create: { width: 64, height: 80, channels: 3, background: { r: 210, g: 212, b: 215 } },
    })
      .png()
      .toBuffer();
    const dummyPhoto = await sharp({
      create: { width: 80, height: 100, channels: 3, background: { r: 30, g: 30, b: 30 } },
    })
      .jpeg()
      .toBuffer();

    const mockFetch = vi.fn<typeof fetch>();
    const mockModeAdapter = new OpenRouterRelightAdapter({
      mode: 'mock',
      apiKey: 'test-key',
      fetchFn: mockFetch,
    });
    await expect(
      mockModeAdapter.relightGarmentBlank({
        photoBytes: dummyPhoto,
        photoMimeType: 'image/jpeg',
        category: 't-shirt',
        colorHex: '#D5D8DC',
        colorName: 'Ash',
        aspectRatio: '4:5',
      }),
    ).rejects.toThrow(/CREATIVE_PROVIDER_MODE=mock/);
    expect(mockFetch).not.toHaveBeenCalled();

    // Standard -> /api/v1/images success
    mockFetch.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          data: [{ b64_json: outPng.toString('base64') }],
          usage: { cost: 0.068 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );
    const liveAdapter = new OpenRouterRelightAdapter({
      mode: 'live',
      apiKey: 'test-key',
      fetchFn: mockFetch,
    });
    const res1 = await liveAdapter.relightGarmentBlank({
      photoBytes: dummyPhoto,
      photoMimeType: 'image/jpeg',
      category: 't-shirt',
      colorHex: '#D5D8DC',
      colorName: 'Ash',
      aspectRatio: '4:5',
      outputQuality: 'STANDARD_2K',
    });
    expect(res1.modelUsed).toBe('google/gemini-3.1-flash-image');
    expect(res1.widthPx).toBe(64);
    expect(res1.heightPx).toBe(80);
    expect(res1.costUsd).toBe(0.068);
    const body1 = JSON.parse(String(mockFetch.mock.calls[0]?.[1]?.body));
    expect(body1.aspect_ratio).toBe('4:5');
    expect(body1.input_references).toHaveLength(1);

    // HERO_PRO -> /images 400 -> /chat/completions fallback
    mockFetch
      .mockResolvedValueOnce(new Response('unsupported on /images', { status: 400 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  images: [{ image_url: { url: `data:image/png;base64,${outPng.toString('base64')}` } }],
                },
              },
            ],
            usage: { cost: 0.075 },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      );
    const res2 = await liveAdapter.relightGarmentBlank({
      photoBytes: dummyPhoto,
      photoMimeType: 'image/jpeg',
      category: 't-shirt',
      colorHex: '#264B37',
      colorName: 'Forest Green',
      aspectRatio: '4:5',
      outputQuality: 'HERO_PRO',
    });
    expect(res2.modelUsed).toBe('google/gemini-3.1-flash-image');
    expect(mockFetch.mock.calls[2]?.[0]).toContain('/api/v1/chat/completions');

    // Multi-reference additionalReferences + promptOverride forwarding
    mockFetch.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          data: [{ b64_json: outPng.toString('base64') }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );
    await liveAdapter.relightGarmentBlank({
      photoBytes: dummyPhoto,
      photoMimeType: 'image/jpeg',
      additionalReferences: [
        { bytes: dummyPhoto, mimeType: 'image/jpeg', label: 'Synthetic calibration guide' },
        { bytes: outPng, mimeType: 'image/png', label: 'Artwork to print' },
      ],
      category: 't-shirt',
      colorHex: '#D5D8DC',
      colorName: 'Ash',
      aspectRatio: '4:5',
      promptOverride: 'CUSTOM MULTI-REF PROMPT',
    });
    const multiBody = JSON.parse(String(mockFetch.mock.calls[3]?.[1]?.body));
    expect(multiBody.prompt).toBe('CUSTOM MULTI-REF PROMPT');
    expect(multiBody.input_references).toHaveLength(3);
  });

  it('routes guided artwork placement through OpenRouter by default with multi-ref guides, native 4:5 output, and caching', async () => {
    const W = 80;
    const H = 100;
    const photoJpg = await sharp({
      create: { width: W, height: H, channels: 3, background: { r: 24, g: 24, b: 26 } },
    })
      .jpeg()
      .toBuffer();
    const guidePng = await sharp({
      create: { width: W, height: H, channels: 3, background: { r: 0, g: 200, b: 220 } },
    })
      .png()
      .toBuffer();
    const artworkPng = await sharp({
      create: { width: 40, height: 50, channels: 4, background: { r: 240, g: 120, b: 40, alpha: 1 } },
    })
      .png()
      .toBuffer();
    const returnedPng = await sharp({
      create: { width: W, height: H, channels: 3, background: { r: 210, g: 212, b: 215 } },
    })
      .png()
      .toBuffer();

    const relightCalls = vi.fn<GarmentRelightPort['relightGarmentBlank']>(async () => ({
      bytes: returnedPng,
      mimeType: 'image/png',
      widthPx: W,
      heightPx: H,
      modelUsed: 'google/gemini-3.1-flash-image',
    }));
    const visionCalls = vi.fn<GarmentCalibrationVisionPort['calibrateGarmentPhoto']>(
      async () => null,
    );
    const unusedFallback: AiMockupGeneratorPort = {
      generateLifestyleScene: vi.fn(),
      generateGuidedMockup: vi.fn(),
      synthesizePatternedBlank: vi.fn(),
    };

    const hybridOpenRouter = new HybridAiMockupAdapter({
      mode: 'live',
      relightPort: { relightGarmentBlank: relightCalls },
      visionPort: { calibrateGarmentPhoto: visionCalls },
      fallbackGenerator: unusedFallback,
    });

    const input = {
      category: 't-shirt' as const,
      view: 'front',
      placement: 'default' as const,
      artworkBytes: artworkPng,
      artworkMimeType: 'image/png' as const,
      referencePhotos: [
        { bytes: photoJpg, mimeType: 'image/jpeg' as const, view: 'front', label: 'Model Front' },
      ],
      printGuides: [
        {
          bytes: guidePng,
          mimeType: 'image/png',
          previewPngBytes: guidePng,
          filename: 'synthetic-visual-guide.png',
          summary: 'Front chest 12x16 in',
          isSynthetic: true,
        },
      ],
      colorHex: '#D5D8DC',
      colorName: 'Ash',
      outputQuality: 'STANDARD_2K' as const,
    };

    const first = await hybridOpenRouter.generateGuidedMockup(input);
    const second = await hybridOpenRouter.generateGuidedMockup(input);

    expect(first.widthPx).toBe(1600);
    expect(first.heightPx).toBe(2000);
    expect(second.contentHash).toBe(first.contentHash);
    expect(relightCalls).toHaveBeenCalledTimes(1);

    const callArg = relightCalls.mock.calls[0]?.[0];
    expect(callArg?.additionalReferences).toHaveLength(2);
    expect(callArg?.promptOverride).toContain('cyan dashed printable rectangle');
    expect(callArg?.promptOverride).toContain('OPAQUE RECTANGULAR PRINT REQUIREMENT');
    expect(callArg?.promptOverride).toContain('DO NOT remove');

    const transparentArtPng = await sharp({
      create: { width: 40, height: 50, channels: 4, background: { r: 240, g: 120, b: 40, alpha: 0 } },
    })
      .png()
      .toBuffer();
    await hybridOpenRouter.generateGuidedMockup({ ...input, artworkBytes: transparentArtPng });
    const transparentCallArg = relightCalls.mock.calls[1]?.[0];
    expect(transparentCallArg?.promptOverride).toContain('TRANSPARENT-BACKGROUND PRINT REQUIREMENT');
  });

  it('HttpVisionCalibrationAdapter returns null in mock/unconfigured mode and decodes calibrated PNG layers when configured', async () => {
    const mockFetch = vi.fn<typeof fetch>();
    const unconfigured = new HttpVisionCalibrationAdapter({
      mode: 'live',
      workerUrl: '',
      fetchFn: mockFetch,
    });
    const dummyImg = new Uint8Array([1, 2, 3]);
    expect(
      await unconfigured.calibrateGarmentPhoto({
        photoBytes: dummyImg,
        photoMimeType: 'image/jpeg',
        category: 't-shirt',
      }),
    ).toBeNull();
    expect(mockFetch).not.toHaveBeenCalled();

    const maskPng = await sharp({
      create: { width: 16, height: 20, channels: 3, background: { r: 255, g: 255, b: 255 } },
    })
      .png()
      .toBuffer();
    mockFetch.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          garmentAlphaPngBase64: maskPng.toString('base64'),
          hairAlphaPngBase64: null,
          isFlatLay: true,
          sourceMedianL: 22.5,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );
    const configured = new HttpVisionCalibrationAdapter({
      mode: 'live',
      workerUrl: 'https://modal.example.com/',
      apiToken: 'tok-123',
      fetchFn: mockFetch,
    });
    const layers = await configured.calibrateGarmentPhoto({
      photoBytes: dummyImg,
      photoMimeType: 'image/jpeg',
      category: 't-shirt',
    });
    expect(layers).not.toBeNull();
    expect(layers?.isFlatLay).toBe(true);
    expect(layers?.sourceMedianL).toBe(22.5);
    expect(layers?.garmentAlphaPng.byteLength).toBeGreaterThan(0);
    expect(layers?.hairAlphaPng).toBeUndefined();
  });

  it('preserves native 4:5 aspect ratio, caches blanks across artworks, locks outside-mask pixels, calibrates ΔE00, and occludes prints behind hair', async () => {
    const W = 400;
    const H = 500;
    // Original photo: wall (232,231,226), black shirt torso (28,28,30) in x=100..300, y=130..330, hair curl (44,30,24) in x=140..170, y=130..190
    const origRaw = Buffer.alloc(W * H * 3);
    const garmentMaskRaw = Buffer.alloc(W * H, 0);
    const hairMaskRaw = Buffer.alloc(W * H, 0);
    const relitDriftedRaw = Buffer.alloc(W * H * 3);

    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const p = y * W + x;
        const ri = p * 3;
        const inShirt = x >= 100 && x <= 300 && y >= 130 && y <= 330;
        const inHairCurl = x >= 140 && x <= 170 && y >= 130 && y <= 190;

        if (inHairCurl) {
          origRaw[ri] = 44;
          origRaw[ri + 1] = 30;
          origRaw[ri + 2] = 24;
          hairMaskRaw[p] = 255;
        } else if (inShirt) {
          origRaw[ri] = 28;
          origRaw[ri + 1] = 28;
          origRaw[ri + 2] = 30;
          garmentMaskRaw[p] = 255;
        } else {
          origRaw[ri] = 232;
          origRaw[ri + 1] = 231;
          origRaw[ri + 2] = 226;
        }

        // Mock OpenRouter relight that slightly drifted BOTH wall AND green hue (#0D5446 instead of #264B37)
        if (inShirt && !inHairCurl) {
          relitDriftedRaw[ri] = 13;
          relitDriftedRaw[ri + 1] = 84;
          relitDriftedRaw[ri + 2] = 70;
        } else {
          relitDriftedRaw[ri] = 200;
          relitDriftedRaw[ri + 1] = 180;
          relitDriftedRaw[ri + 2] = 170;
        }
      }
    }

    const origJpg = await sharp(origRaw, { raw: { width: W, height: H, channels: 3 } })
      .jpeg({ quality: 95 })
      .toBuffer();
    const relitPng = await sharp(relitDriftedRaw, { raw: { width: W, height: H, channels: 3 } })
      .png()
      .toBuffer();
    const garmentAlphaPng = await sharp(garmentMaskRaw, { raw: { width: W, height: H, channels: 1 } })
      .png()
      .toBuffer();
    const hairAlphaPng = await sharp(hairMaskRaw, { raw: { width: W, height: H, channels: 1 } })
      .png()
      .toBuffer();

    const artPng = await sharp({
      create: { width: 200, height: 260, channels: 4, background: { r: 245, g: 240, b: 230, alpha: 1 } },
    })
      .png()
      .toBuffer();
    const artPng2 = await sharp({
      create: { width: 200, height: 260, channels: 4, background: { r: 220, g: 90, b: 60, alpha: 1 } },
    })
      .png()
      .toBuffer();

    const relightCalls = vi.fn<GarmentRelightPort['relightGarmentBlank']>(async () => ({
      bytes: relitPng,
      mimeType: 'image/png',
      widthPx: W,
      heightPx: H,
      modelUsed: 'mock-openrouter',
    }));
    const visionLayers: GarmentCalibrationLayers = {
      garmentAlphaPng,
      hairAlphaPng,
      decontaminatedHairFgPng: await sharp(origRaw, { raw: { width: W, height: H, channels: 3 } })
        .png()
        .toBuffer(),
      isFlatLay: false,
      sourceMedianL: 12,
    };
    const visionCalls = vi.fn<GarmentCalibrationVisionPort['calibrateGarmentPhoto']>(
      async () => visionLayers,
    );

    const unusedFallback: AiMockupGeneratorPort = {
      generateLifestyleScene: vi.fn(),
      generateGuidedMockup: vi.fn(),
      synthesizePatternedBlank: vi.fn(),
    };

    const hybrid = new HybridAiMockupAdapter({
      mode: 'live',
      relightPort: { relightGarmentBlank: relightCalls },
      visionPort: { calibrateGarmentPhoto: visionCalls },
      artworkPlacementMode: 'deterministic',
      fallbackGenerator: unusedFallback,
    });

    const baseInput = {
      category: 't-shirt' as const,
      view: 'front',
      placement: 'default' as const,
      artworkMimeType: 'image/png' as const,
      referencePhotos: [
        { bytes: origJpg, mimeType: 'image/jpeg' as const, view: 'front', label: 'Model Front' },
      ],
      printGuides: [],
      colorHex: '#264B37',
      colorName: 'Forest Green',
      visualCalibration: {
        referencePhotoId: 'ref-1',
        region: { xNorm: 0.34, yNorm: 0.32, widthNorm: 0.34, heightNorm: 0.32, anchorMode: 'TOP_CENTER' as const },
        updatedAt: '2026-12-18T00:00:00.000Z',
      },
    };

    const out1 = await hybrid.generateGuidedMockup({ ...baseInput, artworkBytes: artPng });
    const out2 = await hybrid.generateGuidedMockup({ ...baseInput, artworkBytes: artPng2 });

    // Portrait 4:5 preserved (1600x2000), cached across second artwork
    expect(out1.widthPx).toBe(1600);
    expect(out1.heightPx).toBe(2000);
    expect(visionCalls).toHaveBeenCalledTimes(1);
    expect(relightCalls).toHaveBeenCalledTimes(1);

    // Inspect decoded pixels of out1
    const { data: outRaw } = await sharp(Buffer.from(out1.bytes))
      .toColorspace('srgb')
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });

    const px = (x: number, y: number): [number, number, number] => {
      const i = (y * 1600 + x) * 3;
      return [outRaw[i]!, outRaw[i + 1]!, outRaw[i + 2]!];
    };

    // 1. Outside garment mask keeps original studio wall (#E8E7E2 = 232,231,226), NOT OpenRouter's drifted (200,180,170)!
    const [wr, wg, wb] = px(100, 500);
    expect(Math.abs(wr - 232)).toBeLessThan(8);
    expect(Math.abs(wg - 231)).toBeLessThan(8);
    expect(Math.abs(wb - 226)).toBeLessThan(8);

    // 2. Hair curl overlapping artwork box (x=155*4=620, y=170*4=680) occludes print and stays dark brown
    const [hr, hg, hb] = px(620, 680);
    expect(Math.max(hr, hg, hb)).toBeLessThan(80);

    // 3. Calibrated Forest Green area beside artwork (x=120*4=480, y=225*4=900) hits ΔE00 <= 2.0 vs #264B37
    const [gr, gg, gb] = px(480, 900);
    const targetRgb = parseHexRgb('#264B37');
    const errDe = deltaE2000(rgbToLabD65(gr, gg, gb), rgbToLabD65(...targetRgb));
    expect(errDe).toBeLessThan(2.0);
    expect(out2.contentHash).not.toBe(out1.contentHash);

    // Verify unused exported helper smoke check
    const directComposite = await compositeGuidedDtgMockup({
      origPhotoBytes: origJpg,
      relitBlankBytes: origJpg,
      artworkBytes: artPng,
      category: 't-shirt',
      view: 'front',
      placement: 'default',
    });
    expect(directComposite.widthPx).toBe(1600);
    expect(directComposite.heightPx).toBe(2000);
  });
});
