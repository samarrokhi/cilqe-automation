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

function clampByte(v: number): number {
  return v <= 0 ? 0 : v >= 255 ? 255 : Math.round(v);
}

function clampVal(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function parseHexRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return [
    Number.isFinite(r) ? r : 255,
    Number.isFinite(g) ? g : 255,
    Number.isFinite(b) ? b : 255,
  ];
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

    const pack: DecodedBlankAssetPack = {
      width,
      height,
      baseRgb: new Uint8Array(baseRaw.data),
      maskAlpha: new Uint8Array(maskRaw.data),
      dispRgb: new Uint8Array(dispRaw.data),
      lightRgb: new Uint8Array(lightRaw.data),
      medianChestLum: computeMedianChestLuminance(lightRaw.data, width, height, studioBase),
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
    const textilePattern: TextilePattern =
      input.textilePattern ?? input.studioBase.textilePattern ?? 'SOLID';

    const cal: BlankGeometryCalibrationDto = input.studioBase.geometryCalibration ?? {
      centerXSlope: 0,
      centerXIntercept: width / 2,
      widthSlope: 0,
      widthIntercept: width * 0.56,
      refWidthPx: width * 0.56,
      drapeCurveFactor: 0,
      wrinkleScalePx: 2.0,
      inkProfile: 'AUTO',
    };

    const [tr, tg, tb] = parseHexRgb(input.colorHex);
    const targetLum = (0.299 * tr + 0.587 * tg + 0.114 * tb) / 255;

    const totalPixels = width * height;
    const canvasRgb = new Uint8Array(totalPixels * 3);

    // Step 1: Recolor or preserve base garment onto #FFFFFF studio backdrop
    if (tintMode === 'NONE') {
      for (let i = 0; i < totalPixels * 3; i++) {
        canvasRgb[i] = baseRgb[i]!;
      }
    } else {
      const isHeather = textilePattern === 'HEATHER';
      const smoothWeight = isHeather ? 0.35 : 0.72;
      const origWeight = 1 - smoothWeight;

      for (let p = 0; p < totalPixels; p++) {
        const ri = p * 3;
        const alpha = maskAlpha[p]! / 255;
        if (alpha <= 0.002) {
          canvasRgb[ri] = 255;
          canvasRgb[ri + 1] = 255;
          canvasRgb[ri + 2] = 255;
          continue;
        }

        const wrinkleL = lightRgb[ri]!;
        const origL = lightRgb[ri + 2]!;
        const blendedL = smoothWeight * wrinkleL + origWeight * origL;
        const relL = blendedL / medianChestLum;

        let gain: number;
        if (targetLum < 0.25) {
          // Dark cotton: keep folds legible without crushing seams
          gain = clampVal(0.32 + 0.68 * relL + 1.15 * (relL - 1.0), 0.45, 1.55);
        } else if (targetLum > 0.78) {
          // Light / white cotton: gentle highlight preservation so white stays crisp
          gain = clampVal(0.86 + 0.14 * relL + 0.42 * (relL - 1.0), 0.68, 1.08);
        } else {
          // Midtone colors
          gain = clampVal(0.55 + 0.45 * relL + 0.85 * (relL - 1.0), 0.52, 1.38);
        }

        const sr = clampByte(tr * gain);
        const sg = clampByte(tg * gain);
        const sb = clampByte(tb * gain);

        canvasRgb[ri] = clampByte(255 * (1 - alpha) + sr * alpha);
        canvasRgb[ri + 1] = clampByte(255 * (1 - alpha) + sg * alpha);
        canvasRgb[ri + 2] = clampByte(255 * (1 - alpha) + sb * alpha);
      }
    }

    // Step 2: Prepare downscaled sRGB RGBA artwork (~2x print zone for clean bilinear sampling)
    const zone = input.studioBase.printZone;
    const zoneW = Math.max(32, zone.widthPx * input.scale);
    const zoneH = Math.max(32, zone.heightPx * input.scale);
    const workW = Math.max(256, Math.min(960, Math.round(zoneW * 2)));
    const workH = Math.max(256, Math.min(960, Math.round(zoneH * 2)));

    const artRaw = await sharp(Buffer.from(input.artworkBytes))
      .toColorspace('srgb')
      .ensureAlpha()
      .resize(workW, workH, {
        fit: 'contain',
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      })
      .raw()
      .toBuffer();

    // Step 3: Geometry-aware & wrinkle-displaced artwork compositing over padded print bbox
    const zoneTop = zone.yPx + (zone.heightPx - zoneH) / 2 + input.yOffsetPx;
    const zoneCenterOffset = zone.xPx + zone.widthPx / 2 + input.xOffsetPx;
    const baseAxisAtZoneMid =
      cal.centerXSlope * (zone.yPx + zone.heightPx / 2) + cal.centerXIntercept;
    const userDeltaX = zoneCenterOffset - baseAxisAtZoneMid;

    const pad = Math.ceil(cal.wrinkleScalePx + 24);
    const minY = Math.max(0, Math.floor(zoneTop - pad));
    const maxY = Math.min(height - 1, Math.ceil(zoneTop + zoneH + pad));
    const minX = Math.max(0, Math.floor(zoneCenterOffset - zoneW * 0.65 - pad));
    const maxX = Math.min(width - 1, Math.ceil(zoneCenterOffset + zoneW * 0.65 + pad));

    const isDarkSubstrate =
      cal.inkProfile === 'DARK' ||
      (cal.inkProfile === 'AUTO' && (tintMode === 'NONE' || targetLum < 0.28));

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
        if (Math.abs(uRaw) > 1.03 || vRaw < -0.03 || vRaw > 1.03) continue;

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

        const srcX = (uDrape * 0.5 + 0.5) * (workW - 1) - dispX * (workW / zoneW);
        const srcY = vDrape * (workH - 1) - dispY * (workH / zoneH);

        if (srcX < 0 || srcX >= workW - 1 || srcY < 0 || srcY >= workH - 1) continue;

        // Bilinear sample from workW x workH RGBA buffer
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

        const artA =
          (artRaw[idxTL + 3]! * wTL +
            artRaw[idxTR + 3]! * wTR +
            artRaw[idxBL + 3]! * wBL +
            artRaw[idxBR + 3]! * wBR) /
          255;

        const distX = (1 - absU) * halfW;
        const distY = Math.min(vRaw, 1 - vRaw) * zoneH;
        const edgeDist = Math.min(distX, distY);
        const edgeFeather = isDarkSubstrate
          ? clampVal((edgeDist + 2) / 4, 0, 1)
          : clampVal((edgeDist + 0.75) / 1.5, 0, 1);

        const finalAlpha = artA * edgeFeather * gAlpha;
        if (finalAlpha <= 0.002) continue;

        const artR =
          artRaw[idxTL]! * wTL +
          artRaw[idxTR]! * wTR +
          artRaw[idxBL]! * wBL +
          artRaw[idxBR]! * wBR;
        const artG =
          artRaw[idxTL + 1]! * wTL +
          artRaw[idxTR + 1]! * wTR +
          artRaw[idxBL + 1]! * wBL +
          artRaw[idxBR + 1]! * wBR;
        const artB =
          artRaw[idxTL + 2]! * wTL +
          artRaw[idxTR + 2]! * wTR +
          artRaw[idxBL + 2]! * wBL +
          artRaw[idxBR + 2]! * wBR;

        // Substrate-aware DTG fold & fabric weave modulation
        const wrinkleL = lightRgb[ri]!;
        const fineGrain = (lightRgb[ri + 1]! - 128) / 2;
        const macroShade = clampVal(
          1 + 1.35 * ((wrinkleL - medianChestLum) / medianChestLum),
          0.72,
          1.24,
        );
        const microTex = 1 + 0.38 * (fineGrain / medianChestLum);

        let inkR: number;
        let inkG: number;
        let inkB: number;

        if (isDarkSubstrate) {
          // White underbase preserves vibrancy on dark/patterned tees; blend black floor with garment
          const floorR = canvasRgb[ri]! * 0.72;
          const floorG = canvasRgb[ri + 1]! * 0.72;
          const floorB = canvasRgb[ri + 2]! * 0.72;
          const weaveMod = 1 + 0.22 * (microTex - 1);
          inkR = Math.max(artR, floorR) * macroShade * weaveMod;
          inkG = Math.max(artG, floorG) * macroShade * weaveMod;
          inkB = Math.max(artB, floorB) * macroShade * weaveMod;
        } else {
          // Light / midtone cotton DTG matte black floor + weave bleed-through
          const floor = 14;
          const span = (255 - floor) / 255;
          const r0 = floor + artR * span;
          const g0 = floor + artG * span;
          const b0 = floor + artB * span;
          const inkLum = (r0 + g0 + b0) / (3 * 255);
          const weaveMod = 1 + (microTex - 1) * (0.45 + 0.55 * inkLum);
          inkR = r0 * macroShade * weaveMod;
          inkG = g0 * macroShade * weaveMod;
          inkB = b0 * macroShade * weaveMod;
        }

        const invAlpha = 1 - finalAlpha;
        canvasRgb[ri] = clampByte(canvasRgb[ri]! * invAlpha + clampByte(inkR) * finalAlpha);
        canvasRgb[ri + 1] = clampByte(
          canvasRgb[ri + 1]! * invAlpha + clampByte(inkG) * finalAlpha,
        );
        canvasRgb[ri + 2] = clampByte(
          canvasRgb[ri + 2]! * invAlpha + clampByte(inkB) * finalAlpha,
        );
      }
    }

    const composited = await sharp(canvasRgb, {
      raw: { width, height, channels: 3 },
    })
      .webp({ quality: 88 })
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
