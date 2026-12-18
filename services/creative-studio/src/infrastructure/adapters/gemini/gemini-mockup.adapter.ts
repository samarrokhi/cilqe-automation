import { createHash } from 'node:crypto';
import { getAnatomicalPlacementGuidance } from '@cilqe/domain-primitives';
import type {
  BlankCategory,
  ColorwayContrastSpecDto,
  GuidedOutputQuality,
  MockupScenePreset,
  PrintZoneVisualCalibrationDto,
  TextilePattern,
} from '@cilqe/generated-types';
import { resolveProviderConfig, type ProviderMode } from '@cilqe/observability';
import { GoogleGenAI } from '@google/genai';
import sharp from 'sharp';
import type {
  AiMockupGeneratorPort,
  GenerateAiLifestyleInput,
  GenerateGuidedMockupInput,
  GuidedPatternSwatchInput,
  SynthesizePatternedBlankPortInput,
} from '../../../domain/ports/ai-mockup-generator.port.js';
import type { RenderedImageResult } from '../../../domain/ports/mockup-compositor.port.js';
import { pickNearestAspectRatio } from '../imaging/guided-dtg-compositor.js';
import {
  type GuidedTextileMaps,
  RENDER_TARGET_SIZE_PX,
  STUDIO_BACKDROP_LINEAR_RGB,
  STUDIO_BACKDROP_RGB,
  blendDtgInkPixelLinear,
  clampByte,
  computeGuidedTextileMaps,
  extractExteriorWhiteMask,
  extractSeededGarmentMask,
  linearToSrgb,
  parseHexRgb,
  recolorCanvasLinear,
  renderTiledPatternCanvasLinear,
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

function resolveImageModel(quality?: GuidedOutputQuality): string {
  return quality === 'HERO_PRO' ? 'gemini-3-pro-image' : 'gemini-nano-banana-2.1';
}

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

function describeContrastZone(zone: ColorwayContrastSpecDto['accentZone']): string {
  switch (zone) {
    case 'sleeves':
      return 'sleeves and shoulder raglan panels';
    case 'collar_cuffs':
      return 'collar ribbing and sleeve cuff bands';
    case 'hood_pocket':
      return 'hood exterior/lining and kangaroo pocket';
    default:
      return 'contrast panels and trim';
  }
}

async function buildSolidSwatchPng(hex: string): Promise<Buffer> {
  const [sr, sg, sb] = parseHexRgb(hex);
  return sharp({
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

async function buildSplitContrastSwatchPng(spec: ColorwayContrastSpecDto): Promise<Buffer> {
  const w = 256;
  const h = 128;
  const [br, bg, bb] = parseHexRgb(spec.bodyHex);
  const [ar, ag, ab] = parseHexRgb(spec.accentHex);
  const raw = Buffer.allocUnsafe(w * h * 3);

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 3;
      if (x === 127 || x === 128) {
        raw[i] = 148;
        raw[i + 1] = 163;
        raw[i + 2] = 184;
      } else if (x < 127) {
        raw[i] = br;
        raw[i + 1] = bg;
        raw[i + 2] = bb;
      } else {
        raw[i] = ar;
        raw[i + 1] = ag;
        raw[i + 2] = ab;
      }
    }
  }

  return sharp(raw, { raw: { width: w, height: h, channels: 3 } }).png().toBuffer();
}

interface PreparedMockGarmentSurface {
  readonly canvasSize: number;
  readonly maskAlpha: Uint8Array;
  readonly maps: GuidedTextileMaps;
  readonly medianChestLum: number;
  readonly outLinearRgb: Float32Array;
  readonly targetLum: number;
}

function computeSceneEdgePadRgb(
  fitPixels: Buffer,
  fitW: number,
  fitH: number,
  offX: number,
  offY: number,
): readonly [number, number, number] {
  const rs: number[] = [];
  const gs: number[] = [];
  const bs: number[] = [];
  if (offX > 0) {
    const stepY = Math.max(1, Math.floor(fitH / 40));
    for (let y = 0; y < fitH; y += stepY) {
      for (const x of [0, 2, fitW - 3, fitW - 1]) {
        if (x < 0 || x >= fitW) continue;
        const si = (y * fitW + x) * 4;
        rs.push(fitPixels[si]!);
        gs.push(fitPixels[si + 1]!);
        bs.push(fitPixels[si + 2]!);
      }
    }
  } else if (offY > 0) {
    const stepX = Math.max(1, Math.floor(fitW / 40));
    for (let x = 0; x < fitW; x += stepX) {
      for (const y of [0, 2, fitH - 3, fitH - 1]) {
        if (y < 0 || y >= fitH) continue;
        const si = (y * fitW + x) * 4;
        rs.push(fitPixels[si]!);
        gs.push(fitPixels[si + 1]!);
        bs.push(fitPixels[si + 2]!);
      }
    }
  }
  if (rs.length === 0) return STUDIO_BACKDROP_RGB;
  rs.sort((a, b) => a - b);
  gs.sort((a, b) => a - b);
  bs.sort((a, b) => a - b);
  const mid = Math.floor(rs.length / 2);
  return [rs[mid]!, gs[mid]!, bs[mid]!];
}

async function prepareMockGarmentSurface(input: {
  readonly photoBytes: Uint8Array;
  readonly category: BlankCategory;
  readonly skipRecolor: boolean;
  readonly colorHex?: string;
  readonly textilePattern?: TextilePattern;
  readonly patternSwatch?: GuidedPatternSwatchInput | null;
  readonly contrastSpec?: ColorwayContrastSpecDto;
  readonly visualCalibration?: PrintZoneVisualCalibrationDto | null;
}): Promise<PreparedMockGarmentSurface> {
  const canvasSize = RENDER_TARGET_SIZE_PX;
  const origMeta = await sharp(Buffer.from(input.photoBytes)).rotate().metadata();
  const origW = Math.max(1, origMeta.width ?? canvasSize);
  const origH = Math.max(1, origMeta.height ?? canvasSize);
  const fitScale = Math.min(canvasSize / origW, canvasSize / origH);
  const fitW = Math.max(1, Math.round(origW * fitScale));
  const fitH = Math.max(1, Math.round(origH * fitScale));
  const offX = Math.floor((canvasSize - fitW) / 2);
  const offY = Math.floor((canvasSize - fitH) / 2);

  const fitRaw = await sharp(Buffer.from(input.photoBytes))
    .rotate()
    .toColorspace('srgb')
    .ensureAlpha()
    .resize(fitW, fitH, { fit: 'fill', kernel: 'lanczos3' })
    .raw()
    .toBuffer({ resolveWithObject: true });

  const fitPixels = fitRaw.data;
  const fitTotal = fitW * fitH;

  let transparentBorders = 0;
  let whiteBorders = 0;
  let borderSamples = 0;
  const xStep = Math.max(1, Math.floor(fitW / 32));
  const yStep = Math.max(1, Math.floor(fitH / 32));
  for (let x = 0; x < fitW; x += xStep) {
    for (const y of [Math.min(2, fitH - 1), Math.max(0, fitH - 3)]) {
      const idx = (y * fitW + x) * 4;
      const a = fitPixels[idx + 3]!;
      borderSamples++;
      if (a < 200) transparentBorders++;
      else if (fitPixels[idx]! >= 235 && fitPixels[idx + 1]! >= 235 && fitPixels[idx + 2]! >= 235) {
        whiteBorders++;
      }
    }
  }
  for (let y = 0; y < fitH; y += yStep) {
    for (const x of [Math.min(2, fitW - 1), Math.max(0, fitW - 3)]) {
      const idx = (y * fitW + x) * 4;
      const a = fitPixels[idx + 3]!;
      borderSamples++;
      if (a < 200) transparentBorders++;
      else if (fitPixels[idx]! >= 235 && fitPixels[idx + 1]! >= 235 && fitPixels[idx + 2]! >= 235) {
        whiteBorders++;
      }
    }
  }

  const hasAlphaCutout = Boolean(origMeta.hasAlpha) && transparentBorders > borderSamples * 0.25;
  const hasWhiteBackdrop = !hasAlphaCutout && whiteBorders > borderSamples * 0.6;

  const baseFgMask = hasWhiteBackdrop
    ? extractExteriorWhiteMask(fitPixels, fitW, fitH, 4)
    : new Uint8Array(fitTotal);
  for (let p = 0; p < fitTotal; p++) {
    const a = fitPixels[p * 4 + 3]!;
    if (hasAlphaCutout) {
      baseFgMask[p] = a;
    } else if (!hasWhiteBackdrop) {
      baseFgMask[p] = a;
    } else if (a < 255) {
      baseFgMask[p] = Math.min(baseFgMask[p]!, a);
    }
  }

  const calRegion = input.visualCalibration?.region;
  const seedRect = calRegion
    ? {
        x: (calRegion.xNorm + calRegion.widthNorm * 0.15) * fitW,
        y: (calRegion.yNorm + calRegion.heightNorm * 0.15) * fitH,
        w: Math.max(8, calRegion.widthNorm * 0.7 * fitW),
        h: Math.max(8, calRegion.heightNorm * 0.7 * fitH),
      }
    : input.category === 't-shirt' || input.category === 'hoodie'
      ? {
          x: fitW * 0.38,
          y: fitH * 0.34,
          w: Math.max(8, fitW * 0.24),
          h: Math.max(8, fitH * 0.22),
        }
      : {
          x: fitW * 0.3,
          y: fitH * 0.3,
          w: Math.max(8, fitW * 0.4),
          h: Math.max(8, fitH * 0.4),
        };

  const {
    garmentMask: fitGarmentMask,
    isScenePhoto,
    decontaminatedBaseLinearRgb,
  } = extractSeededGarmentMask({
    rgbaBuf: fitPixels,
    width: fitW,
    height: fitH,
    baseFgMask,
    hasAlphaCutout,
    hasWhiteBackdrop,
    category: input.category,
    seedRect,
  });

  const padRgb = isScenePhoto
    ? computeSceneEdgePadRgb(fitPixels, fitW, fitH, offX, offY)
    : STUDIO_BACKDROP_RGB;
  const padLinR = srgbToLinear(padRgb[0]);
  const padLinG = srgbToLinear(padRgb[1]);
  const padLinB = srgbToLinear(padRgb[2]);
  const padLum = clampByte(0.299 * padRgb[0] + 0.587 * padRgb[1] + 0.114 * padRgb[2]);

  const totalPixels = canvasSize * canvasSize;
  const lumBuf = new Uint8Array(totalPixels);
  const maskAlpha = new Uint8Array(totalPixels);
  const origLinearRgb = new Float32Array(totalPixels * 3);
  const recolorBaseLinearRgb = decontaminatedBaseLinearRgb
    ? new Float32Array(totalPixels * 3)
    : origLinearRgb;
  const outLinearRgb = new Float32Array(totalPixels * 3);

  lumBuf.fill(padLum);
  for (let p = 0; p < totalPixels; p++) {
    const ri = p * 3;
    origLinearRgb[ri] = padLinR;
    origLinearRgb[ri + 1] = padLinG;
    origLinearRgb[ri + 2] = padLinB;
    if (decontaminatedBaseLinearRgb) {
      recolorBaseLinearRgb[ri] = padLinR;
      recolorBaseLinearRgb[ri + 1] = padLinG;
      recolorBaseLinearRgb[ri + 2] = padLinB;
    }
  }

  for (let fy = 0; fy < fitH; fy++) {
    const cy = offY + fy;
    if (cy < 0 || cy >= canvasSize) continue;
    const srcRow = fy * fitW;
    const dstRow = cy * canvasSize;
    for (let fx = 0; fx < fitW; fx++) {
      const cx = offX + fx;
      if (cx < 0 || cx >= canvasSize) continue;
      const fp = srcRow + fx;
      const cp = dstRow + cx;
      const si = fp * 4;
      const fri = fp * 3;
      const ri = cp * 3;
      const r = fitPixels[si]!;
      const g = fitPixels[si + 1]!;
      const b = fitPixels[si + 2]!;
      lumBuf[cp] = clampByte(0.299 * r + 0.587 * g + 0.114 * b);
      maskAlpha[cp] = fitGarmentMask[fp]!;
      origLinearRgb[ri] = srgbToLinear(r);
      origLinearRgb[ri + 1] = srgbToLinear(g);
      origLinearRgb[ri + 2] = srgbToLinear(b);
      if (decontaminatedBaseLinearRgb) {
        recolorBaseLinearRgb[ri] = decontaminatedBaseLinearRgb[fri]!;
        recolorBaseLinearRgb[ri + 1] = decontaminatedBaseLinearRgb[fri + 1]!;
        recolorBaseLinearRgb[ri + 2] = decontaminatedBaseLinearRgb[fri + 2]!;
      }
    }
  }

  const maps = await computeGuidedTextileMaps(lumBuf, maskAlpha, canvasSize, canvasSize);
  const sourcePattern: TextilePattern = maps.detectedHeather ? 'HEATHER' : 'SOLID';

  const chestSamples: number[] = [];
  const sampleX0 = Math.max(0, Math.floor(offX + seedRect.x));
  const sampleX1 = Math.min(canvasSize, Math.ceil(offX + seedRect.x + seedRect.w));
  const sampleY0 = Math.max(0, Math.floor(offY + seedRect.y));
  const sampleY1 = Math.min(canvasSize, Math.ceil(offY + seedRect.y + seedRect.h));
  const sampleStep = Math.max(2, Math.round((sampleX1 - sampleX0) / 40));

  for (let y = sampleY0; y < sampleY1; y += sampleStep) {
    for (let x = sampleX0; x < sampleX1; x += sampleStep) {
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
    chestSamples.length > 0 ? Math.max(28, chestSamples[Math.floor(chestSamples.length / 2)]!) : 140;

  const hasValidHex = Boolean(input.colorHex && /^#[0-9A-Fa-f]{6}$/.test(input.colorHex));
  const targetHex = input.contrastSpec?.bodyHex ?? (hasValidHex ? input.colorHex! : '#FFFFFF');
  const [tr, tg, tb] = parseHexRgb(targetHex);
  const targetLinearRgb: readonly [number, number, number] = [
    srgbToLinear(tr),
    srgbToLinear(tg),
    srgbToLinear(tb),
  ];
  const targetLum =
    hasValidHex || input.contrastSpec ? (0.299 * tr + 0.587 * tg + 0.114 * tb) / 255 : 0.5;
  const [bgLinR, bgLinG, bgLinB] = STUDIO_BACKDROP_LINEAR_RGB;
  const targetPattern: TextilePattern = input.textilePattern ?? 'SOLID';

  if (!input.skipRecolor && input.patternSwatch) {
    const swatchRaw = await sharp(Buffer.from(input.patternSwatch.bytes))
      .toColorspace('srgb')
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    renderTiledPatternCanvasLinear({
      width: canvasSize,
      height: canvasSize,
      maskAlpha,
      maps,
      medianChestLum,
      swatchRgb: swatchRaw.data,
      swatchW: swatchRaw.info.width,
      swatchH: swatchRaw.info.height,
      ...(isScenePhoto ? { baseCanvasLinearRgb: recolorBaseLinearRgb } : {}),
      outLinearRgb,
    });
  } else if (!input.skipRecolor && (hasValidHex || input.contrastSpec)) {
    recolorCanvasLinear({
      width: canvasSize,
      height: canvasSize,
      maskAlpha,
      maps,
      medianChestLum,
      targetLinearRgb,
      targetLum,
      targetPattern: targetPattern === 'PATTERNED' ? 'SOLID' : targetPattern,
      sourcePattern,
      ...(isScenePhoto ? { baseCanvasLinearRgb: recolorBaseLinearRgb } : {}),
      outLinearRgb,
    });
  } else if (isScenePhoto) {
    outLinearRgb.set(origLinearRgb);
  } else {
    for (let p = 0; p < totalPixels; p++) {
      const ri = p * 3;
      const alpha = maskAlpha[p]! / 255;
      if (alpha <= 0.002) {
        outLinearRgb[ri] = bgLinR;
        outLinearRgb[ri + 1] = bgLinG;
        outLinearRgb[ri + 2] = bgLinB;
        continue;
      }
      const invAlpha = 1 - alpha;
      outLinearRgb[ri] = bgLinR * invAlpha + origLinearRgb[ri]! * alpha;
      outLinearRgb[ri + 1] = bgLinG * invAlpha + origLinearRgb[ri + 1]! * alpha;
      outLinearRgb[ri + 2] = bgLinB * invAlpha + origLinearRgb[ri + 2]! * alpha;
    }
  }

  return {
    canvasSize,
    maskAlpha,
    maps,
    medianChestLum,
    outLinearRgb,
    targetLum,
  };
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

    const refMeta = await sharp(Buffer.from(input.studioCompositeBytes)).rotate().metadata();
    const aspectRatio = pickNearestAspectRatio(refMeta.width ?? 1, refMeta.height ?? 1);

    const interaction = await ai.interactions.create({
      model: resolveImageModel(input.outputQuality),
      response_modalities: ['image'],
      response_format: {
        type: 'image',
        aspect_ratio: aspectRatio,
        image_size: '2K',
      },
      input: interactionInput,
    });

    const imageData = interaction.output_image?.data;
    if (!imageData) {
      throw new Error(
        `Gemini interaction ${interaction.id ?? 'unknown'} did not return an output_image.`,
      );
    }

    const rawBytes = Buffer.from(imageData, 'base64');
    const normalizedObj = await sharp(rawBytes)
      .resize(RENDER_TARGET_SIZE_PX, RENDER_TARGET_SIZE_PX, {
        fit: 'inside',
        kernel: 'lanczos3',
      })
      .webp({ quality: 95, smartSubsample: true })
      .toBuffer({ resolveWithObject: true });

    const contentHash = createHash('sha256').update(normalizedObj.data).digest('hex');

    return {
      bytes: normalizedObj.data,
      contentHash,
      widthPx: normalizedObj.info.width,
      heightPx: normalizedObj.info.height,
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
    const photos = input.referencePhotos.slice(0, 4);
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

    const colorDesc = input.colorName?.trim()
      ? `${input.colorName.trim()}${input.colorHex ? ` (${input.colorHex})` : ''}`
      : (input.colorHex ?? input.colorSlug ?? 'target colorway');

    const effectiveMode =
      input.resolutionMode ??
      (input.skipRecolor && (input.colorName?.trim() || input.colorHex)
        ? 'EXACT_PHOTO'
        : input.patternSwatch
          ? 'SWATCH_TRANSFER'
          : input.contrastSpec
            ? 'CONTRAST_SPLIT'
            : input.colorName?.trim() || input.colorHex
              ? 'SOLID_RECOLOR'
              : 'ORIGINAL');

    let swatchAttachment: { bytes: Buffer; mimeType: 'image/png' | 'image/jpeg' | 'image/webp'; label: string } | null = null;

    if (effectiveMode === 'EXACT_PHOTO') {
      promptLines.push(
        `PATTERN & COLOR PRESERVATION REQUIREMENT: The Product Reference Photo(s) ALREADY show the exact target "${colorDesc}" garment colorway and pattern. Do NOT recolor, alter, or simplify the fabric pattern, dye distribution, or seams. Place ONLY the Final Artwork Image accurately onto the garment, simulating realistic DTG print ink with opaque white underbase where needed over dark or patterned fabric.`,
      );
    } else if (effectiveMode === 'SWATCH_TRANSFER' && input.patternSwatch) {
      swatchAttachment = {
        bytes: Buffer.from(input.patternSwatch.bytes),
        mimeType: input.patternSwatch.mimeType,
        label: `Fabric Pattern Swatch Image (${input.patternSwatch.label}): Exact repeating textile pattern, colors, and scale to apply across the garment surface.`,
      };
      promptLines.push(
        `FABRIC PATTERN TRANSFER REQUIREMENT: Re-texture ONLY the garment/product surface using the exact textile pattern, color palette, motif density, and fabric texture shown in the attached Fabric Pattern Swatch Image ("${colorDesc}"). Follow natural garment folds, cylindrical torso/sleeve perspective, seams, collar ribbing, and studio shadows. Keep the background and printed artwork 100% unmodified.`,
      );
    } else if (effectiveMode === 'CONTRAST_SPLIT' && input.contrastSpec) {
      const splitPng = await buildSplitContrastSwatchPng(input.contrastSpec);
      swatchAttachment = {
        bytes: splitPng,
        mimeType: 'image/png',
        label: `Split Color Swatch Image: Left half = Body (${input.contrastSpec.bodyHex}), Right half = Contrast Accent (${input.contrastSpec.accentHex}).`,
      };
      promptLines.push(
        `TWO-TONE CONTRAST GARMENT REQUIREMENT: Recolor the garment using the attached Split Color Swatch (Left = Body ${input.contrastSpec.bodyHex}, Right = Contrast Accent ${input.contrastSpec.accentHex}). Apply Body color (${input.contrastSpec.bodyHex}) strictly to the main torso panel, and apply Contrast Accent color (${input.contrastSpec.accentHex}) strictly to the ${describeContrastZone(input.contrastSpec.accentZone)} cleanly along seam boundaries. Keep seams, folds, background, and printed artwork 100% unmodified.`,
      );
    } else if (effectiveMode === 'SOLID_RECOLOR') {
      if (input.colorHex && /^#[0-9A-Fa-f]{6}$/.test(input.colorHex)) {
        const solidPng = await buildSolidSwatchPng(input.colorHex);
        swatchAttachment = {
          bytes: solidPng,
          mimeType: 'image/png',
          label: 'Target Color Swatch Image: Exact solid target color for the product surface.',
        };
      }
      promptLines.push(
        `COLOR RECOLORING REQUIREMENT: Recolor ONLY the product/garment surface to ${colorDesc} (${describeTextileFinish(input.textilePattern)})${swatchAttachment ? ' matching the attached Target Color Swatch image' : ''}. Preserve natural fabric folds, shadows, seams, background, and lighting, and keep the printed artwork colors 100% unmodified.`,
      );
    } else {
      promptLines.push('Keep the product color matching the Product Reference Photos.');
    }

    if (input.scenePreset) {
      promptLines.push(SCENE_PROMPTS[input.scenePreset]);
    } else if (effectiveMode === 'ORIGINAL' || effectiveMode === 'EXACT_PHOTO') {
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

    const hasGuides = guides.length > 0;
    const hasSyntheticGuide = guides.some((g) => g.isSynthetic === true);

    if (!hasGuides) {
      const anatomicalGuidance = getAnatomicalPlacementGuidance(
        input.category,
        input.placement,
        input.visualCalibration?.region.anchorMode,
      );
      promptLines.push(
        `Attachments (${photos.length} Product Reference Photo(s) and 1 Final Artwork Image):`,
        ...photos.map(
          (p, idx) =>
            `- Product Reference Photo ${idx + 1} (${p.view}): ${p.label}${p.notes ? ` — ${p.notes}` : ''}`,
        ),
        ...(swatchAttachment ? [`- ${swatchAttachment.label}`] : []),
        '- Final Image: The print artwork to place onto the product.',
        `No supplier print guide was provided. Anatomical placement requirement: ${anatomicalGuidance}`,
        'Strict rules: Place the artwork accurately on the Product Reference Photo(s) following the anatomical placement requirement and target print size. Preserve 100% of the artwork shapes, colors, and typography without hallucinating extra text. Blend ink realistically into the fabric/surface texture, seams, and lighting. Do NOT draw guide boxes, measurement numbers, arrows, or ruler lines on the final mockup.',
      );
    } else if (hasSyntheticGuide) {
      promptLines.push(
        `Attachments (${photos.length} Product Reference Photo(s), ${guides.length} Synthetic Visual Calibration Guide(s), and 1 Final Artwork Image):`,
        ...photos.map(
          (p, idx) =>
            `- Product Reference Photo ${idx + 1} (${p.view}): ${p.label}${p.notes ? ` — ${p.notes}` : ''}`,
        ),
        ...guides.map((g, idx) =>
          g.isSynthetic
            ? `- Synthetic Visual Calibration Guide ${idx + 1}: ${g.summary}`
            : `- Print Placement Guide ${idx + 1} (${g.filename}): ${g.summary}`,
        ),
        ...(swatchAttachment ? [`- ${swatchAttachment.label}`] : []),
        '- Final Image: The print artwork to place onto the product.',
        'SYNTHETIC VISUAL CALIBRATION GUIDE REQUIREMENT: The annotated overlay marks the exact cyan dashed printable rectangle and any amber NO-PRINT exclusion zones on the reference photo. Fit the artwork strictly inside the cyan printable rectangle (avoiding amber exclusion zones) and completely strip all dashed borders, crosshairs, hatch marks, and dimension labels from the final photorealistic mockup. Preserve 100% of the artwork shapes, colors, and typography without hallucinating extra text, and blend ink realistically into the fabric/surface texture, seams, and lighting.',
      );
    } else {
      promptLines.push(
        `Attachments (${photos.length} Product Reference Photo(s), ${guides.length} Print Guide(s), and 1 Final Artwork Image):`,
        ...photos.map(
          (p, idx) =>
            `- Product Reference Photo ${idx + 1} (${p.view}): ${p.label}${p.notes ? ` — ${p.notes}` : ''}`,
        ),
        ...guides.map(
          (g, idx) => `- Print Placement Guide ${idx + 1} (${g.filename}): ${g.summary}`,
        ),
        ...(swatchAttachment ? [`- ${swatchAttachment.label}`] : []),
        '- Final Image: The print artwork to place onto the product.',
        'Strict rules: Place the artwork at the exact position, orientation, and relative scale indicated by the Print Guides and Product Reference Photos. Preserve 100% of the artwork shapes, colors, and typography without hallucinating extra text. Blend ink realistically into the fabric/surface texture, seams, and lighting. Do NOT draw guide boxes, measurement numbers, arrows, or ruler lines on the final mockup.',
      );
    }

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

    if (swatchAttachment) {
      interactionInput.push({
        type: 'image',
        data: swatchAttachment.bytes.toString('base64'),
        mime_type: swatchAttachment.mimeType,
      });
    }

    interactionInput.push({
      type: 'image',
      data: Buffer.from(input.artworkBytes).toString('base64'),
      mime_type: input.artworkMimeType,
    });

    const primaryRef = photos[0];
    const refMeta = primaryRef
      ? await sharp(Buffer.from(primaryRef.bytes)).rotate().metadata()
      : null;
    const aspectRatio = pickNearestAspectRatio(refMeta?.width ?? 1, refMeta?.height ?? 1);

    const interaction = await ai.interactions.create({
      model: resolveImageModel(input.outputQuality),
      response_modalities: ['image'],
      response_format: {
        type: 'image',
        aspect_ratio: aspectRatio,
        image_size: '2K',
      },
      input: interactionInput,
    });

    const imageData = interaction.output_image?.data;
    if (!imageData) {
      throw new Error(
        `Gemini interaction ${interaction.id ?? 'unknown'} did not return an output_image.`,
      );
    }

    const rawBytes = Buffer.from(imageData, 'base64');
    const normalizedObj = await sharp(rawBytes)
      .resize(RENDER_TARGET_SIZE_PX, RENDER_TARGET_SIZE_PX, {
        fit: 'inside',
        kernel: 'lanczos3',
      })
      .webp({ quality: 95, smartSubsample: true })
      .toBuffer({ resolveWithObject: true });

    const contentHash = createHash('sha256').update(normalizedObj.data).digest('hex');

    return {
      bytes: normalizedObj.data,
      contentHash,
      widthPx: normalizedObj.info.width,
      heightPx: normalizedObj.info.height,
      mimeType: 'image/webp',
    };
  }

  public async synthesizePatternedBlank(
    input: SynthesizePatternedBlankPortInput,
  ): Promise<RenderedImageResult> {
    if (this.mode === 'mock') {
      const surface = await prepareMockGarmentSurface({
        photoBytes: input.basePhoto.bytes,
        category: input.category,
        skipRecolor: false,
        ...(input.colorHex !== undefined ? { colorHex: input.colorHex } : {}),
        textilePattern: input.textilePattern,
        patternSwatch: input.patternSwatch ?? null,
        ...(input.contrastSpec !== undefined ? { contrastSpec: input.contrastSpec } : {}),
      });

      const totalPixels = surface.canvasSize * surface.canvasSize;
      const outRgb = new Uint8Array(totalPixels * 3);
      for (let i = 0; i < totalPixels * 3; i++) {
        outRgb[i] = linearToSrgb(surface.outLinearRgb[i]!);
      }

      const bytes = await sharp(outRgb, {
        raw: { width: surface.canvasSize, height: surface.canvasSize, channels: 3 },
      })
        .webp({ quality: 95, smartSubsample: true, effort: 2 })
        .toBuffer();

      const contentHash = createHash('sha256').update(bytes).digest('hex');
      return {
        bytes,
        contentHash,
        widthPx: surface.canvasSize,
        heightPx: surface.canvasSize,
        mimeType: 'image/webp',
      };
    }

    if (!this.apiKey) {
      throw new Error(
        `GEMINI_API_KEY is required when PROVIDER_MODE=${this.mode} for patterned blank synthesis.`,
      );
    }

    const ai = new GoogleGenAI({ apiKey: this.apiKey });
    const promptLines: string[] = [
      `Create a clean unprinted studio blank photograph of this ${input.category} (${input.view} view) in colorway "${input.colorName}".`,
      'Preserve the exact garment silhouette, pose, camera framing, collar shape, seams, creases, lighting, and studio background from Reference Image 1.',
      'Do NOT add any printed artwork, logos, or text onto the garment.',
    ];

    let swatchAttachment: { bytes: Buffer; mimeType: 'image/png' | 'image/jpeg' | 'image/webp' } | null =
      null;

    if (input.patternSwatch) {
      swatchAttachment = {
        bytes: Buffer.from(input.patternSwatch.bytes),
        mimeType: input.patternSwatch.mimeType,
      };
      promptLines.push(
        `Apply the exact repeating textile pattern, colors, motif scale, and fabric grain from Image 2 ("${input.patternSwatch.label}") across the garment surface following natural folds and seams.`,
      );
    } else if (input.contrastSpec) {
      swatchAttachment = {
        bytes: await buildSplitContrastSwatchPng(input.contrastSpec),
        mimeType: 'image/png',
      };
      promptLines.push(
        `Apply the Split Color Swatch in Image 2: Body color (${input.contrastSpec.bodyHex}) strictly on the main torso, and Contrast Accent (${input.contrastSpec.accentHex}) strictly on the ${describeContrastZone(input.contrastSpec.accentZone)} along seam lines.`,
      );
    } else if (input.colorHex && /^#[0-9A-Fa-f]{6}$/.test(input.colorHex)) {
      swatchAttachment = {
        bytes: await buildSolidSwatchPng(input.colorHex),
        mimeType: 'image/png',
      };
      promptLines.push(
        `Recolor the garment surface to ${input.colorName} (${input.colorHex}, ${describeTextileFinish(input.textilePattern)}) matching Image 2.`,
      );
    }

    if (input.customPrompt?.trim()) {
      promptLines.push(`Additional instructions: ${input.customPrompt.trim()}.`);
    }

    const interactionInput: Array<
      | { type: 'text'; text: string }
      | {
          type: 'image';
          data: string;
          mime_type: 'image/png' | 'image/jpeg' | 'image/webp';
        }
    > = [
      { type: 'text', text: promptLines.join('\n') },
      {
        type: 'image',
        data: Buffer.from(input.basePhoto.bytes).toString('base64'),
        mime_type: input.basePhoto.mimeType,
      },
    ];
    if (swatchAttachment) {
      interactionInput.push({
        type: 'image',
        data: swatchAttachment.bytes.toString('base64'),
        mime_type: swatchAttachment.mimeType,
      });
    }

    const refMeta = await sharp(Buffer.from(input.basePhoto.bytes)).rotate().metadata();
    const aspectRatio = pickNearestAspectRatio(refMeta.width ?? 1, refMeta.height ?? 1);

    const interaction = await ai.interactions.create({
      model: resolveImageModel(input.outputQuality),
      response_modalities: ['image'],
      response_format: {
        type: 'image',
        aspect_ratio: aspectRatio,
        image_size: '2K',
      },
      input: interactionInput,
    });

    const imageData = interaction.output_image?.data;
    if (!imageData) {
      throw new Error(
        `Gemini interaction ${interaction.id ?? 'unknown'} did not return an output_image.`,
      );
    }

    const rawBytes = Buffer.from(imageData, 'base64');
    const normalizedObj = await sharp(rawBytes)
      .resize(RENDER_TARGET_SIZE_PX, RENDER_TARGET_SIZE_PX, {
        fit: 'inside',
        kernel: 'lanczos3',
      })
      .webp({ quality: 95, smartSubsample: true })
      .toBuffer({ resolveWithObject: true });

    const contentHash = createHash('sha256').update(normalizedObj.data).digest('hex');

    return {
      bytes: normalizedObj.data,
      contentHash,
      widthPx: normalizedObj.info.width,
      heightPx: normalizedObj.info.height,
      mimeType: 'image/webp',
    };
  }

  private async generateGuidedMockScene(
    input: GenerateGuidedMockupInput,
  ): Promise<RenderedImageResult> {
    const primaryPhoto = input.referencePhotos[0]!;
    const viewNorm = input.view.trim().toLowerCase();
    const skipRecolor =
      input.skipRecolor === true ||
      input.resolutionMode === 'EXACT_PHOTO' ||
      input.resolutionMode === 'ORIGINAL' ||
      (input.textilePattern === 'PATTERNED' &&
        !input.patternSwatch &&
        !input.contrastSpec);

    const surface = await prepareMockGarmentSurface({
      photoBytes: primaryPhoto.bytes,
      category: input.category,
      skipRecolor,
      ...(input.colorHex !== undefined ? { colorHex: input.colorHex } : {}),
      ...(input.textilePattern !== undefined ? { textilePattern: input.textilePattern } : {}),
      patternSwatch: input.patternSwatch ?? null,
      ...(input.contrastSpec !== undefined ? { contrastSpec: input.contrastSpec } : {}),
      ...(input.visualCalibration ? { visualCalibration: input.visualCalibration } : {}),
    });

    const { canvasSize, maskAlpha, maps, medianChestLum, outLinearRgb, targetLum } = surface;
    const canvasScale = canvasSize / 1000;
    const totalPixels = canvasSize * canvasSize;

    const isSmallZone =
      viewNorm.includes('sleeve') ||
      viewNorm.includes('neck') ||
      input.placement.startsWith('sleeve') ||
      input.placement.startsWith('neck');

    let targetW: number;
    let targetH: number;
    let left: number;
    let top: number;
    let resizedArtworkRaw: Buffer;

    if (input.visualCalibration?.region) {
      const region = input.visualCalibration.region;
      const origMeta = await sharp(Buffer.from(primaryPhoto.bytes)).rotate().metadata();
      const origW = Math.max(1, origMeta.width ?? canvasSize);
      const origH = Math.max(1, origMeta.height ?? canvasSize);
      const fitScale = Math.min(canvasSize / origW, canvasSize / origH);
      const fitW = origW * fitScale;
      const fitH = origH * fitScale;
      const offX = (canvasSize - fitW) / 2;
      const offY = (canvasSize - fitH) / 2;

      const boxLeft = Math.round(offX + region.xNorm * fitW);
      const boxTop = Math.round(offY + region.yNorm * fitH);
      const boxW = Math.max(24, Math.round(region.widthNorm * fitW));
      const boxH = Math.max(24, Math.round(region.heightNorm * fitH));

      const artMeta = await sharp(Buffer.from(input.artworkBytes)).metadata();
      const artAspect =
        artMeta.width && artMeta.height && artMeta.height > 0
          ? artMeta.width / artMeta.height
          : (input.widthInches && input.heightInches && input.heightInches > 0
              ? input.widthInches / input.heightInches
              : 1);

      if (boxW / boxH >= artAspect) {
        targetH = boxH;
        targetW = Math.max(16, Math.round(boxH * artAspect));
      } else {
        targetW = boxW;
        targetH = Math.max(16, Math.round(boxW / artAspect));
      }

      left = Math.round(boxLeft + (boxW - targetW) / 2);
      if (region.anchorMode === 'TOP_CENTER') {
        top = boxTop;
      } else if (region.anchorMode === 'BOTTOM_CENTER') {
        top = boxTop + boxH - targetH;
      } else {
        top = Math.round(boxTop + (boxH - targetH) / 2);
      }

      resizedArtworkRaw = await sharp(Buffer.from(input.artworkBytes))
        .toColorspace('srgb')
        .ensureAlpha()
        .resize(targetW, targetH, {
          fit: 'contain',
          kernel: 'lanczos3',
          background: { r: 0, g: 0, b: 0, alpha: 0 },
        })
        .raw()
        .toBuffer();
    } else {
      const maxArtW = isSmallZone ? 350 : 700;
      const maxArtH = isSmallZone ? 350 : 860;
      const widthIn = input.widthInches && input.widthInches > 0 ? input.widthInches : 12;
      const heightIn = input.heightInches && input.heightInches > 0 ? input.heightInches : 16;
      const ratio = widthIn / heightIn;
      targetW =
        ratio >= maxArtW / maxArtH ? maxArtW : Math.max(120, Math.round(maxArtH * ratio));
      targetH =
        ratio >= maxArtW / maxArtH ? Math.max(120, Math.round(maxArtW / ratio)) : maxArtH;

      resizedArtworkRaw = await sharp(Buffer.from(input.artworkBytes))
        .toColorspace('srgb')
        .ensureAlpha()
        .resize(targetW, targetH, {
          fit: 'contain',
          kernel: 'lanczos3',
          background: { r: 0, g: 0, b: 0, alpha: 0 },
        })
        .raw()
        .toBuffer();

      left = Math.round((canvasSize - targetW) / 2);
      top = isSmallZone
        ? Math.round(canvasSize * 0.34)
        : viewNorm === 'back'
          ? Math.round(canvasSize * 0.25)
          : Math.round(canvasSize * 0.28);
    }

    const isPatternedSubstrate =
      input.textilePattern === 'PATTERNED' || Boolean(input.patternSwatch);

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
        const edgeFade =
          ax === 0 || ax === targetW - 1 || ay === 0 || ay === targetH - 1 ? 0.72 : 1;
        const artAlpha = (resizedArtworkRaw[ai + 3]! / 255) * gAlpha * edgeFade;
        if (artAlpha <= 0.002) continue;

        const [inkR, inkG, inkB] = blendDtgInkPixelLinear({
          artR: resizedArtworkRaw[ai]!,
          artG: resizedArtworkRaw[ai + 1]!,
          artB: resizedArtworkRaw[ai + 2]!,
          targetLum: isPatternedSubstrate ? 0.22 : targetLum,
          smoothFoldL: maps.smoothFoldBuf[p]!,
          seamDetail: maps.seamDetailBuf[p]!,
          medianChestLum,
          hasWhiteUnderbase: isPatternedSubstrate,
          foldDampening: isPatternedSubstrate && skipRecolor ? 0.7 : 0,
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
