import { createHash } from 'node:crypto';
import type { MockupScenePreset, TextilePattern } from '@cilqe/generated-types';
import { resolveProviderConfig, type ProviderMode } from '@cilqe/observability';
import { GoogleGenAI } from '@google/genai';
import sharp from 'sharp';
import type {
  AiMockupGeneratorPort,
  GenerateAiLifestyleInput,
  GenerateGuidedMockupInput,
} from '../../../domain/ports/ai-mockup-generator.port.js';
import type { RenderedImageResult } from '../../../domain/ports/mockup-compositor.port.js';
import {
  RENDER_TARGET_SIZE_PX,
  STUDIO_BACKDROP_LINEAR_RGB,
  blendDtgInkPixelLinear,
  clampByte,
  clampVal,
  computeGuidedTextileMaps,
  linearToSrgb,
  parseHexRgb,
  recolorCanvasLinear,
  srgbToLinear,
} from '../imaging/textile-recolor.js';

const SCENE_PROMPTS: Record<MockupScenePreset, string> = {
  'minimal-studio-model':
    'Editorial minimal Scandinavian studio product photography. Keep the printed artwork and product silhouette completely faithful to the reference images, soft natural daylight, neutral concrete backdrop.',
  'cafe-tabletop':
    'Warm artisan cafe tabletop lifestyle photograph with natural morning sunlight, soft depth of field, wooden counter, keeping the printed product and artwork sharp and unmodified.',
  'gallery-wall-frame':
    'Contemporary minimalist living room interior with soft gallery lighting, linen sofa below, keeping the product artwork crisp, undistorted, and color-accurate.',
  'urban-streetwear':
    'Clean architectural outdoor lifestyle photography in soft overcast daylight, concrete steps and warm stone textures, keeping the apparel color, fabric finish, and printed artwork exact.',
};

const MOCK_BG_THEMES: Record<MockupScenePreset, { top: string; bottom: string; label: string }> = {
  'minimal-studio-model': { top: '#e2e8f0', bottom: '#94a3b8', label: 'MINIMAL STUDIO' },
  'cafe-tabletop': { top: '#f5e6d3', bottom: '#c29b70', label: 'CAFE TABLETOP' },
  'gallery-wall-frame': { top: '#ede9fe', bottom: '#c4b5fd', label: 'GALLERY WALL' },
  'urban-streetwear': { top: '#cbd5e1', bottom: '#475569', label: 'URBAN STREETWEAR' },
};

function describeTextileFinish(pattern?: TextilePattern): string {
  switch (pattern) {
    case 'HEATHER':
      return 'heather marled cotton knit';
    case 'GARMENT_DYED':
      return 'garment-dyed vintage-washed cotton';
    case 'PATTERNED':
      return 'patterned specialty textile matching Reference Image 1 exactly';
    case 'RIGID':
      return 'smooth matte/ceramic hard-surface finish';
    default:
      return 'solid combed cotton';
  }
}

export interface GeminiMockupAdapterConfig {
  readonly mode?: ProviderMode;
  readonly apiKey?: string;
}

export class GeminiMockupAdapter implements AiMockupGeneratorPort {
  private readonly mode: ProviderMode;
  private readonly apiKey: string | undefined;

  public constructor(config: GeminiMockupAdapterConfig = {}) {
    this.mode = config.mode ?? resolveProviderConfig().mode;
    this.apiKey = config.apiKey ?? process.env.GEMINI_API_KEY;
  }

