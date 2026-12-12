import { createHash } from 'node:crypto';
import type {
  BlankCategory,
  BlankGeometryCalibrationDto,
  StudioBlankBaseDto,
  StudioPrintZoneDto,
  TextilePattern,
} from '@cilqe/generated-types';
import sharp from 'sharp';
import type {
  MockupCompositorPort,
  RenderStudioCompositeInput,
  RenderedImageResult,
} from '../../../domain/ports/mockup-compositor.port.js';
import type { ObjectStoragePort } from '../../../domain/ports/object-storage.port.js';
import {
  type GuidedTextileMaps,
  RENDER_TARGET_SIZE_PX,
  STUDIO_BACKDROP_LINEAR_RGB,
  blendDtgInkFromLinear,
  clampByte,
  clampVal,
  computeGuidedTextileMaps,
  fitPrintBoxInZone,
  linearToSrgb,
  parseHexRgb,
  recolorCanvasLinear,
  renderTiledPatternCanvasLinear,
  srgbToLinear,
} from './textile-recolor.js';

const MAX_CACHE_ENTRIES = 16;

const RGSS_OFFSETS: readonly (readonly [number, number])[] = [
  [-0.375, -0.125],
  [0.125, -0.375],
  [0.375, 0.125],
  [-0.125, 0.375],
];

interface DecodedBlankAssetPack {
  readonly width: number;
  readonly height: number;
  readonly sourceWidth: number;
  readonly scaleFactor: number;
  readonly baseRgb: Uint8Array;
  readonly maskAlpha: Uint8Array;
  readonly maps: GuidedTextileMaps;
  readonly medianChestLum: number;
}

