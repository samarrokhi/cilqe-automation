import { createHash } from 'node:crypto';
import type {
  BlankCategory,
  BlankGeometryCalibrationDto,
  StudioBlankBaseDto,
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
  STUDIO_BACKDROP_RGB,
  blendDtgInkPixel,
  clampByte,
  clampVal,
  computeMaskAwareMaps,
  fitPrintBoxInZone,
  parseHexRgb,
  recolorFabricPixel,
  srgbToLinear,
} from './textile-recolor.js';

const MAX_CACHE_ENTRIES = 16;

interface DecodedBlankAssetPack {
  readonly width: number;
  readonly height: number;
  readonly baseRgb: Uint8Array;
  readonly maskAlpha: Uint8Array;
  readonly dispRgb: Uint8Array;
  readonly lightRgb: Uint8Array;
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
  lightRgb: Uint8Array,
  width: number,
  height: number,
  studioBase: StudioBlankBaseDto,
): number {
  const z = studioBase.printZone;
  const xStart = Math.max(0, Math.min(width - 1, z.xPx));
  const xEnd = Math.max(xStart + 1, Math.min(width, z.xPx + z.widthPx));
  const yStart = Math.max(0, Math.min(height - 1, z.yPx));
  const yEnd = Math.max(yStart + 1, Math.min(height, z.yPx + z.heightPx));

  const samples: number[] = [];
  for (let y = yStart; y < yEnd; y += 4) {
    for (let x = xStart; x < xEnd; x += 4) {
      samples.push(lightRgb[(y * width + x) * 3]!);
    }
  }
  if (samples.length === 0) return 140;
  samples.sort((a, b) => a - b);
  return Math.max(32, samples[Math.floor(samples.length / 2)]!);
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
      // Refresh LRU insertion order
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

    const [baseRaw, maskRaw, dispRaw, lightRaw] = await Promise.all([
      sharp(Buffer.from(baseObj.body)).removeAlpha().raw().toBuffer({ resolveWithObject: true }),
      sharp(Buffer.from(maskObj.body))
        .toColorspace('b-w')
        .raw()
        .toBuffer({ resolveWithObject: true }),
      sharp(Buffer.from(dispObj.body)).removeAlpha().raw().toBuffer({ resolveWithObject: true }),
      sharp(Buffer.from(lightObj.body)).removeAlpha().raw().toBuffer({ resolveWithObject: true }),
    ]);

    const width = baseRaw.info.width;
    const height = baseRaw.info.height;
    if (
      maskRaw.info.width !== width ||
      maskRaw.info.height !== height ||
      dispRaw.info.width !== width ||
      dispRaw.info.height !== height ||
      lightRaw.info.width !== width ||
      lightRaw.info.height !== height
    ) {
      return null;
    }

    const baseRgb = new Uint8Array(baseRaw.data);
    const maskAlpha = new Uint8Array(maskRaw.data);
    let dispRgb: Uint8Array = new Uint8Array(dispRaw.data);
    let lightRgb: Uint8Array = new Uint8Array(lightRaw.data);

    // Upgrade legacy v1 asset packs on load so mask-unaware halo/slub maps are cleanly replaced
    if ((studioBase.calibrationVersion ?? 1) < 2) {
      const totalPixels = width * height;
      const baseLum = new Uint8Array(totalPixels);
      for (let p = 0; p < totalPixels; p++) {
        const ri = p * 3;
        baseLum[p] = clampByte(
          0.299 * baseRgb[ri]! + 0.587 * baseRgb[ri + 1]! + 0.114 * baseRgb[ri + 2]!,
        );
      }
      const cleanMaps = await computeMaskAwareMaps(baseLum, maskAlpha, width, height);
      dispRgb = cleanMaps.displacementRgb;
      lightRgb = cleanMaps.lightingRgb;
    }

    const pack: DecodedBlankAssetPack = {
      width,
      height,
      baseRgb,
      maskAlpha,
      dispRgb,
      lightRgb,
      medianChestLum: computeMedianChestLuminance(lightRgb, width, height, studioBase),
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
    const { width, height, baseRgb, maskAlpha, dispRgb, lightRgb, medianChestLum } = pack;
    const tintMode = input.studioBase.tintMode ?? 'RECOLOR';
    const sourcePattern: TextilePattern = input.studioBase.textilePattern ?? 'SOLID';
    const textilePattern: TextilePattern = input.textilePattern ?? sourcePattern;
    const isLegacyCalibration = (input.studioBase.calibrationVersion ?? 1) < 2;

    const rawCal: BlankGeometryCalibrationDto = input.studioBase.geometryCalibration ?? {
      centerXSlope: 0,
      centerXIntercept: width / 2,
      widthSlope: 0,
      widthIntercept: width * 0.56,
      refWidthPx: width * 0.56,
      drapeCurveFactor: 0,
      wrinkleScalePx: 1.8,
      inkProfile: 'AUTO',
    };

    const cal: BlankGeometryCalibrationDto = {
      ...rawCal,
      widthSlope: clampVal(rawCal.widthSlope, -0.03, 0.02),
      wrinkleScalePx: isLegacyCalibration
        ? Math.min(rawCal.wrinkleScalePx, 2.0)
        : rawCal.wrinkleScalePx,
    };

    const [tr, tg, tb] = parseHexRgb(input.colorHex);
    const targetLinearRgb: readonly [number, number, number] = [
      srgbToLinear(tr),
      srgbToLinear(tg),
      srgbToLinear(tb),
    ];
    const targetLum = (0.299 * tr + 0.587 * tg + 0.114 * tb) / 255;

    const [bgR, bgG, bgB] = STUDIO_BACKDROP_RGB;
    const totalPixels = width * height;
    const canvasRgb = new Uint8Array(totalPixels * 3);

    // Step 1: Linear-light recolor or preserve base garment onto studio backdrop
    if (tintMode === 'NONE') {
      for (let i = 0; i < totalPixels * 3; i++) {
        canvasRgb[i] = baseRgb[i]!;
      }
    } else {
      for (let p = 0; p < totalPixels; p++) {
        const ri = p * 3;
        const alpha = maskAlpha[p]! / 255;
        if (alpha <= 0.002) {
          canvasRgb[ri] = bgR;
          canvasRgb[ri + 1] = bgG;
          canvasRgb[ri + 2] = bgB;
          continue;
        }

        const foldL = lightRgb[ri]!;
        const fineGrain = (lightRgb[ri + 1]! - 128) / 2;
        const detailL = lightRgb[ri + 2]!;

        const [sr, sg, sb] = recolorFabricPixel({
          targetLinearRgb,
          targetLum,
          foldL,
          detailL,
          fineGrain,
          medianChestLum,
          targetPattern: textilePattern,
          sourcePattern,
        });

        canvasRgb[ri] = clampByte(bgR * (1 - alpha) + sr * alpha);
        canvasRgb[ri + 1] = clampByte(bgG * (1 - alpha) + sg * alpha);
        canvasRgb[ri + 2] = clampByte(bgB * (1 - alpha) + sb * alpha);
      }
    }

    // Step 2: Fit PrintProfile aspect ratio inside calibrated zone & Lanczos3 1x padded resample
    const fittedZone = fitPrintBoxInZone(
      input.studioBase.printZone,
      input.widthInches,
      input.heightInches,
    );
    const zoneW = Math.max(32, fittedZone.widthPx * input.scale);
    const zoneH = Math.max(32, fittedZone.heightPx * input.scale);
    const artW = Math.max(32, Math.round(zoneW));
    const artH = Math.max(32, Math.round(zoneH));
    const padArt = 2;
    const workW = artW + padArt * 2;
    const workH = artH + padArt * 2;

    const artRaw = await sharp(Buffer.from(input.artworkBytes))
      .toColorspace('srgb')
      .ensureAlpha()
      .resize(artW, artH, {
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

    // Step 3: Geometry-aware & wrinkle-displaced artwork compositing with subpixel border AA
    const zoneTop = fittedZone.yPx + (fittedZone.heightPx - zoneH) / 2 + input.yOffsetPx;
    const zoneCenterOffset = fittedZone.xPx + fittedZone.widthPx / 2 + input.xOffsetPx;
    const baseAxisAtZoneMid =
      cal.centerXSlope * (fittedZone.yPx + fittedZone.heightPx / 2) + cal.centerXIntercept;
    const userDeltaX = zoneCenterOffset - baseAxisAtZoneMid;

    const pad = Math.ceil(cal.wrinkleScalePx + 24);
    const minY = Math.max(0, Math.floor(zoneTop - pad));
    const maxY = Math.min(height - 1, Math.ceil(zoneTop + zoneH + pad));
    const minX = Math.max(0, Math.floor(zoneCenterOffset - zoneW * 0.65 - pad));
    const maxX = Math.min(width - 1, Math.ceil(zoneCenterOffset + zoneW * 0.65 + pad));

    const effectiveSubstrateLum =
      cal.inkProfile === 'DARK'
        ? 0.1
        : cal.inkProfile === 'LIGHT'
          ? 0.9
          : tintMode === 'NONE'
            ? 0.2
            : targetLum;

    for (let y = minY; y <= maxY; y++) {
      const centerX = cal.centerXSlope * y + cal.centerXIntercept + userDeltaX;
      const torsoW = cal.widthSlope * y + cal.widthIntercept;
      const widthScale = 1 + 0.5 * (torsoW / cal.refWidthPx - 1);
      const halfW = 0.5 * zoneW * Math.max(0.5, widthScale);
      const vRaw = (y - zoneTop) / zoneH;

      for (let x = minX; x <= maxX; x++) {
        const p = y * width + x;
        const gAlpha = maskAlpha[p]! / 255;
        if (gAlpha <= 0.002) continue;

        const uRaw = (x - centerX) / halfW;
        if (Math.abs(uRaw) > 1.05 || vRaw < -0.05 || vRaw > 1.05) continue;

        // Cylindrical 3D drape curve + subtle chest arch
        const absU = Math.abs(uRaw);
        const uDrape = Math.sign(uRaw) * (absU + cal.drapeCurveFactor * absU * absU * absU);
        const vDrape = vRaw + 0.003 * uRaw * uRaw;

        const ri = p * 3;
        const gx = (dispRgb[ri]! - 128) / 8;
        const gy = (dispRgb[ri + 1]! - 128) / 8;
        const wHeight = (dispRgb[ri + 2]! - 128) / 4;

        const dispX = cal.wrinkleScalePx * Math.tanh((gx * 0.85 + wHeight * 0.12) / 1.8);
        const dispY = cal.wrinkleScalePx * Math.tanh((gy * 0.85 + wHeight * 0.1) / 1.8);

        const srcX = padArt + (uDrape * 0.5 + 0.5) * (artW - 1) - dispX;
        const srcY = padArt + vDrape * (artH - 1) - dispY;

        if (srcX < 0 || srcX >= workW - 1 || srcY < 0 || srcY >= workH - 1) continue;

        // Premultiplied bilinear sample from 1x padded buffer (zero dark edge fringe)
        const x0 = Math.floor(srcX);
        const y0 = Math.floor(srcY);
        const x1 = x0 + 1;
        const y1 = y0 + 1;
        const wx = srcX - x0;
        const wy = srcY - y0;

        const idxTL = (y0 * workW + x0) * 4;
        const idxTR = (y0 * workW + x1) * 4;
        const idxBL = (y1 * workW + x0) * 4;
        const idxBR = (y1 * workW + x1) * 4;

        const wTL = (1 - wx) * (1 - wy);
        const wTR = wx * (1 - wy);
        const wBL = (1 - wx) * wy;
        const wBR = wx * wy;

        const aTL = (artRaw[idxTL + 3]! / 255) * wTL;
        const aTR = (artRaw[idxTR + 3]! / 255) * wTR;
        const aBL = (artRaw[idxBL + 3]! / 255) * wBL;
        const aBR = (artRaw[idxBR + 3]! / 255) * wBR;

        const artA = aTL + aTR + aBL + aBR;
        const finalAlpha = artA * gAlpha;
        if (finalAlpha <= 0.002) continue;

        const artR =
          (artRaw[idxTL]! * aTL +
            artRaw[idxTR]! * aTR +
            artRaw[idxBL]! * aBL +
            artRaw[idxBR]! * aBR) /
          artA;
        const artG =
          (artRaw[idxTL + 1]! * aTL +
            artRaw[idxTR + 1]! * aTR +
            artRaw[idxBL + 1]! * aBL +
            artRaw[idxBR + 1]! * aBR) /
          artA;
        const artB =
          (artRaw[idxTL + 2]! * aTL +
            artRaw[idxTR + 2]! * aTR +
            artRaw[idxBL + 2]! * aBL +
            artRaw[idxBR + 2]! * aBR) /
          artA;

        const foldL = lightRgb[ri]!;
        const fineGrain = (lightRgb[ri + 1]! - 128) / 2;

        const [inkR, inkG, inkB] = blendDtgInkPixel({
          artR,
          artG,
          artB,
          targetLum: effectiveSubstrateLum,
          foldL,
          fineGrain,
          medianChestLum,
        });

        const invAlpha = 1 - finalAlpha;
        canvasRgb[ri] = clampByte(canvasRgb[ri]! * invAlpha + inkR * finalAlpha);
        canvasRgb[ri + 1] = clampByte(canvasRgb[ri + 1]! * invAlpha + inkG * finalAlpha);
        canvasRgb[ri + 2] = clampByte(canvasRgb[ri + 2]! * invAlpha + inkB * finalAlpha);
      }
    }

    const composited = await sharp(canvasRgb, {
      raw: { width, height, channels: 3 },
    })
      .webp({ quality: 92 })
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
      .webp({ quality: 88 })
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