  public async generateLifestyleScene(
    input: GenerateAiLifestyleInput,
  ): Promise<RenderedImageResult> {
    if (this.mode === 'mock') {
      return this.generateMockScene(input);
    }

    if (!this.apiKey) {
      throw new Error(
        `GEMINI_API_KEY is required when PROVIDER_MODE=${this.mode} for AI lifestyle mockups.`,
      );
    }

    const ai = new GoogleGenAI({ apiKey: this.apiKey });
    const colorDesc = input.colorName?.trim()
      ? `${input.colorName.trim()} (${input.colorHex})`
      : input.colorHex;
    const textileDesc = describeTextileFinish(input.textilePattern);

    const promptParts = [
      SCENE_PROMPTS[input.scenePreset],
      `Product category: ${input.category}, colorway: ${colorDesc}, textile finish: ${textileDesc}, view: ${input.view}.`,
      'Reference Image 1 defines the exact garment silhouette, textile texture/pattern, color, and print placement scale.',
      ...(input.artworkBytes
        ? [
            'Reference Image 2 provides the high-resolution original artwork; preserve its exact fine details, colors, proportions, and typography without distortion.',
          ]
        : ['Preserve the exact artwork design, colors, and typography on the product.']),
      'Keep the printed area completely unobstructed by arms, hair, bags, or accessories.',
    ];

    const interactionInput: Array<
      | { type: 'text'; text: string }
      | { type: 'image'; data: string; mime_type: string }
    > = [
      { type: 'text', text: promptParts.join(' ') },
      {
        type: 'image',
        data: Buffer.from(input.studioCompositeBytes).toString('base64'),
        mime_type: 'image/webp',
      },
    ];

    if (input.artworkBytes && input.artworkBytes.byteLength > 0) {
      interactionInput.push({
        type: 'image',
        data: Buffer.from(input.artworkBytes).toString('base64'),
        mime_type: input.artworkMimeType ?? 'image/png',
      });
    }

    const interaction = await ai.interactions.create({
      model: 'gemini-nano-banana-2.1',
      response_modalities: ['image'],
      input: interactionInput,
    });

    const imageData = interaction.output_image?.data;
    if (!imageData) {
      throw new Error(
        `Gemini interaction ${interaction.id ?? 'unknown'} did not return an output_image.`,
      );
    }

    const rawBytes = Buffer.from(imageData, 'base64');
    const normalizedWebp = await sharp(rawBytes)
      .resize(1200, 1200, { fit: 'cover', kernel: 'lanczos3' })
      .webp({ quality: 92, smartSubsample: true })
      .toBuffer();

    const contentHash = createHash('sha256').update(normalizedWebp).digest('hex');

    return {
      bytes: normalizedWebp,
      contentHash,
      widthPx: 1200,
      heightPx: 1200,
      mimeType: 'image/webp',
    };
  }

