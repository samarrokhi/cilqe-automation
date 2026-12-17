import sharp from 'sharp';
import { describe, expect, it, vi } from 'vitest';

describe('GeminiMockupAdapter live/sandbox payload & 2K configuration (Spec 009)', () => {
  it('sends 2K response_format, omits solid hex swatch on EXACT_PHOTO, attaches swatch on SWATCH_TRANSFER, and builds 256x128 split swatch on CONTRAST_SPLIT', async () => {
    const outPng = await sharp({
      create: { width: 64, height: 64, channels: 3, background: { r: 210, g: 210, b: 210 } },
    })
      .png()
      .toBuffer();
    const outBase64 = outPng.toString('base64');

    const createCalls: Array<{
      model: string;
      response_format?: unknown;
      input: Array<{ type: string; text?: string; data?: string; mime_type?: string }>;
    }> = [];

    vi.resetModules();
    vi.doMock('@google/genai', () => ({
      GoogleGenAI: class MockGoogleGenAI {
        public interactions = {
          create: vi.fn(async (req: (typeof createCalls)[number]) => {
            createCalls.push(req);
            return { id: 'int-1', output_image: { data: outBase64 } };
          }),
        };
      },
    }));

    const { GeminiMockupAdapter } = await import('../gemini/gemini-mockup.adapter.js');
    const adapter = new GeminiMockupAdapter({ mode: 'sandbox', apiKey: 'test-gemini-key' });

    const sampleImg = await sharp({
      create: { width: 200, height: 200, channels: 3, background: { r: 120, g: 120, b: 120 } },
    })
      .png()
      .toBuffer();
    const swatchImg = await sharp({
      create: { width: 100, height: 100, channels: 3, background: { r: 40, g: 90, b: 50 } },
    })
      .png()
      .toBuffer();

    // 1. EXACT_PHOTO: 1 photo + 1 artwork = 2 images (no flat hex swatch), 2K response_format
    const exactRes = await adapter.generateGuidedMockup({
      category: 't-shirt',
      view: 'front',
      placement: 'default',
      artworkBytes: sampleImg,
      artworkMimeType: 'image/png',
      referencePhotos: [
        { bytes: sampleImg, mimeType: 'image/png', view: 'front', label: 'Camo Exact' },
      ],
      printGuides: [],
      colorHex: '#475569',
      colorName: 'Woodland Camo',
      colorSlug: 'woodland-camo',
      textilePattern: 'PATTERNED',
      skipRecolor: true,
      resolutionMode: 'EXACT_PHOTO',
    });
    expect(exactRes.widthPx).toBe(2000);
    expect(exactRes.heightPx).toBe(2000);
    const call1 = createCalls[0]!;
    expect(call1.model).toBe('gemini-nano-banana-2.1');
    expect(call1.response_format).toEqual({
      type: 'image',
      aspect_ratio: '1:1',
      image_size: '2K',
    });
    expect(call1.input.filter((i) => i.type === 'image')).toHaveLength(2);
    expect(call1.input[0]?.text).toContain('PATTERN & COLOR PRESERVATION REQUIREMENT');
    expect(call1.input[0]?.text).not.toContain('COLOR RECOLORING REQUIREMENT');

    // 2. SWATCH_TRANSFER: 1 photo + 1 swatch + 1 artwork = 3 images, swatch bytes attached
    await adapter.generateGuidedMockup({
      category: 't-shirt',
      view: 'front',
      placement: 'default',
      artworkBytes: sampleImg,
      artworkMimeType: 'image/png',
      referencePhotos: [
        { bytes: sampleImg, mimeType: 'image/png', view: 'front', label: 'Base Tee' },
      ],
      printGuides: [],
      patternSwatch: { bytes: swatchImg, mimeType: 'image/png', label: 'Tie-Dye Swatch' },
      colorName: 'Spiral Tie-Dye',
      colorSlug: 'spiral-tie-dye',
      textilePattern: 'PATTERNED',
      resolutionMode: 'SWATCH_TRANSFER',
      outputQuality: 'HERO_PRO',
    });
    const call2 = createCalls[1]!;
    expect(call2.model).toBe('gemini-3-pro-image');
    const imgs2 = call2.input.filter((i) => i.type === 'image');
    expect(imgs2).toHaveLength(3);
    expect(imgs2[1]?.data).toBe(swatchImg.toString('base64'));
    expect(call2.input[0]?.text).toContain('FABRIC PATTERN TRANSFER REQUIREMENT');

    // 3. CONTRAST_SPLIT: 1 photo + 1 generated 256x128 split swatch + 1 artwork = 3 images
    await adapter.generateGuidedMockup({
      category: 't-shirt',
      view: 'front',
      placement: 'default',
      artworkBytes: sampleImg,
      artworkMimeType: 'image/png',
      referencePhotos: [
        { bytes: sampleImg, mimeType: 'image/png', view: 'front', label: 'Raglan Base' },
      ],
      printGuides: [],
      colorHex: '#F4F6F8',
      colorName: 'White / Black',
      colorSlug: 'white-black',
      textilePattern: 'PATTERNED',
      patternSubtype: 'CONTRAST_TRIM',
      contrastSpec: { bodyHex: '#F4F6F8', accentHex: '#1F2429', accentZone: 'sleeves' },
      resolutionMode: 'CONTRAST_SPLIT',
    });
    const call3 = createCalls[2]!;
    const imgs3 = call3.input.filter((i) => i.type === 'image');
    expect(imgs3).toHaveLength(3);
    const splitMeta = await sharp(Buffer.from(imgs3[1]!.data!, 'base64')).metadata();
    expect(splitMeta.width).toBe(256);
    expect(splitMeta.height).toBe(128);
    expect(call3.input[0]?.text).toContain('TWO-TONE CONTRAST GARMENT REQUIREMENT');

    // 4. Zero-guide anatomical prompt branching (Spec 010): no "Print Guides" mention + anatomical rules
    await adapter.generateGuidedMockup({
      category: 't-shirt',
      view: 'front',
      placement: 'default',
      artworkBytes: sampleImg,
      artworkMimeType: 'image/png',
      referencePhotos: [
        { bytes: sampleImg, mimeType: 'image/png', view: 'front', label: 'Plain Tee' },
      ],
      printGuides: [],
      specProvenance: 'MANUAL_ESTIMATE',
      visualCalibration: null,
    });
    const call4 = createCalls[3]!;
    expect(call4.input[0]?.text).not.toContain('Print Guides');
    expect(call4.input[0]?.text).not.toContain('0 Print Guide');
    expect(call4.input[0]?.text).toContain('Anatomical placement requirement');
    expect(call4.input[0]?.text).toContain('collar');

    // 5. Synthetic visual calibration guide branching (Spec 010): attaches overlay + strip instruction
    await adapter.generateGuidedMockup({
      category: 'hoodie',
      view: 'front',
      placement: 'default',
      artworkBytes: sampleImg,
      artworkMimeType: 'image/png',
      referencePhotos: [
        { bytes: sampleImg, mimeType: 'image/png', view: 'front', label: 'Plain Hoodie' },
      ],
      printGuides: [
        {
          bytes: sampleImg,
          mimeType: 'image/png',
          previewPngBytes: sampleImg,
          filename: 'synthetic-visual-guide.png',
          summary: 'Calibrated hoodie box',
          isSynthetic: true,
        },
      ],
    });
    const call5 = createCalls[4]!;
    expect(call5.input[0]?.text).toContain('SYNTHETIC VISUAL CALIBRATION GUIDE REQUIREMENT');
    expect(call5.input.filter((i) => i.type === 'image')).toHaveLength(3);

    vi.doUnmock('@google/genai');
  });
});