function darkenHex(hex: string, factor: number): string {
  const clean = hex.replace('#', '');
  const r = Math.max(0, Math.min(255, Math.round(parseInt(clean.slice(0, 2), 16) * factor)));
  const g = Math.max(0, Math.min(255, Math.round(parseInt(clean.slice(2, 4), 16) * factor)));
  const b = Math.max(0, Math.min(255, Math.round(parseInt(clean.slice(4, 6), 16) * factor)));
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

function buildStudioSilhouetteSvg(
  category: BlankCategory,
  view: string,
  colorHex: string,
  size: number,
): string {
  const stroke = darkenHex(colorHex, 0.72);
  const shade = darkenHex(colorHex, 0.88);

  let shapeSvg: string;
  switch (category) {
    case 't-shirt':
      shapeSvg =
        view === 'back'
          ? `<path d="M360,180 L470,150 Q600,175 730,150 L840,180 L1020,330 L910,470 L835,410 L835,1030 L365,1030 L365,410 L290,470 L180,330 Z" fill="${colorHex}" stroke="${stroke}" stroke-width="6"/>`
          : `<path d="M360,180 L470,150 Q600,235 730,150 L840,180 L1020,330 L910,470 L835,410 L835,1030 L365,1030 L365,410 L290,470 L180,330 Z" fill="${colorHex}" stroke="${stroke}" stroke-width="6"/>
             <path d="M470,150 Q600,235 730,150" fill="none" stroke="${shade}" stroke-width="14"/>`;
      break;
    case 'hoodie':
      shapeSvg = `<path d="M380,210 Q600,80 820,210 L1030,360 L920,510 L840,450 L840,1040 L360,1040 L360,450 L280,510 L170,360 Z" fill="${colorHex}" stroke="${stroke}" stroke-width="6"/>
        <ellipse cx="600" cy="215" rx="135" ry="65" fill="${shade}" stroke="${stroke}" stroke-width="4"/>`;
      break;
    case 'mug':
      shapeSvg = `<path d="M810,370 C940,370 960,720 810,720" fill="none" stroke="${stroke}" stroke-width="44" stroke-linecap="round"/>
        <path d="M810,370 C940,370 960,720 810,720" fill="none" stroke="${colorHex}" stroke-width="32" stroke-linecap="round"/>
        <rect x="270" y="250" width="560" height="700" rx="48" fill="${colorHex}" stroke="${stroke}" stroke-width="6"/>
        <ellipse cx="550" cy="255" rx="280" ry="38" fill="${shade}" stroke="${stroke}" stroke-width="4"/>`;
      break;
    case 'poster':
      shapeSvg = `<rect x="195" y="95" width="810" height="1010" rx="8" fill="#1e293b"/>
        <rect x="220" y="120" width="760" height="960" fill="${colorHex}" stroke="${stroke}" stroke-width="4"/>`;
      break;
    case 'tote':
      shapeSvg = `<path d="M450,350 C450,140 750,140 750,350" fill="none" stroke="${stroke}" stroke-width="28" stroke-linecap="round"/>
        <path d="M450,350 C450,140 750,140 750,350" fill="none" stroke="${colorHex}" stroke-width="20" stroke-linecap="round"/>
        <rect x="310" y="340" width="580" height="680" rx="16" fill="${colorHex}" stroke="${stroke}" stroke-width="6"/>`;
      break;
    case 'phone-case':
      shapeSvg = `<rect x="360" y="130" width="480" height="940" rx="68" fill="${colorHex}" stroke="${stroke}" stroke-width="8"/>
        <rect x="405" y="175" width="135" height="135" rx="28" fill="${shade}" stroke="${stroke}" stroke-width="4"/>`;
      break;
    case 'pillow':
      shapeSvg = `<rect x="190" y="190" width="820" height="820" rx="90" fill="${colorHex}" stroke="${stroke}" stroke-width="8"/>`;
      break;
    default:
      shapeSvg = `<rect x="220" y="220" width="760" height="760" rx="32" fill="${colorHex}" stroke="${stroke}" stroke-width="6"/>`;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
    <defs>
      <radialGradient id="studioBg" cx="50%" cy="42%" r="65%">
        <stop offset="0%" stop-color="#f8fafc"/>
        <stop offset="100%" stop-color="#cbd5e1"/>
      </radialGradient>
    </defs>
    <rect width="${size}" height="${size}" fill="url(#studioBg)"/>
    ${shapeSvg}
  </svg>`;
}

function computeMedianChestLuminance(
  smoothFoldBuf: Float32Array,
  maskAlpha: Uint8Array,
  width: number,
  height: number,
  scaledPrintZone: StudioPrintZoneDto,
): number {
  const xStart = Math.max(0, Math.min(width - 1, Math.round(scaledPrintZone.xPx)));
  const xEnd = Math.max(
    xStart + 1,
    Math.min(width, Math.round(scaledPrintZone.xPx + scaledPrintZone.widthPx)),
  );
  const yStart = Math.max(0, Math.min(height - 1, Math.round(scaledPrintZone.yPx)));
  const yEnd = Math.max(
    yStart + 1,
    Math.min(height, Math.round(scaledPrintZone.yPx + scaledPrintZone.heightPx)),
  );

  const samples: number[] = [];
  for (let y = yStart; y < yEnd; y += 6) {
    const rowOff = y * width;
    for (let x = xStart; x < xEnd; x += 6) {
      const p = rowOff + x;
      if (maskAlpha[p]! > 128) {
        samples.push(smoothFoldBuf[p]!);
      }
    }
  }
  if (samples.length === 0) {
    for (let p = 0; p < smoothFoldBuf.length; p += 32) {
      if (maskAlpha[p]! > 128) samples.push(smoothFoldBuf[p]!);
    }
  }
  if (samples.length === 0) return 140;
  samples.sort((a, b) => a - b);
  return Math.max(32, samples[Math.floor(samples.length / 2)]!);
}

function computeZoneSubstrateMetrics(
  baseRgb: Uint8Array,
  maskAlpha: Uint8Array,
  width: number,
  height: number,
  scaledPrintZone: StudioPrintZoneDto,
): { medianLum: number; lumStdDev: number } {
  const xStart = Math.max(0, Math.min(width - 1, Math.round(scaledPrintZone.xPx)));
  const xEnd = Math.max(
    xStart + 1,
    Math.min(width, Math.round(scaledPrintZone.xPx + scaledPrintZone.widthPx)),
  );
  const yStart = Math.max(0, Math.min(height - 1, Math.round(scaledPrintZone.yPx)));
  const yEnd = Math.max(
    yStart + 1,
    Math.min(height, Math.round(scaledPrintZone.yPx + scaledPrintZone.heightPx)),
  );

  const lums: number[] = [];
  for (let y = yStart; y < yEnd; y += 8) {
    const rowOff = y * width;
    for (let x = xStart; x < xEnd; x += 8) {
      const p = rowOff + x;
      if (maskAlpha[p]! > 160) {
        const ri = p * 3;
        const l =
          (0.299 * baseRgb[ri]! + 0.587 * baseRgb[ri + 1]! + 0.114 * baseRgb[ri + 2]!) / 255;
        lums.push(l);
      }
    }
  }
  if (lums.length === 0) {
    return { medianLum: 0.25, lumStdDev: 0.15 };
  }
  let sum = 0;
  for (const l of lums) sum += l;
  const mean = sum / lums.length;
  let sq = 0;
  for (const l of lums) {
    const d = l - mean;
    sq += d * d;
  }
  lums.sort((a, b) => a - b);
  return {
    medianLum: lums[Math.floor(lums.length / 2)]!,
    lumStdDev: Math.sqrt(sq / lums.length),
  };
}

function buildPremulLinearArtwork(
  artRaw: Buffer,
  workW: number,
  workH: number,
): Float32Array {
  const total = workW * workH;
  const premul = new Float32Array(total * 4);
  for (let p = 0; p < total; p++) {
    const i = p * 4;
    const a = artRaw[i + 3]! / 255;
    if (a <= 0) continue;
    premul[i] = srgbToLinear(artRaw[i]!) * a;
    premul[i + 1] = srgbToLinear(artRaw[i + 1]!) * a;
    premul[i + 2] = srgbToLinear(artRaw[i + 2]!) * a;
    premul[i + 3] = a;
  }
  return premul;
}

export class SharpMockupCompositorAdapter implements MockupCompositorPort {
  private readonly cache = new Map<string, DecodedBlankAssetPack>();

  public constructor(private readonly objectStorage?: ObjectStoragePort) {}

  public async renderStudioComposite(
    input: RenderStudioCompositeInput,
  ): Promise<RenderedImageResult> {
    if (
      this.objectStorage &&
      input.studioBase.assetPackKeys &&
      input.studioBase.tintMode !== 'SVG'
    ) {
      const pack = await this.loadAssetPack(input.studioBase);
      if (pack) {
        return this.renderPhotorealComposite(input, pack);
      }
    }

    return this.renderSvgComposite(input);
  }

  private async loadAssetPack(
    studioBase: StudioBlankBaseDto,
  ): Promise<DecodedBlankAssetPack | null> {
    if (!this.objectStorage || !studioBase.assetPackKeys) return null;

    const cacheKey = `${studioBase.id}:${studioBase.calibrationVersion ?? 1}`;
    const cached = this.cache.get(cacheKey);
    if (cached) {
      this.cache.delete(cacheKey);
      this.cache.set(cacheKey, cached);
      return cached;
    }

    const keys = studioBase.assetPackKeys;
    const [baseObj, maskObj, dispObj, lightObj] = await Promise.all([
      this.objectStorage.getObject(keys.baseImageKey),
      this.objectStorage.getObject(keys.maskImageKey),
      this.objectStorage.getObject(keys.displacementMapKey),
      this.objectStorage.getObject(keys.lightingMapKey),
    ]);
    if (!baseObj || !maskObj || !dispObj || !lightObj) {
      return null;
    }

    const [baseMeta, maskMeta] = await Promise.all([
      sharp(Buffer.from(baseObj.body)).metadata(),
      sharp(Buffer.from(maskObj.body)).metadata(),
    ]);
    const sourceWidth = baseMeta.width ?? 0;
    const sourceHeight = baseMeta.height ?? 0;
    if (
      sourceWidth <= 0 ||
      sourceHeight <= 0 ||
      maskMeta.width !== sourceWidth ||
      maskMeta.height !== sourceHeight
    ) {
      return null;
    }

    const renderWidth = RENDER_TARGET_SIZE_PX;
    const renderHeight = RENDER_TARGET_SIZE_PX;
    const scaleFactor = renderWidth / sourceWidth;
    const needsUpscale = sourceWidth !== renderWidth || sourceHeight !== renderHeight;

    let basePipeline = sharp(Buffer.from(baseObj.body)).toColorspace('srgb').removeAlpha();
    let maskPipeline = sharp(Buffer.from(maskObj.body)).toColorspace('b-w');
    if (needsUpscale) {
      basePipeline = basePipeline.resize(renderWidth, renderHeight, { kernel: 'lanczos3' });
      maskPipeline = maskPipeline
        .resize(renderWidth, renderHeight, { kernel: 'lanczos3' })
        .blur(0.85);
    }

    const [baseRaw, maskRaw] = await Promise.all([
      basePipeline.raw().toBuffer({ resolveWithObject: true }),
      maskPipeline.raw().toBuffer({ resolveWithObject: true }),
    ]);

    const baseRgb = new Uint8Array(baseRaw.data);
    const maskAlpha = new Uint8Array(maskRaw.data);
    const totalPixels = renderWidth * renderHeight;

    // Decontaminate white background fringe on semi-transparent border pixels before extracting luminance
    const baseLum = new Uint8Array(totalPixels);
    for (let p = 0; p < totalPixels; p++) {
      const ri = p * 3;
      const a = maskAlpha[p]! / 255;
      let r = baseRgb[ri]!;
      let g = baseRgb[ri + 1]!;
      let b = baseRgb[ri + 2]!;
      if (a > 0.1 && a < 0.98) {
        r = clampByte((r - 255 * (1 - a)) / a);
        g = clampByte((g - 255 * (1 - a)) / a);
        b = clampByte((b - 255 * (1 - a)) / a);
      }
      baseLum[p] = clampByte(0.299 * r + 0.587 * g + 0.114 * b);
    }

    // Always compute full-precision Float32 guided maps on cache miss (decoupled from calibrationVersion)
    const maps = await computeGuidedTextileMaps(baseLum, maskAlpha, renderWidth, renderHeight);

    const scaledZone: StudioPrintZoneDto = {
      xPx: studioBase.printZone.xPx * scaleFactor,
      yPx: studioBase.printZone.yPx * scaleFactor,
      widthPx: studioBase.printZone.widthPx * scaleFactor,
      heightPx: studioBase.printZone.heightPx * scaleFactor,
      rotationDeg: studioBase.printZone.rotationDeg,
    };

    const pack: DecodedBlankAssetPack = {
      width: renderWidth,
      height: renderHeight,
      sourceWidth,
      scaleFactor,
      baseRgb,
      maskAlpha,
      maps,
      medianChestLum: computeMedianChestLuminance(
        maps.smoothFoldBuf,
        maskAlpha,
        renderWidth,
        renderHeight,
        scaledZone,
      ),
    };

    if (this.cache.size >= MAX_CACHE_ENTRIES) {
      const oldestKey = this.cache.keys().next().value;
      if (oldestKey !== undefined) {
        this.cache.delete(oldestKey);
      }
    }
    this.cache.set(cacheKey, pack);
    return pack;
  }

  private async renderPhotorealComposite(
    input: RenderStudioCompositeInput,
    pack: DecodedBlankAssetPack,
  ): Promise<RenderedImageResult> {
    const { width, height, scaleFactor, baseRgb, maskAlpha, maps, medianChestLum } = pack;
    const sf = scaleFactor;
    const canvasScale = width / 1000;
    const tintMode = input.studioBase.tintMode ?? 'RECOLOR';
    const sourcePattern: TextilePattern =
      input.studioBase.textilePattern ?? (maps.detectedHeather ? 'HEATHER' : 'SOLID');
    const textilePattern: TextilePattern = input.textilePattern ?? sourcePattern;
    const isLegacyCalibration = (input.studioBase.calibrationVersion ?? 1) < 3;

    const rawCal: BlankGeometryCalibrationDto = input.studioBase.geometryCalibration ?? {
      centerXSlope: 0,
      centerXIntercept: pack.sourceWidth / 2,
      widthSlope: 0,
      widthIntercept: pack.sourceWidth * 0.56,
      refWidthPx: pack.sourceWidth * 0.56,
      drapeCurveFactor: 0,
      wrinkleScalePx: 1.8,
      inkProfile: 'AUTO',
    };

    const lightingPack =
      input.lightingSourceBase &&
      input.lightingSourceBase.id !== input.studioBase.id &&
      input.lightingSourceBase.assetPackKeys
        ? await this.loadAssetPack(input.lightingSourceBase)
        : null;
    const hasBorrowedLighting = lightingPack !== null;
    const activeMaps = lightingPack ? lightingPack.maps : maps;
    const activeMedianChestLum = lightingPack ? lightingPack.medianChestLum : medianChestLum;
    const isUnborrowedPatterned =
      tintMode === 'NONE' && textilePattern === 'PATTERNED' && !hasBorrowedLighting;

    const rawWrinkle = isLegacyCalibration
      ? Math.min(rawCal.wrinkleScalePx * sf, 2.4 * (width / 1200))
      : rawCal.wrinkleScalePx * sf;

    const cal: BlankGeometryCalibrationDto = {
      centerXSlope: rawCal.centerXSlope,
      centerXIntercept: rawCal.centerXIntercept * sf,
      widthSlope: clampVal(rawCal.widthSlope, -0.02, 0.015),
      widthIntercept: rawCal.widthIntercept * sf,
      refWidthPx: Math.max(100, rawCal.refWidthPx * sf),
      drapeCurveFactor: rawCal.drapeCurveFactor,
      wrinkleScalePx: isUnborrowedPatterned ? Math.min(rawWrinkle, 0.75 * sf) : rawWrinkle,
      inkProfile: rawCal.inkProfile,
    };

    const [tr, tg, tb] = parseHexRgb(input.colorHex);
    const targetLinearRgb: readonly [number, number, number] = [
      srgbToLinear(tr),
      srgbToLinear(tg),
      srgbToLinear(tb),
    ];
    const targetLum = (0.299 * tr + 0.587 * tg + 0.114 * tb) / 255;

    const [bgLinR, bgLinG, bgLinB] = STUDIO_BACKDROP_LINEAR_RGB;
    const totalPixels = width * height;
    const canvasLinearRgb = new Float32Array(totalPixels * 3);

    // Step 1: Linear-light garment recoloring, seamless swatch tiling, or decontaminated NONE compositing
    if (tintMode === 'NONE') {
      for (let p = 0; p < totalPixels; p++) {
        const ri = p * 3;
        const alpha = maskAlpha[p]! / 255;
        if (alpha <= 0.002) {
          canvasLinearRgb[ri] = bgLinR;
          canvasLinearRgb[ri + 1] = bgLinG;
          canvasLinearRgb[ri + 2] = bgLinB;
          continue;
        }
        let r = baseRgb[ri]!;
        let g = baseRgb[ri + 1]!;
        let b = baseRgb[ri + 2]!;
        if (alpha > 0.08 && alpha < 0.98) {
          r = clampByte((r - 255 * (1 - alpha)) / alpha);
          g = clampByte((g - 255 * (1 - alpha)) / alpha);
          b = clampByte((b - 255 * (1 - alpha)) / alpha);
        }
        const invAlpha = 1 - alpha;
        canvasLinearRgb[ri] = bgLinR * invAlpha + srgbToLinear(r) * alpha;
        canvasLinearRgb[ri + 1] = bgLinG * invAlpha + srgbToLinear(g) * alpha;
        canvasLinearRgb[ri + 2] = bgLinB * invAlpha + srgbToLinear(b) * alpha;
      }
    } else if (input.patternSwatchBytes && input.patternSwatchBytes.byteLength > 0) {
      const swatchRaw = await sharp(Buffer.from(input.patternSwatchBytes))
        .toColorspace('srgb')
        .removeAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });
      renderTiledPatternCanvasLinear({
        width,
        height,
        maskAlpha,
        maps: activeMaps,
        medianChestLum: activeMedianChestLum,
        swatchRgb: swatchRaw.data,
        swatchW: swatchRaw.info.width,
        swatchH: swatchRaw.info.height,
        outLinearRgb: canvasLinearRgb,
      });
    } else {
      recolorCanvasLinear({
        width,
        height,
        maskAlpha,
        maps: activeMaps,
        medianChestLum: activeMedianChestLum,
        targetLinearRgb,
        targetLum,
        targetPattern: textilePattern,
        sourcePattern,
        outLinearRgb: canvasLinearRgb,
      });
    }

    // Step 2: Fit PrintProfile aspect ratio inside scaled zone & Lanczos3 2x padded resample for RGSS
    const scaledPrintZone: StudioPrintZoneDto = {
      xPx: input.studioBase.printZone.xPx * sf,
      yPx: input.studioBase.printZone.yPx * sf,
      widthPx: input.studioBase.printZone.widthPx * sf,
      heightPx: input.studioBase.printZone.heightPx * sf,
      rotationDeg: input.studioBase.printZone.rotationDeg,
    };
    const fittedZone = fitPrintBoxInZone(
      scaledPrintZone,
      input.widthInches,
      input.heightInches,
    );
    const zoneW = Math.max(64, fittedZone.widthPx * input.scale);
    const zoneH = Math.max(64, fittedZone.heightPx * input.scale);
    const artW = Math.max(64, Math.round(zoneW));
    const artH = Math.max(64, Math.round(zoneH));
    const ssW = artW * 2;
    const ssH = artH * 2;
    const padArt = 4;
    const workW = ssW + padArt * 2;
    const workH = ssH + padArt * 2;

    const artRaw = await sharp(Buffer.from(input.artworkBytes))
      .toColorspace('srgb')
      .ensureAlpha()
      .resize(ssW, ssH, {
        fit: 'contain',
        kernel: 'lanczos3',
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      })
      .extend({
        top: padArt,
        bottom: padArt,
        left: padArt,
        right: padArt,
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      })
      .raw()
      .toBuffer();

    const premulArt = buildPremulLinearArtwork(artRaw, workW, workH);

    // Step 3: Geometry-aware & clean wrinkle-displaced 2x RGSS artwork compositing in linear RGB
    const zoneTop =
      fittedZone.yPx + (fittedZone.heightPx - zoneH) / 2 + input.yOffsetPx * sf;
    const zoneCenterOffset =
      fittedZone.xPx + fittedZone.widthPx / 2 + input.xOffsetPx * sf;
    const baseAxisAtZoneMid =
      cal.centerXSlope * (fittedZone.yPx + fittedZone.heightPx / 2) + cal.centerXIntercept;
    const userDeltaX = zoneCenterOffset - baseAxisAtZoneMid;

    const pad = Math.ceil(cal.wrinkleScalePx + 32);
    const minY = Math.max(0, Math.floor(zoneTop - pad));
    const maxY = Math.min(height - 1, Math.ceil(zoneTop + zoneH + pad));
    const minX = Math.max(0, Math.floor(zoneCenterOffset - zoneW * 0.65 - pad));
    const maxX = Math.min(width - 1, Math.ceil(zoneCenterOffset + zoneW * 0.65 + pad));

    const zoneMetrics =
      tintMode === 'NONE'
        ? computeZoneSubstrateMetrics(baseRgb, maskAlpha, width, height, scaledPrintZone)
        : null;
    const effectiveSubstrateLum =
      cal.inkProfile === 'DARK'
        ? 0.1
        : cal.inkProfile === 'LIGHT'
          ? 0.9
          : zoneMetrics
            ? zoneMetrics.medianLum
            : targetLum;
    const hasWhiteUnderbase =
      cal.inkProfile === 'DARK' ||
      textilePattern === 'PATTERNED' ||
      (zoneMetrics !== null && zoneMetrics.lumStdDev > 0.14) ||
      effectiveSubstrateLum < 0.32;
    const foldDampening = isUnborrowedPatterned ? 0.7 : 0;

    const { dispXBuf, dispYBuf, smoothFoldBuf, seamDetailBuf } = activeMaps;
    const maxWorkX = workW - 1.001;
    const maxWorkY = workH - 1.001;
    const invZoneH = 1 / zoneH;
    const invRefWidth = 1 / cal.refWidthPx;
    const halfZoneW = 0.5 * zoneW;
    const ssWm1 = ssW - 1;
    const ssHm1 = ssH - 1;
    const baseCxIntercept = cal.centerXIntercept + userDeltaX;

    const rowGeometry = (sy: number) => {
      const torsoW = cal.widthSlope * sy + cal.widthIntercept;
      const widthScale = 1 + 0.5 * (torsoW * invRefWidth - 1);
      const halfW = halfZoneW * (widthScale > 0.5 ? widthScale : 0.5);
      return {
        vRaw: (sy - zoneTop) * invZoneH,
        cx: cal.centerXSlope * sy + baseCxIntercept,
        invHalfW: 1 / halfW,
      };
    };

    for (let y = minY; y <= maxY; y++) {
      const rowOff = y * width;
      const g0 = rowGeometry(y + RGSS_OFFSETS[0]![1]);
      const g1 = rowGeometry(y + RGSS_OFFSETS[1]![1]);
      const g2 = rowGeometry(y + RGSS_OFFSETS[2]![1]);
      const g3 = rowGeometry(y + RGSS_OFFSETS[3]![1]);

      const vValid0 = g0.vRaw >= -0.04 && g0.vRaw <= 1.04;
      const vValid1 = g1.vRaw >= -0.04 && g1.vRaw <= 1.04;
      const vValid2 = g2.vRaw >= -0.04 && g2.vRaw <= 1.04;
      const vValid3 = g3.vRaw >= -0.04 && g3.vRaw <= 1.04;
      if (!vValid0 && !vValid1 && !vValid2 && !vValid3) continue;

      const ox0 = RGSS_OFFSETS[0]![0];
      const ox1 = RGSS_OFFSETS[1]![0];
      const ox2 = RGSS_OFFSETS[2]![0];
      const ox3 = RGSS_OFFSETS[3]![0];

      for (let x = minX; x <= maxX; x++) {
        const p = rowOff + x;
        const gAlpha = maskAlpha[p]! / 255;
        if (gAlpha <= 0.002) continue;

        const dispX = cal.wrinkleScalePx * Math.tanh(dispXBuf[p]! / 1.8) * 2;
        const dispY = cal.wrinkleScalePx * Math.tanh(dispYBuf[p]! / 1.8) * 2;

        let sumR = 0;
        let sumG = 0;
        let sumB = 0;
        let sumA = 0;

        for (let t = 0; t < 4; t++) {
          let vRaw: number;
          let uRaw: number;
          if (t === 0) {
            if (!vValid0) continue;
            vRaw = g0.vRaw;
            uRaw = (x + ox0 - g0.cx) * g0.invHalfW;
          } else if (t === 1) {
            if (!vValid1) continue;
            vRaw = g1.vRaw;
            uRaw = (x + ox1 - g1.cx) * g1.invHalfW;
          } else if (t === 2) {
            if (!vValid2) continue;
            vRaw = g2.vRaw;
            uRaw = (x + ox2 - g2.cx) * g2.invHalfW;
          } else {
            if (!vValid3) continue;
            vRaw = g3.vRaw;
            uRaw = (x + ox3 - g3.cx) * g3.invHalfW;
          }

          if (uRaw < -1.04 || uRaw > 1.04) continue;

          const absU = uRaw < 0 ? -uRaw : uRaw;
          const uDrape = Math.sign(uRaw) * (absU + cal.drapeCurveFactor * absU * absU * absU);
          const vDrape = vRaw + 0.003 * uRaw * uRaw;

          const srcX = padArt + (uDrape * 0.5 + 0.5) * ssWm1 - dispX;
          const srcY = padArt + vDrape * ssHm1 - dispY;
          if (srcX < 0 || srcX >= maxWorkX || srcY < 0 || srcY >= maxWorkY) continue;

          const x0 = srcX | 0;
          const y0 = srcY | 0;
          const wx = srcX - x0;
          const wy = srcY - y0;
          const wTL = (1 - wx) * (1 - wy);
          const wTR = wx * (1 - wy);
          const wBL = (1 - wx) * wy;
          const wBR = wx * wy;

          const idxTL = (y0 * workW + x0) * 4;
          const idxTR = idxTL + 4;
          const idxBL = idxTL + workW * 4;
          const idxBR = idxBL + 4;

          sumR +=
            premulArt[idxTL]! * wTL +
            premulArt[idxTR]! * wTR +
            premulArt[idxBL]! * wBL +
            premulArt[idxBR]! * wBR;
          sumG +=
            premulArt[idxTL + 1]! * wTL +
            premulArt[idxTR + 1]! * wTR +
            premulArt[idxBL + 1]! * wBL +
            premulArt[idxBR + 1]! * wBR;
          sumB +=
            premulArt[idxTL + 2]! * wTL +
            premulArt[idxTR + 2]! * wTR +
            premulArt[idxBL + 2]! * wBL +
            premulArt[idxBR + 2]! * wBR;
          sumA +=
            premulArt[idxTL + 3]! * wTL +
            premulArt[idxTR + 3]! * wTR +
            premulArt[idxBL + 3]! * wBL +
            premulArt[idxBR + 3]! * wBR;
        }

        const artA = sumA * 0.25;
        const finalAlpha = artA * gAlpha;
        if (finalAlpha <= 0.002) continue;

        const invSumA = 1 / sumA;
        const [inkR, inkG, inkB] = blendDtgInkFromLinear({
          aLinR: clampVal(sumR * invSumA, 0, 1),
          aLinG: clampVal(sumG * invSumA, 0, 1),
          aLinB: clampVal(sumB * invSumA, 0, 1),
          targetLum: effectiveSubstrateLum,
          smoothFoldL: smoothFoldBuf[p]!,
          seamDetail: seamDetailBuf[p]!,
          medianChestLum: activeMedianChestLum,
          hasWhiteUnderbase,
          foldDampening,
          x,
          y,
          canvasScale,
        });

        const ri = p * 3;
        const invAlpha = 1 - finalAlpha;
        canvasLinearRgb[ri] = canvasLinearRgb[ri]! * invAlpha + inkR * finalAlpha;
        canvasLinearRgb[ri + 1] = canvasLinearRgb[ri + 1]! * invAlpha + inkG * finalAlpha;
        canvasLinearRgb[ri + 2] = canvasLinearRgb[ri + 2]! * invAlpha + inkB * finalAlpha;
      }
    }

    const canvasRgb = new Uint8Array(totalPixels * 3);
    for (let i = 0; i < totalPixels * 3; i++) {
      canvasRgb[i] = linearToSrgb(canvasLinearRgb[i]!);
    }

    const composited = await sharp(canvasRgb, {
      raw: { width, height, channels: 3 },
    })
      .webp({ quality: 95, smartSubsample: true, effort: 2 })
      .toBuffer();

    const contentHash = createHash('sha256').update(composited).digest('hex');

    return {
      bytes: composited,
      contentHash,
      widthPx: width,
      heightPx: height,
      mimeType: 'image/webp',
    };
  }

  private async renderSvgComposite(
    input: RenderStudioCompositeInput,
  ): Promise<RenderedImageResult> {
    const size = input.studioBase.outputSizePx;
    const baseSvg = buildStudioSilhouetteSvg(
      input.studioBase.category,
      input.studioBase.view,
      input.colorHex,
      size,
    );

    const baseBuffer = await sharp(Buffer.from(baseSvg)).png().toBuffer();

    const zone = input.studioBase.printZone;
    const scaledWidth = Math.max(32, Math.round(zone.widthPx * input.scale));
    const scaledHeight = Math.max(32, Math.round(zone.heightPx * input.scale));

    const artworkOverlay = await sharp(Buffer.from(input.artworkBytes))
      .toColorspace('srgb')
      .resize(scaledWidth, scaledHeight, {
        fit: 'contain',
        kernel: 'lanczos3',
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      })
      .png()
      .toBuffer();

    const left = Math.max(
      0,
      Math.min(
        size - scaledWidth,
        Math.round(zone.xPx + (zone.widthPx - scaledWidth) / 2 + input.xOffsetPx),
      ),
    );
    const top = Math.max(
      0,
      Math.min(
        size - scaledHeight,
        Math.round(zone.yPx + (zone.heightPx - scaledHeight) / 2 + input.yOffsetPx),
      ),
    );

    const composited = await sharp(baseBuffer)
      .composite([{ input: artworkOverlay, left, top }])
      .webp({ quality: 90, effort: 2 })
      .toBuffer();

    const contentHash = createHash('sha256').update(composited).digest('hex');

    return {
      bytes: composited,
      contentHash,
      widthPx: size,
      heightPx: size,
      mimeType: 'image/webp',
    };
  }
}