  private async generateMockScene(
    input: GenerateAiLifestyleInput,
  ): Promise<RenderedImageResult> {
    const theme = MOCK_BG_THEMES[input.scenePreset];
    const colorLabel = input.colorName?.trim() || input.colorHex;
    const patternSuffix = input.textilePattern ? ` · ${input.textilePattern}` : '';
    const dualRefTag = input.artworkBytes ? ' · DUAL-REF' : '';
    const caption = `${theme.label} · ${colorLabel}${patternSuffix}${dualRefTag}`
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');

    const backdropSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1200" viewBox="0 0 1200 1200">
      <defs>
        <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="${theme.top}"/>
          <stop offset="100%" stop-color="${theme.bottom}"/>
        </linearGradient>
      </defs>
      <rect width="1200" height="1200" fill="url(#bg)"/>
      <rect x="80" y="80" width="1040" height="1040" rx="32" fill="#ffffff" fill-opacity="0.35"/>
      <text x="600" y="1145" text-anchor="middle" font-family="sans-serif" font-size="22" font-weight="700" fill="#0f172a" fill-opacity="0.72">${caption}</text>
    </svg>`;

    const foreground = await sharp(Buffer.from(input.studioCompositeBytes))
      .resize(920, 920, { fit: 'contain' })
      .png()
      .toBuffer();

    const bytes = await sharp(Buffer.from(backdropSvg))
      .composite([{ input: foreground, left: 140, top: 110 }])
      .webp({ quality: 86 })
      .toBuffer();

    const contentHash = createHash('sha256').update(bytes).digest('hex');

    return {
      bytes,
      contentHash,
      widthPx: 1200,
      heightPx: 1200,
      mimeType: 'image/webp',
    };
  }

  public async generateGuidedMockup(
    input: GenerateGuidedMockupInput,
  ): Promise<RenderedImageResult> {
    if (input.referencePhotos.length === 0) {
      throw new Error('At least one product reference photo is required for guided mockup generation.');
    }

    if (this.mode === 'mock') {
      return this.generateGuidedMockScene(input);
    }

    if (!this.apiKey) {
      throw new Error(
        `GEMINI_API_KEY is required when PROVIDER_MODE=${this.mode} for guided AI mockups.`,
      );
    }

    const ai = new GoogleGenAI({ apiKey: this.apiKey });
    const photos = input.referencePhotos.slice(0, 5);
    const guides = input.printGuides.slice(0, 4);

    const dimsText =
      input.widthInches && input.heightInches
        ? `${input.widthInches} x ${input.heightInches} in (${(input.widthInches * 2.54).toFixed(1)} x ${(input.heightInches * 2.54).toFixed(1)} cm)`
        : 'standard category print dimensions';

    const promptLines: string[] = [
      `Create a photorealistic product mockup for a ${input.category} (${input.view} view, placement: ${input.placement}).`,
      `Target print size: ${dimsText}.`,
    ];
    if (input.placementNotes?.trim()) {
      promptLines.push(`Operator placement instructions: ${input.placementNotes.trim()}.`);
    }
    let colorSwatchPng: Buffer | null = null;
    if (input.colorName?.trim() || input.colorHex) {
      const colorDesc = input.colorName?.trim()
        ? `${input.colorName.trim()}${input.colorHex ? ` (${input.colorHex})` : ''}`
        : input.colorHex!;
      if (input.colorHex && /^#[0-9A-Fa-f]{6}$/.test(input.colorHex)) {
        const [sr, sg, sb] = parseHexRgb(input.colorHex);
        colorSwatchPng = await sharp({
          create: {
            width: 128,
            height: 128,
            channels: 3,
            background: { r: sr, g: sg, b: sb },
          },
        })
          .png()
          .toBuffer();
      }
      promptLines.push(
        `COLOR RECOLORING REQUIREMENT: Recolor ONLY the product/garment surface to ${colorDesc} (${describeTextileFinish(input.textilePattern)})${colorSwatchPng ? ' matching the attached Target Color Swatch image' : ''}. Preserve natural fabric folds, shadows, seams, background, and lighting, and keep the printed artwork colors 100% unmodified.`,
      );
    } else {
      promptLines.push('Keep the product color matching the Product Reference Photos.');
    }
    if (input.scenePreset) {
      promptLines.push(SCENE_PROMPTS[input.scenePreset]);
    } else if (!input.colorName?.trim() && !input.colorHex) {
      promptLines.push(
        'Preserve the exact product silhouette, garment folds, lighting, camera angle, and background from the Product Reference Photos.',
      );
    } else {
      promptLines.push(
        'Preserve the exact product silhouette, camera angle, and background from the Product Reference Photos.',
      );
    }
    if (input.customPrompt?.trim()) {
      promptLines.push(`Additional styling instructions: ${input.customPrompt.trim()}.`);
    }

    promptLines.push(
      `Attachments (${photos.length} Product Reference Photo(s), ${guides.length} Print Guide(s), and 1 Final Artwork Image):`,
      ...photos.map(
        (p, idx) =>
          `- Product Reference Photo ${idx + 1} (${p.view}): ${p.label}${p.notes ? ` — ${p.notes}` : ''}`,
      ),
      ...guides.map(
        (g, idx) => `- Print Placement Guide ${idx + 1} (${g.filename}): ${g.summary}`,
      ),
      ...(colorSwatchPng
        ? ['- Target Color Swatch Image: Exact solid target color for the product surface.']
        : []),
      '- Final Image: The print artwork to place onto the product.',
      'Strict rules: Place the artwork at the exact position, orientation, and relative scale indicated by the Print Guides and Product Reference Photos. Preserve 100% of the artwork shapes, colors, and typography without hallucinating extra text. Blend ink realistically into the fabric/surface texture, seams, and lighting. Do NOT draw guide boxes, measurement numbers, arrows, or ruler lines on the final mockup.',
    );

    const interactionInput: Array<
      | { type: 'text'; text: string }
      | {
          type: 'image';
          data: string;
          mime_type: 'image/png' | 'image/jpeg' | 'image/webp';
        }
      | { type: 'document'; data: string; mime_type: 'application/pdf' }
    > = [{ type: 'text', text: promptLines.join('\n') }];

    for (const photo of photos) {
      interactionInput.push({
        type: 'image',
        data: Buffer.from(photo.bytes).toString('base64'),
        mime_type: photo.mimeType,
      });
    }

    const MAX_INLINE_PDF_BYTES = 10 * 1024 * 1024;
    for (const guide of guides) {
      if (
        guide.mimeType === 'application/pdf' &&
        guide.bytes.byteLength <= MAX_INLINE_PDF_BYTES
      ) {
        interactionInput.push({
          type: 'document',
          data: Buffer.from(guide.bytes).toString('base64'),
          mime_type: 'application/pdf',
        });
      } else if (guide.previewPngBytes && guide.previewPngBytes.byteLength > 0) {
        interactionInput.push({
          type: 'image',
          data: Buffer.from(guide.previewPngBytes).toString('base64'),
          mime_type: 'image/png',
        });
      } else if (
        guide.mimeType === 'image/png' ||
        guide.mimeType === 'image/jpeg' ||
        guide.mimeType === 'image/webp'
      ) {
        interactionInput.push({
          type: 'image',
          data: Buffer.from(guide.bytes).toString('base64'),
          mime_type: guide.mimeType,
        });
      }
    }

    if (colorSwatchPng) {
      interactionInput.push({
        type: 'image',
        data: colorSwatchPng.toString('base64'),
        mime_type: 'image/png',
      });
    }

    interactionInput.push({
      type: 'image',
      data: Buffer.from(input.artworkBytes).toString('base64'),
      mime_type: input.artworkMimeType,
    });

    const interaction = await ai.interactions.create({
      model: 'gemini-nano-banana-2.1',
      response_modalities: ['image'],
      input: interactionInput,
    });

    const imageData = interaction.output_image?.data;
    if (!imageData) {
      throw new Error(
        `Gemini interaction ${interaction.id ?? 'unknown'} did not return an output_image.`,
      );
    }

    const rawBytes = Buffer.from(imageData, 'base64');
    const normalizedWebp = await sharp(rawBytes)
      .resize(1200, 1200, { fit: 'cover', kernel: 'lanczos3' })
      .webp({ quality: 92, smartSubsample: true })
      .toBuffer();

    const contentHash = createHash('sha256').update(normalizedWebp).digest('hex');

    return {
      bytes: normalizedWebp,
      contentHash,
      widthPx: 1200,
      heightPx: 1200,
      mimeType: 'image/webp',
    };
  }

  private async generateGuidedMockScene(
    input: GenerateGuidedMockupInput,
  ): Promise<RenderedImageResult> {
    const canvasSize = RENDER_TARGET_SIZE_PX;
    const canvasScale = canvasSize / 1000;
    const primaryPhoto = input.referencePhotos[0]!;
    const viewNorm = input.view.trim().toLowerCase();

    const rawResized = await sharp(Buffer.from(primaryPhoto.bytes))
      .toColorspace('srgb')
      .ensureAlpha()
      .resize(canvasSize, canvasSize, {
        fit: 'contain',
        kernel: 'lanczos3',
        background: { r: 246, g: 247, b: 249, alpha: 0 },
      })
      .raw()
      .toBuffer({ resolveWithObject: true });

    const pixels = rawResized.data;
    const totalPixels = canvasSize * canvasSize;
    const lumBuf = new Uint8Array(totalPixels);
    const maskAlpha = new Uint8Array(totalPixels);
    const outLinearRgb = new Float32Array(totalPixels * 3);

    const shouldRecolor =
      Boolean(input.colorHex && /^#[0-9A-Fa-f]{6}$/.test(input.colorHex)) &&
      input.textilePattern !== 'PATTERNED';

    // Detect if photo has transparent cutout or uniform near-white studio backdrop
    let transparentBorders = 0;
    let whiteBorders = 0;
    let borderSamples = 0;
    for (let x = 0; x < canvasSize; x += 40) {
      for (const y of [4, canvasSize - 5]) {
        const idx = (y * canvasSize + x) * 4;
        const r = pixels[idx]!;
        const g = pixels[idx + 1]!;
        const b = pixels[idx + 2]!;
        const a = pixels[idx + 3]!;
        borderSamples++;
        if (a < 200) transparentBorders++;
        else if (r >= 235 && g >= 235 && b >= 235) whiteBorders++;
      }
    }
    const hasAlphaCutout = transparentBorders > borderSamples * 0.25;
    const hasWhiteBackdrop = !hasAlphaCutout && whiteBorders > borderSamples * 0.6;

    for (let p = 0; p < totalPixels; p++) {
      const si = p * 4;
      const r = pixels[si]!;
      const g = pixels[si + 1]!;
      const b = pixels[si + 2]!;
      const a = pixels[si + 3]!;
      lumBuf[p] = clampByte(0.299 * r + 0.587 * g + 0.114 * b);

      if (hasAlphaCutout) {
        maskAlpha[p] = a;
      } else if (hasWhiteBackdrop) {
        const distWhite = Math.sqrt(
          (255 - r) * (255 - r) + (255 - g) * (255 - g) + (255 - b) * (255 - b),
        );
        maskAlpha[p] = clampByte(clampVal((distWhite - 6) / 30, 0, 1) * a);
      } else {
        maskAlpha[p] = a;
      }
    }

    const maps = await computeGuidedTextileMaps(lumBuf, maskAlpha, canvasSize, canvasSize);
    const sourcePattern: TextilePattern = maps.detectedHeather ? 'HEATHER' : 'SOLID';

    // Median chest luminance over central region for stable tone curve
    const chestSamples: number[] = [];
    for (let y = 500; y < 1300; y += 10) {
      for (let x = 600; x < 1400; x += 10) {
        const p = y * canvasSize + x;
        if (maskAlpha[p]! > 128) chestSamples.push(maps.smoothFoldBuf[p]!);
      }
    }
    if (chestSamples.length === 0) {
      for (let p = 0; p < totalPixels; p += 32) {
        if (maskAlpha[p]! > 64) chestSamples.push(maps.smoothFoldBuf[p]!);
      }
    }
    chestSamples.sort((a, b) => a - b);
    const medianChestLum =
      chestSamples.length > 0 ? Math.max(32, chestSamples[Math.floor(chestSamples.length / 2)]!) : 140;

    const [tr, tg, tb] = shouldRecolor ? parseHexRgb(input.colorHex!) : [255, 255, 255];
    const targetLinearRgb: readonly [number, number, number] = [
      srgbToLinear(tr),
      srgbToLinear(tg),
      srgbToLinear(tb),
    ];
    const targetLum = shouldRecolor ? (0.299 * tr + 0.587 * tg + 0.114 * tb) / 255 : 0.5;
    const [bgLinR, bgLinG, bgLinB] = STUDIO_BACKDROP_LINEAR_RGB;
    const targetPattern: TextilePattern = input.textilePattern ?? 'SOLID';

    if (shouldRecolor) {
      recolorCanvasLinear({
        width: canvasSize,
        height: canvasSize,
        maskAlpha,
        maps,
        medianChestLum,
        targetLinearRgb,
        targetLum,
        targetPattern,
        sourcePattern,
        outLinearRgb,
      });
    } else {
      for (let p = 0; p < totalPixels; p++) {
        const si = p * 4;
        const ri = p * 3;
        const alpha = maskAlpha[p]! / 255;
        if (alpha <= 0.002) {
          outLinearRgb[ri] = bgLinR;
          outLinearRgb[ri + 1] = bgLinG;
          outLinearRgb[ri + 2] = bgLinB;
          continue;
        }
        const invAlpha = 1 - alpha;
        outLinearRgb[ri] = bgLinR * invAlpha + srgbToLinear(pixels[si]!) * alpha;
        outLinearRgb[ri + 1] = bgLinG * invAlpha + srgbToLinear(pixels[si + 1]!) * alpha;
        outLinearRgb[ri + 2] = bgLinB * invAlpha + srgbToLinear(pixels[si + 2]!) * alpha;
      }
    }

    const isSmallZone =
      viewNorm.includes('sleeve') ||
      viewNorm.includes('neck') ||
      input.placement.startsWith('sleeve') ||
      input.placement.startsWith('neck');

    const maxArtW = isSmallZone ? 350 : 700;
    const maxArtH = isSmallZone ? 350 : 860;
    const widthIn = input.widthInches && input.widthInches > 0 ? input.widthInches : 12;
    const heightIn = input.heightInches && input.heightInches > 0 ? input.heightInches : 16;
    const ratio = widthIn / heightIn;
    const targetW =
      ratio >= maxArtW / maxArtH ? maxArtW : Math.max(120, Math.round(maxArtH * ratio));
    const targetH =
      ratio >= maxArtW / maxArtH ? Math.max(120, Math.round(maxArtW / ratio)) : maxArtH;

    const resizedArtworkRaw = await sharp(Buffer.from(input.artworkBytes))
      .toColorspace('srgb')
      .ensureAlpha()
      .resize(targetW, targetH, {
        fit: 'contain',
        kernel: 'lanczos3',
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      })
      .raw()
      .toBuffer();

    const left = Math.round((canvasSize - targetW) / 2);
    const top = isSmallZone
      ? Math.round(canvasSize * 0.34)
      : viewNorm === 'back'
        ? Math.round(canvasSize * 0.25)
        : Math.round(canvasSize * 0.28);

    for (let ay = 0; ay < targetH; ay++) {
      const cy = top + ay;
      if (cy < 0 || cy >= canvasSize) continue;
      for (let ax = 0; ax < targetW; ax++) {
        const cx = left + ax;
        if (cx < 0 || cx >= canvasSize) continue;
        const p = cy * canvasSize + cx;
        const gAlpha = maskAlpha[p]! / 255;
        if (gAlpha <= 0.002) continue;

        const ai = (ay * targetW + ax) * 4;
        const artAlpha = (resizedArtworkRaw[ai + 3]! / 255) * gAlpha;
        if (artAlpha <= 0.002) continue;

        const [inkR, inkG, inkB] = blendDtgInkPixelLinear({
          artR: resizedArtworkRaw[ai]!,
          artG: resizedArtworkRaw[ai + 1]!,
          artB: resizedArtworkRaw[ai + 2]!,
          targetLum,
          smoothFoldL: maps.smoothFoldBuf[p]!,
          seamDetail: maps.seamDetailBuf[p]!,
          medianChestLum,
          x: cx,
          y: cy,
          canvasScale,
        });

        const ri = p * 3;
        const invAlpha = 1 - artAlpha;
        outLinearRgb[ri] = outLinearRgb[ri]! * invAlpha + inkR * artAlpha;
        outLinearRgb[ri + 1] = outLinearRgb[ri + 1]! * invAlpha + inkG * artAlpha;
        outLinearRgb[ri + 2] = outLinearRgb[ri + 2]! * invAlpha + inkB * artAlpha;
      }
    }

    const outRgb = new Uint8Array(totalPixels * 3);
    for (let i = 0; i < totalPixels * 3; i++) {
      outRgb[i] = linearToSrgb(outLinearRgb[i]!);
    }

    let compositeChain = sharp(outRgb, {
      raw: { width: canvasSize, height: canvasSize, channels: 3 },
    });

    if (input.scenePreset) {
      const colorPart = input.colorName?.trim() ? ` · ${input.colorName.trim()}` : '';
      const pillText = `${MOCK_BG_THEMES[input.scenePreset].label}${colorPart}`
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
      const pillSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${canvasSize}" height="72" viewBox="0 0 ${canvasSize} 72">
        <rect x="64" y="8" width="${canvasSize - 128}" height="54" rx="14" fill="#0f172a" fill-opacity="0.72"/>
        <text x="${canvasSize / 2}" y="42" text-anchor="middle" font-family="sans-serif" font-size="24" font-weight="600" fill="#f8fafc">${pillText}</text>
      </svg>`;
      compositeChain = compositeChain.composite([
        { input: Buffer.from(pillSvg), left: 0, top: canvasSize - 92 },
      ]);
    }

    const bytes = await compositeChain.webp({ quality: 95, smartSubsample: true, effort: 2 }).toBuffer();

    const contentHash = createHash('sha256').update(bytes).digest('hex');

    return {
      bytes,
      contentHash,
      widthPx: canvasSize,
      heightPx: canvasSize,
      mimeType: 'image/webp',
    };
  }
}
