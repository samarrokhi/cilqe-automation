import type { StudioPrintZoneDto, TextilePattern } from '@cilqe/generated-types';
import sharp from 'sharp';

export const STUDIO_BACKDROP_RGB: readonly [number, number, number] = [236, 239, 243];

const SRGB_TO_LINEAR_LUT = new Float64Array(256);
for (let i = 0; i < 256; i++) {
  const c = i / 255;
  SRGB_TO_LINEAR_LUT[i] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

const INK_FLOOR_LINEAR = SRGB_TO_LINEAR_LUT[18]!;

export function clampByte(v: number): number {
  return v <= 0 ? 0 : v >= 255 ? 255 : Math.round(v);
}

export function clampVal(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

export function parseHexRgb(hex: string): [number, number, number] {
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

export function srgbToLinear(c255: number): number {
  const idx = c255 <= 0 ? 0 : c255 >= 255 ? 255 : Math.round(c255);
  return SRGB_TO_LINEAR_LUT[idx]!;
}

export function srgbFloatToLinear(c255: number): number {
  const c = clampVal(c255 / 255, 0, 1);
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

export function linearToSrgb(lin: number): number {
  const c = clampVal(lin, 0, 1);
  const s = c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
  return clampByte(s * 255);
}

export interface MaskAwareMaps {
  readonly macroShadeBuf: Float32Array;
  readonly foldBuf: Float32Array;
  readonly detailBuf: Float32Array;
  readonly fineGrainBuf: Float32Array;
  readonly lightingRgb: Uint8Array;
  readonly displacementRgb: Uint8Array;
}

async function normalizedMaskBlur(
  weightedLum: Uint8Array,
  maskBytes: Uint8Array,
  lumBuf: Uint8Array,
  width: number,
  height: number,
  sigma: number,
): Promise<Float32Array> {
  const [blurWL, blurM] = await Promise.all([
    sharp(weightedLum, { raw: { width, height, channels: 1 } })
      .blur(sigma)
      .toColorspace('b-w')
      .raw()
      .toBuffer(),
    sharp(maskBytes, { raw: { width, height, channels: 1 } })
      .blur(sigma)
      .toColorspace('b-w')
      .raw()
      .toBuffer(),
  ]);

  const total = width * height;
  const out = new Float32Array(total);
  for (let p = 0; p < total; p++) {
    if (maskBytes[p]! === 0) {
      out[p] = lumBuf[p]!;
      continue;
    }
    const denom = blurM[p]! / 255;
    out[p] = denom >= 0.02 ? Math.min(255, blurWL[p]! / denom) : lumBuf[p]!;
  }
  return out;
}

/**
 * Computes mask-aware multi-scale luminance and wrinkle displacement maps using
 * normalized convolution so exterior studio background pixels cannot bleed
 * across garment boundaries.
 */
export async function computeMaskAwareMaps(
  lumBuf: Uint8Array,
  maskAlpha: Uint8Array,
  width: number,
  height: number,
): Promise<MaskAwareMaps> {
  const totalPixels = width * height;
  const weightedLum = new Uint8Array(totalPixels);
  const maskBytes = new Uint8Array(totalPixels);

  for (let p = 0; p < totalPixels; p++) {
    const m = maskAlpha[p]!;
    maskBytes[p] = m;
    weightedLum[p] = clampByte(lumBuf[p]! * (m / 255));
  }

  const [macroShadeBuf, foldBuf, detailBuf] = await Promise.all([
    normalizedMaskBlur(weightedLum, maskBytes, lumBuf, width, height, 28),
    normalizedMaskBlur(weightedLum, maskBytes, lumBuf, width, height, 9.0),
    normalizedMaskBlur(weightedLum, maskBytes, lumBuf, width, height, 2.0),
  ]);

  const fineGrainBuf = new Float32Array(totalPixels);
  const lightingRgb = new Uint8Array(totalPixels * 3);
  const displacementRgb = new Uint8Array(totalPixels * 3);

  for (let y = 0; y < height; y++) {
    const yPrev = y > 0 ? y - 1 : 0;
    const yNext = y < height - 1 ? y + 1 : height - 1;
    for (let x = 0; x < width; x++) {
      const xPrev = x > 0 ? x - 1 : 0;
      const xNext = x < width - 1 ? x + 1 : width - 1;
      const p = y * width + x;
      const ri = p * 3;

      const m = maskBytes[p]! / 255;
      const fine = m > 0.01 ? lumBuf[p]! - detailBuf[p]! : 0;
      fineGrainBuf[p] = fine;

      lightingRgb[ri] = clampByte(foldBuf[p]!);
      lightingRgb[ri + 1] = clampByte(128 + fine * 2);
      lightingRgb[ri + 2] = clampByte(detailBuf[p]!);

      if (m <= 0.01) {
        displacementRgb[ri] = 128;
        displacementRgb[ri + 1] = 128;
        displacementRgb[ri + 2] = 128;
        continue;
      }

      const pLeft = y * width + xPrev;
      const pRight = y * width + xNext;
      const pUp = yPrev * width + x;
      const pDown = yNext * width + x;

      const wCenter = foldBuf[p]! - macroShadeBuf[p]!;
      const wLeft = maskBytes[pLeft]! > 128 ? foldBuf[pLeft]! - macroShadeBuf[pLeft]! : wCenter;
      const wRight = maskBytes[pRight]! > 128 ? foldBuf[pRight]! - macroShadeBuf[pRight]! : wCenter;
      const wUp = maskBytes[pUp]! > 128 ? foldBuf[pUp]! - macroShadeBuf[pUp]! : wCenter;
      const wDown = maskBytes[pDown]! > 128 ? foldBuf[pDown]! - macroShadeBuf[pDown]! : wCenter;

      const edgeDamp = clampVal((m - 0.85) / 0.15, 0, 1);
      const gx = 0.5 * (wRight - wLeft) * edgeDamp;
      const gy = 0.5 * (wDown - wUp) * edgeDamp;
      const wDamped = wCenter * edgeDamp;

      displacementRgb[ri] = clampByte(128 + gx * 8);
      displacementRgb[ri + 1] = clampByte(128 + gy * 8);
      displacementRgb[ri + 2] = clampByte(128 + wDamped * 4);
    }
  }

  return {
    macroShadeBuf,
    foldBuf,
    detailBuf,
    fineGrainBuf,
    lightingRgb,
    displacementRgb,
  };
}

export interface RecolorFabricPixelInput {
  readonly targetLinearRgb: readonly [number, number, number];
  readonly targetLum: number;
  readonly foldL: number;
  readonly detailL: number;
  readonly fineGrain: number;
  readonly medianChestLum: number;
  readonly targetPattern: TextilePattern;
  readonly sourcePattern: TextilePattern;
}

/**
 * Recolors a single garment pixel in linear RGB with neutral specular highlight lift
 * and cross-pattern de-heathering when rendering SOLID colorways from a HEATHER blank.
 */
export function recolorFabricPixel(input: RecolorFabricPixelInput): [number, number, number] {
  const isHeather = input.targetPattern === 'HEATHER';
  let effL: number;
  if (isHeather) {
    effL = 0.45 * input.foldL + 0.55 * input.detailL + 0.85 * input.fineGrain;
  } else if (input.targetPattern === 'SOLID' && input.sourcePattern === 'HEATHER') {
    const seamStrength = clampVal((Math.abs(input.detailL - input.foldL) - 1.5) / 7.0, 0, 1);
    effL =
      input.foldL * (1 - 0.85 * seamStrength) +
      input.detailL * (0.85 * seamStrength) +
      0.1 * input.fineGrain;
  } else {
    effL = 0.65 * input.foldL + 0.35 * input.detailL + 0.2 * input.fineGrain;
  }

  const relL = effL / input.medianChestLum;
  const irr = Math.pow(clampVal(relL, 0.35, 1.55), 2.2);

  let shade: number;
  let spec: number;
  if (input.targetLum < 0.25) {
    shade = clampVal(1.0 + 1.05 * (irr - 1.0), 0.35, 1.45);
    spec = 0.015 * Math.max(0, irr - 1.0);
  } else if (input.targetLum > 0.78) {
    shade = clampVal(1.0 + (isHeather ? 0.85 : 0.72) * (irr - 1.0), 0.55, 1.16);
    spec = 0.012 * Math.max(0, irr - 1.0);
  } else {
    shade = clampVal(1.0 + 0.95 * (irr - 1.0), 0.42, 1.35);
    spec = 0.02 * Math.max(0, irr - 1.0);
  }

  const [tR, tG, tB] = input.targetLinearRgb;
  const maxChan = Math.max(tR, tG, tB);
  const albedoScale = maxChan > 0.82 ? (0.82 + (maxChan - 0.82) * 0.25) / maxChan : 1.0;

  return [
    linearToSrgb(tR * albedoScale * shade + spec),
    linearToSrgb(tG * albedoScale * shade + spec),
    linearToSrgb(tB * albedoScale * shade + spec),
  ];
}

export interface BlendDtgInkPixelInput {
  readonly artR: number;
  readonly artG: number;
  readonly artB: number;
  readonly targetLum: number;
  readonly foldL: number;
  readonly fineGrain: number;
  readonly medianChestLum: number;
}

/**
 * Physically continuous DTG ink model in linear RGB with neutral matte black ink floor,
 * smooth dark-underbase transition, and shared garment fold/specular shading.
 */
export function blendDtgInkPixel(input: BlendDtgInkPixelInput): [number, number, number] {
  const aLinR = srgbFloatToLinear(input.artR);
  const aLinG = srgbFloatToLinear(input.artG);
  const aLinB = srgbFloatToLinear(input.artB);

  const baseInkR = INK_FLOOR_LINEAR + aLinR * (1 - INK_FLOOR_LINEAR);
  const baseInkG = INK_FLOOR_LINEAR + aLinG * (1 - INK_FLOOR_LINEAR);
  const baseInkB = INK_FLOOR_LINEAR + aLinB * (1 - INK_FLOOR_LINEAR);

  const artLum = 0.2126 * aLinR + 0.7152 * aLinG + 0.0722 * aLinB;
  const foldIrr = Math.pow(clampVal(input.foldL / input.medianChestLum, 0.65, 1.3), 2.0);
  const weaveMod = 1.0 + 0.14 * (input.fineGrain / input.medianChestLum);

  const darkWeight = clampVal((0.4 - input.targetLum) / 0.28, 0, 1);
  const foldGain = 1.0 + (1.05 - 0.2 * darkWeight) * (foldIrr - 1.0);
  const weaveGain = 1.0 + (1.0 - 0.45 * darkWeight) * (weaveMod - 1.0);
  const gain = foldGain * weaveGain;
  const inkSpec = (0.012 + 0.014 * (1 - artLum)) * Math.max(0, foldIrr - 0.95);

  return [
    linearToSrgb(baseInkR * gain + inkSpec),
    linearToSrgb(baseInkG * gain + inkSpec),
    linearToSrgb(baseInkB * gain + inkSpec),
  ];
}

/**
 * Fits a PrintProfile's physical aspect ratio inside a calibrated StudioPrintZone,
 * centered horizontally and top-anchored at the chest line.
 */
export function fitPrintBoxInZone(
  zone: StudioPrintZoneDto,
  widthInches?: number,
  heightInches?: number,
): { xPx: number; yPx: number; widthPx: number; heightPx: number } {
  if (!widthInches || !heightInches || widthInches <= 0 || heightInches <= 0) {
    return {
      xPx: zone.xPx,
      yPx: zone.yPx,
      widthPx: zone.widthPx,
      heightPx: zone.heightPx,
    };
  }

  const targetAspect = widthInches / heightInches;
  const zoneAspect = zone.widthPx / zone.heightPx;
  let boxW = zone.widthPx;
  let boxH = zone.heightPx;
  if (targetAspect > zoneAspect) {
    boxH = zone.widthPx / targetAspect;
  } else {
    boxW = zone.heightPx * targetAspect;
  }

  return {
    xPx: zone.xPx + (zone.widthPx - boxW) / 2,
    yPx: zone.yPx,
    widthPx: boxW,
    heightPx: boxH,
  };
}
