import type { StudioPrintZoneDto, TextilePattern } from '@cilqe/generated-types';

export const RENDER_TARGET_SIZE_PX = 2000;
export const STUDIO_BACKDROP_RGB: readonly [number, number, number] = [236, 239, 243];

const SRGB_TO_LINEAR_LUT = new Float64Array(256);
for (let i = 0; i < 256; i++) {
  const c = i / 255;
  SRGB_TO_LINEAR_LUT[i] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

const LINEAR_TO_SRGB_LUT_SIZE = 16384;
const LINEAR_TO_SRGB_LUT = new Uint8Array(LINEAR_TO_SRGB_LUT_SIZE);
for (let i = 0; i < LINEAR_TO_SRGB_LUT_SIZE; i++) {
  const c = i / (LINEAR_TO_SRGB_LUT_SIZE - 1);
  const s = c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
  LINEAR_TO_SRGB_LUT[i] = Math.max(0, Math.min(255, Math.round(s * 255)));
}

export const STUDIO_BACKDROP_LINEAR_RGB: readonly [number, number, number] = [
  SRGB_TO_LINEAR_LUT[STUDIO_BACKDROP_RGB[0]]!,
  SRGB_TO_LINEAR_LUT[STUDIO_BACKDROP_RGB[1]]!,
  SRGB_TO_LINEAR_LUT[STUDIO_BACKDROP_RGB[2]]!,
];

const INK_FLOOR_LINEAR = SRGB_TO_LINEAR_LUT[16]!;

const IRR_MIN = 0.32;
const IRR_MAX = 1.6;
const IRR_LUT_SIZE = 1024;
const IRR_SCALE = (IRR_LUT_SIZE - 1) / (IRR_MAX - IRR_MIN);
const IRR_POW_LUT = new Float32Array(IRR_LUT_SIZE);
for (let i = 0; i < IRR_LUT_SIZE; i++) {
  const r = IRR_MIN + i / IRR_SCALE;
  IRR_POW_LUT[i] = Math.pow(r, 2.15);
}

function lookupIrr(relL: number): number {
  if (relL <= IRR_MIN) return IRR_POW_LUT[0]!;
  if (relL >= IRR_MAX) return IRR_POW_LUT[IRR_LUT_SIZE - 1]!;
  return IRR_POW_LUT[Math.round((relL - IRR_MIN) * IRR_SCALE)]!;
}

export function clampByte(v: number): number {
  return v <= 0 ? 0 : v >= 255 ? 255 : Math.round(v);
}

export function clampVal(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const span = edge1 - edge0;
  if (Math.abs(span) < 1e-8) return x >= edge1 ? 1 : 0;
  const t = clampVal((x - edge0) / span, 0, 1);
  return t * t * (3 - 2 * t);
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
  if (lin <= 0) return 0;
  if (lin >= 1) return 255;
  return LINEAR_TO_SRGB_LUT[Math.round(lin * (LINEAR_TO_SRGB_LUT_SIZE - 1))]!;
}

export interface GuidedTextileMaps {
  readonly smoothFoldBuf: Float32Array;
  readonly macroShadeBuf: Float32Array;
  readonly seamDetailBuf: Float32Array;
  readonly rawFineBuf: Float32Array;
  readonly dispXBuf: Float32Array;
  readonly dispYBuf: Float32Array;
  readonly detectedHeather: boolean;
  readonly lightingRgb: Uint8Array;
  readonly displacementRgb: Uint8Array;
}

/**
 * Exact O(N) edge-normalized 2D box filter using a Float64 summed-area table.
 */
export function boxFilter2D(
  src: Float32Array,
  width: number,
  height: number,
  radiusX: number,
  radiusY: number = radiusX,
): Float32Array {
  const rx = Math.max(0, Math.round(radiusX));
  const ry = Math.max(0, Math.round(radiusY));
  if (rx === 0 && ry === 0) {
    return new Float32Array(src);
  }

  const stride = width + 1;
  const sat = new Float64Array((height + 1) * stride);

  for (let y = 0; y < height; y++) {
    let rowSum = 0;
    const srcRow = y * width;
    const satPrev = y * stride;
    const satRow = (y + 1) * stride;
    for (let x = 0; x < width; x++) {
      rowSum += src[srcRow + x]!;
      sat[satRow + x + 1] = sat[satPrev + x + 1]! + rowSum;
    }
  }

  const out = new Float32Array(width * height);
  for (let y = 0; y < height; y++) {
    const y0 = y - ry > 0 ? y - ry : 0;
    const y1 = y + ry < height - 1 ? y + ry : height - 1;
    const rowTop = y0 * stride;
    const rowBot = (y1 + 1) * stride;
    const dy = y1 - y0 + 1;
    const outRow = y * width;

    for (let x = 0; x < width; x++) {
      const x0 = x - rx > 0 ? x - rx : 0;
      const x1 = x + rx < width - 1 ? x + rx : width - 1;
      const area = dy * (x1 - x0 + 1);
      const sum =
        sat[rowBot + x1 + 1]! - sat[rowTop + x1 + 1]! - sat[rowBot + x0]! + sat[rowTop + x0]!;
      out[outRow + x] = sum / area;
    }
  }

  return out;
}

function applyMaskedBoxWithDen(
  src: Float32Array,
  mask: Float32Array,
  boxMask: Float32Array,
  width: number,
  height: number,
  radiusX: number,
  radiusY: number = radiusX,
): Float32Array {
  const total = width * height;
  const weighted = new Float32Array(total);
  for (let p = 0; p < total; p++) {
    weighted[p] = src[p]! * mask[p]!;
  }
  const num = boxFilter2D(weighted, width, height, radiusX, radiusY);
  const out = new Float32Array(total);
  for (let p = 0; p < total; p++) {
    const den = boxMask[p]!;
    out[p] = den >= 0.02 ? num[p]! / den : src[p]!;
  }
  return out;
}

/**
 * Mask-normalized O(N) box filter preventing exterior studio background pixels
 * from bleeding into garment surfaces.
 */
export function maskedBoxFilter(
  src: Float32Array,
  mask: Float32Array,
  width: number,
  height: number,
  radiusX: number,
  radiusY: number = radiusX,
): Float32Array {
  const boxMask = boxFilter2D(mask, width, height, radiusX, radiusY);
  return applyMaskedBoxWithDen(src, mask, boxMask, width, height, radiusX, radiusY);
}

/**
 * Mask-normalized O(N) Guided Filter (He et al.) that suppresses fine heather
 * yarn noise while preserving garment folds, collar edges, and seams.
 */
export function maskedGuidedFilter(
  guide: Float32Array,
  src: Float32Array,
  mask: Float32Array,
  width: number,
  height: number,
  radius: number,
  eps: number,
): Float32Array {
  const total = width * height;
  const boxMask = boxFilter2D(mask, width, height, radius);

  const gs = new Float32Array(total);
  const gg = new Float32Array(total);
  for (let p = 0; p < total; p++) {
    const g = guide[p]!;
    gs[p] = g * src[p]!;
    gg[p] = g * g;
  }

  const meanI = applyMaskedBoxWithDen(guide, mask, boxMask, width, height, radius);
  const meanP = applyMaskedBoxWithDen(src, mask, boxMask, width, height, radius);
  const meanIp = applyMaskedBoxWithDen(gs, mask, boxMask, width, height, radius);
  const meanII = applyMaskedBoxWithDen(gg, mask, boxMask, width, height, radius);

  const aBuf = new Float32Array(total);
  const bBuf = new Float32Array(total);
  for (let p = 0; p < total; p++) {
    const mI = meanI[p]!;
    const mP = meanP[p]!;
    const covIp = meanIp[p]! - mI * mP;
    const varI = Math.max(0, meanII[p]! - mI * mI);
    const a = covIp / (varI + eps);
    aBuf[p] = a;
    bBuf[p] = mP - a * mI;
  }

  const meanA = applyMaskedBoxWithDen(aBuf, mask, boxMask, width, height, radius);
  const meanB = applyMaskedBoxWithDen(bBuf, mask, boxMask, width, height, radius);

  const out = new Float32Array(total);
  for (let p = 0; p < total; p++) {
    out[p] = meanA[p]! * guide[p]! + meanB[p]!;
  }
  return out;
}

/**
 * Resolution-independent detector for anisotropic horizontal heather yarn texture
 * inside the garment torso.
 */
export function detectHeatherTexture(
  lumBuf: Uint8Array,
  maskAlpha: Uint8Array,
  width: number,
  height: number,
): boolean {
  const step = Math.max(1, Math.round(width / 1000));
  const yStart = Math.round(height * 0.35);
  const yEnd = Math.round(height * 0.85) - step;
  const xStart = Math.round(width * 0.3);
  const xEnd = Math.round(width * 0.7) - step;

  let sumDv = 0;
  let sumDh = 0;
  let count = 0;

  for (let y = yStart; y < yEnd; y += step * 2) {
    const rowOff = y * width;
    const nextRowOff = (y + step) * width;
    for (let x = xStart; x < xEnd; x += step * 2) {
      const p = rowOff + x;
      if (
        maskAlpha[p]! < 200 ||
        maskAlpha[p + step]! < 200 ||
        maskAlpha[nextRowOff + x]! < 200
      ) {
        continue;
      }
      const l0 = lumBuf[p]!;
      sumDv += Math.abs(l0 - lumBuf[nextRowOff + x]!);
      sumDh += Math.abs(l0 - lumBuf[p + step]!);
      count++;
    }
  }

  if (count < 200) return false;
  const dv = sumDv / count;
  const dh = sumDh / count;
  return dv > 1.8 && dv / Math.max(dh, 0.1) > 1.25;
}

function deadzone(v: number, threshold: number): number {
  const av = Math.abs(v);
  if (av <= threshold) return 0;
  return Math.sign(v) * (av - threshold);
}

function downsample2x(
  src: Float32Array,
  width: number,
  height: number,
): { data: Float32Array; w2: number; h2: number } {
  const w2 = width >> 1;
  const h2 = height >> 1;
  const data = new Float32Array(w2 * h2);
  for (let y = 0; y < h2; y++) {
    const sy = y << 1;
    const row0 = sy * width;
    const row1 = (sy + 1) * width;
    const dstRow = y * w2;
    for (let x = 0; x < w2; x++) {
      const sx = x << 1;
      data[dstRow + x] =
        0.25 * (src[row0 + sx]! + src[row0 + sx + 1]! + src[row1 + sx]! + src[row1 + sx + 1]!);
    }
  }
  return { data, w2, h2 };
}

function upsampleBilinear(
  src: Float32Array,
  sw: number,
  sh: number,
  dw: number,
  dh: number,
): Float32Array {
  const out = new Float32Array(dw * dh);
  const scaleX = sw / dw;
  const scaleY = sh / dh;
  const maxSx = sw - 1.0001;
  const maxSy = sh - 1.0001;

  for (let y = 0; y < dh; y++) {
    const sy = Math.max(0, Math.min(maxSy, (y + 0.5) * scaleY - 0.5));
    const y0 = Math.floor(sy);
    const wy = sy - y0;
    const oneMinusWy = 1 - wy;
    const r0 = y0 * sw;
    const r1 = (y0 + 1) * sw;
    const dstRow = y * dw;

    for (let x = 0; x < dw; x++) {
      const sx = Math.max(0, Math.min(maxSx, (x + 0.5) * scaleX - 0.5));
      const x0 = Math.floor(sx);
      const wx = sx - x0;
      const top = src[r0 + x0]! * (1 - wx) + src[r0 + x0 + 1]! * wx;
      const bot = src[r1 + x0]! * (1 - wx) + src[r1 + x0 + 1]! * wx;
      out[dstRow + x] = top * oneMinusWy + bot * wy;
    }
  }
  return out;
}

interface OrientedSeamKernel {
  readonly tDx: Int32Array;
  readonly tDy: Int32Array;
  readonly nDx: Int32Array;
  readonly nDy: Int32Array;
  readonly thr: number;
}

const SEAM_ANGLES = 8;
const TANGENT_TAPS = [-8, -6, -4, -2, 0, 2, 4, 6, 8] as const;
const NORMAL_TAPS_D = [-4, 0, 4] as const;

const ORIENTED_SEAM_KERNELS: readonly OrientedSeamKernel[] = Array.from(
  { length: SEAM_ANGLES },
  (_, idx) => {
    const theta = (idx * Math.PI) / SEAM_ANGLES;
    const ct = Math.cos(theta);
    const st = Math.sin(theta);
    const nx = -st * 3;
    const ny = ct * 3;

    const tDx = new Int32Array(TANGENT_TAPS.length);
    const tDy = new Int32Array(TANGENT_TAPS.length);
    for (let i = 0; i < TANGENT_TAPS.length; i++) {
      const d = TANGENT_TAPS[i]!;
      tDx[i] = Math.round(d * ct);
      tDy[i] = Math.round(d * st);
    }

    const nDx = new Int32Array(6);
    const nDy = new Int32Array(6);
    let ni = 0;
    for (const side of [-1, 1] as const) {
      for (const d of NORMAL_TAPS_D) {
        nDx[ni] = Math.round(d * ct + side * nx);
        nDy[ni] = Math.round(d * st + side * ny);
        ni++;
      }
    }

    const cos2 = ct * ct;
    const thr = 2.6 + 3.2 * cos2 * cos2;
    return { tDx, tDy, nDx, nDy, thr };
  },
);

/**
 * 8-angle anisotropic dark-ridge seam detector recovering curved collar binding,
 * inner neck tape, curved armholes, and 45/135-degree sleeve cuff hems continuously.
 */
function computeMultiAngleDarkSeams(
  res: Float32Array,
  maskF: Float32Array,
  width: number,
  height: number,
  scale: number,
): Float32Array {
  const totalPixels = width * height;
  const bestRidge = new Float32Array(totalPixels);
  const kScale = Math.max(0.5, scale);

  const scaledKernels = ORIENTED_SEAM_KERNELS.map((k) => {
    const tOff = new Int32Array(k.tDx.length);
    const nOff = new Int32Array(k.nDx.length);
    for (let i = 0; i < k.tDx.length; i++) {
      const dx = Math.round(k.tDx[i]! * kScale);
      const dy = Math.round(k.tDy[i]! * kScale);
      tOff[i] = dy * width + dx;
    }
    for (let i = 0; i < k.nDx.length; i++) {
      const dx = Math.round(k.nDx[i]! * kScale);
      const dy = Math.round(k.nDy[i]! * kScale);
      nOff[i] = dy * width + dx;
    }
    return { tOff, nOff, thr: k.thr };
  });

  const margin = Math.ceil(9 * kScale);
  const yStart = margin;
  const yEnd = Math.max(yStart, height - margin);
  const xStart = margin;
  const xEnd = Math.max(xStart, width - margin);

  for (let y = yStart; y < yEnd; y++) {
    const row = y * width;
    for (let x = xStart; x < xEnd; x++) {
      const p = row + x;
      if (maskF[p]! <= 0.85) continue;

      let best = 0;
      for (let a = 0; a < SEAM_ANGLES; a++) {
        const kern = scaledKernels[a]!;
        const tOff = kern.tOff;
        const nOff = kern.nOff;

        let tSum = 0;
        let tW = 0;
        for (let i = 0; i < 9; i++) {
          const q = p + tOff[i]!;
          if (maskF[q]! > 0.85) {
            tSum += res[q]!;
            tW++;
          }
        }
        if (tW < 5) continue;
        const tAvg = tSum / tW;

        let nSum = 0;
        let nW = 0;
        for (let i = 0; i < 6; i++) {
          const q = p + nOff[i]!;
          if (maskF[q]! > 0.85) {
            nSum += res[q]!;
            nW++;
          }
        }
        if (nW < 3) continue;
        const nAvg = nSum / nW;

        const v1 = -tAvg;
        const v2 = 0.75 * (nAvg - tAvg);
        const valley = v1 < v2 ? v1 : v2;
        const resp = valley - kern.thr;
        if (resp > best) best = resp;
      }

      bestRidge[p] = best;
    }
  }

  const smoothed = maskedBoxFilter(bestRidge, maskF, width, height, 1, 1);
  const out = new Float32Array(totalPixels);
  for (let p = 0; p < totalPixels; p++) {
    out[p] = -smoothed[p]! * 1.65;
  }
  return out;
}

interface LowFreqFields {
  readonly smoothFoldBuf: Float32Array;
  readonly macroShadeBuf: Float32Array;
  readonly seamDetailBuf: Float32Array;
  readonly dispXBuf: Float32Array;
  readonly dispYBuf: Float32Array;
}

function computeLowFreqFields(
  lumF: Float32Array,
  maskF: Float32Array,
  width: number,
  height: number,
): LowFreqFields {
  const totalPixels = width * height;
  const scale = width / 1000;

  // Guided Filter smooths heather slubs while retaining natural garment folds & collar occlusion
  const rSmooth = Math.max(6, Math.round(18 * scale));
  const smooth = maskedGuidedFilter(lumF, lumF, maskF, width, height, rSmooth, 200);

  const rMacro = Math.max(14, Math.round(44 * scale));
  const macroShadeBuf = maskedBoxFilter(smooth, maskF, width, height, rMacro, rMacro);

  // Gentle fold deadzone (0.8) suppresses mottling while preserving natural drape ripples
  const smoothFoldBuf = new Float32Array(totalPixels);
  const res = new Float32Array(totalPixels);
  for (let p = 0; p < totalPixels; p++) {
    const m = maskF[p]!;
    const sm = smooth[p]!;
    if (m <= 0.01) {
      smoothFoldBuf[p] = sm;
      continue;
    }
    const macro = macroShadeBuf[p]!;
    const dev = sm - macro;
    const ad = Math.abs(dev);
    const damped = ad > 0.8 ? Math.sign(dev) * (ad - 0.8) * (ad / (ad + 0.8)) : 0;
    smoothFoldBuf[p] = macro + damped;
    res[p] = lumF[p]! - sm;
  }

  const seamDetailBuf = computeMultiAngleDarkSeams(res, maskF, width, height, scale);

  const dispXBuf = new Float32Array(totalPixels);
  const dispYBuf = new Float32Array(totalPixels);
  const wField = new Float32Array(totalPixels);
  for (let p = 0; p < totalPixels; p++) {
    wField[p] = maskF[p]! > 0.01 ? smoothFoldBuf[p]! - macroShadeBuf[p]! : 0;
  }

  for (let y = 0; y < height; y++) {
    const yPrev = y > 0 ? y - 1 : 0;
    const yNext = y < height - 1 ? y + 1 : height - 1;
    const row = y * width;
    const rowPrev = yPrev * width;
    const rowNext = yNext * width;
    for (let x = 0; x < width; x++) {
      const p = row + x;
      const m = maskF[p]!;
      if (m <= 0.01) continue;

      const xPrev = x > 0 ? x - 1 : 0;
      const xNext = x < width - 1 ? x + 1 : width - 1;
      const wCenter = wField[p]!;
      const wLeft = maskF[row + xPrev]! > 0.5 ? wField[row + xPrev]! : wCenter;
      const wRight = maskF[row + xNext]! > 0.5 ? wField[row + xNext]! : wCenter;
      const wUp = maskF[rowPrev + x]! > 0.5 ? wField[rowPrev + x]! : wCenter;
      const wDown = maskF[rowNext + x]! > 0.5 ? wField[rowNext + x]! : wCenter;

      const edgeDamp = clampVal((m - 0.85) / 0.15, 0, 1);
      const wgx = deadzone(0.5 * (wRight - wLeft) * scale, 0.08) * edgeDamp;
      const wgy = deadzone(0.5 * (wDown - wUp) * scale, 0.08) * edgeDamp;
      const wDamped = deadzone(wCenter, 0.8) * edgeDamp;

      dispXBuf[p] = wgx * 0.85 + wDamped * 0.12;
      dispYBuf[p] = wgy * 0.85 + wDamped * 0.1;
    }
  }

  return {
    smoothFoldBuf,
    macroShadeBuf,
    seamDetailBuf,
    dispXBuf,
    dispYBuf,
  };
}

/**
 * Computes mask-normalized Guided-Filter multi-scale textile maps, dark-crease
 * directional collar/stitch seam recovery, and float32 wrinkle displacement fields
 * with zero background bleed or heather mottling.
 */
export async function computeGuidedTextileMaps(
  lumBuf: Uint8Array,
  maskAlpha: Uint8Array,
  width: number,
  height: number,
): Promise<GuidedTextileMaps> {
  const totalPixels = width * height;
  const lumF = new Float32Array(totalPixels);
  const maskF = new Float32Array(totalPixels);

  for (let p = 0; p < totalPixels; p++) {
    lumF[p] = lumBuf[p]!;
    maskF[p] = maskAlpha[p]! / 255;
  }

  let smoothFoldBuf: Float32Array;
  let macroShadeBuf: Float32Array;
  let seamDetailBuf: Float32Array;
  let dispXBuf: Float32Array;
  let dispYBuf: Float32Array;

  if (width >= 1600 && height >= 1600) {
    const lum2 = downsample2x(lumF, width, height);
    const mask2 = downsample2x(maskF, width, height);
    const low = computeLowFreqFields(lum2.data, mask2.data, lum2.w2, lum2.h2);
    smoothFoldBuf = upsampleBilinear(low.smoothFoldBuf, lum2.w2, lum2.h2, width, height);
    macroShadeBuf = upsampleBilinear(low.macroShadeBuf, lum2.w2, lum2.h2, width, height);
    seamDetailBuf = upsampleBilinear(low.seamDetailBuf, lum2.w2, lum2.h2, width, height);
    dispXBuf = upsampleBilinear(low.dispXBuf, lum2.w2, lum2.h2, width, height);
    dispYBuf = upsampleBilinear(low.dispYBuf, lum2.w2, lum2.h2, width, height);
  } else {
    const low = computeLowFreqFields(lumF, maskF, width, height);
    smoothFoldBuf = low.smoothFoldBuf;
    macroShadeBuf = low.macroShadeBuf;
    seamDetailBuf = low.seamDetailBuf;
    dispXBuf = low.dispXBuf;
    dispYBuf = low.dispYBuf;
  }

  const rawFineBuf = new Float32Array(totalPixels);
  const lightingRgb = new Uint8Array(totalPixels * 3);
  const displacementRgb = new Uint8Array(totalPixels * 3);

  for (let p = 0; p < totalPixels; p++) {
    const ri = p * 3;
    const m = maskF[p]!;
    const smoothFold = smoothFoldBuf[p]!;

    if (m <= 0.01) {
      lightingRgb[ri] = clampByte(smoothFold);
      lightingRgb[ri + 1] = 128;
      lightingRgb[ri + 2] = clampByte(smoothFold);
      displacementRgb[ri] = 128;
      displacementRgb[ri + 1] = 128;
      displacementRgb[ri + 2] = 128;
      continue;
    }

    const rawFine = lumF[p]! - smoothFold;
    const seamDetail = seamDetailBuf[p]!;
    rawFineBuf[p] = rawFine;

    lightingRgb[ri] = clampByte(smoothFold);
    lightingRgb[ri + 1] = clampByte(128 + rawFine * 2);
    lightingRgb[ri + 2] = clampByte(smoothFold + seamDetail);

    displacementRgb[ri] = clampByte(128 + dispXBuf[p]! * 9);
    displacementRgb[ri + 1] = clampByte(128 + dispYBuf[p]! * 9);
    displacementRgb[ri + 2] = clampByte(128 + (smoothFold - macroShadeBuf[p]!) * 4);
  }

  return {
    smoothFoldBuf,
    macroShadeBuf,
    seamDetailBuf,
    rawFineBuf,
    dispXBuf,
    dispYBuf,
    detectedHeather: detectHeatherTexture(lumBuf, maskAlpha, width, height),
    lightingRgb,
    displacementRgb,
  };
}

/**
 * Legacy-compatible alias delegating to computeGuidedTextileMaps.
 */
export const computeMaskAwareMaps = computeGuidedTextileMaps;

function hash2D(ix: number, iy: number): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  n = n ^ (n >>> 16);
  return ((n & 0x7fffffff) / 0x3fffffff) - 1;
}

function valueNoise2D(fx: number, fy: number): number {
  const ix = Math.floor(fx);
  const iy = Math.floor(fy);
  const tx = fx - ix;
  const ty = fy - iy;
  const ux = tx * tx * (3 - 2 * tx);
  const uy = ty * ty * (3 - 2 * ty);

  const n00 = hash2D(ix, iy);
  const n10 = hash2D(ix + 1, iy);
  const n01 = hash2D(ix, iy + 1);
  const n11 = hash2D(ix + 1, iy + 1);

  const nx0 = n00 + (n10 - n00) * ux;
  const nx1 = n01 + (n11 - n01) * ux;
  return nx0 + (nx1 - nx0) * uy;
}

const JERSEY_TILE_SIZE = 128;
const JERSEY_TILE_MASK = JERSEY_TILE_SIZE - 1;
const COTTON_JERSEY_TILE = new Float32Array(JERSEY_TILE_SIZE * JERSEY_TILE_SIZE);
{
  const rawTile = new Float32Array(JERSEY_TILE_SIZE * JERSEY_TILE_SIZE);
  let sum = 0;
  for (let y = 0; y < JERSEY_TILE_SIZE; y++) {
    for (let x = 0; x < JERSEY_TILE_SIZE; x++) {
      const wale = Math.sin((x * 2 * Math.PI) / 3.2) * 0.18;
      const loop = Math.sin((y * 2 * Math.PI) / 2.56 + x * 0.4) * 0.14;
      const n =
        0.55 * hash2D(x & JERSEY_TILE_MASK, y & JERSEY_TILE_MASK) +
        0.45 * hash2D((x >> 1) & 63, (y >> 1) & 63);
      const val = wale + loop + n * 0.72;
      rawTile[y * JERSEY_TILE_SIZE + x] = val;
      sum += val;
    }
  }
  const mean = sum / rawTile.length;
  let sq = 0;
  for (let i = 0; i < rawTile.length; i++) {
    const d = rawTile[i]! - mean;
    sq += d * d;
  }
  const invStd = sq > 1e-8 ? 1 / Math.sqrt(sq / rawTile.length) : 1;
  for (let i = 0; i < rawTile.length; i++) {
    COTTON_JERSEY_TILE[i] = (rawTile[i]! - mean) * invStd;
  }
}

/**
 * Tileable combed-cotton jersey micro-knit texture (zero mean, unit std).
 */
export function sampleCottonMicroGrain(x: number, y: number, canvasScale: number): number {
  const shift = canvasScale >= 1.5 ? 1 : 0;
  const tx = (x >> shift) & JERSEY_TILE_MASK;
  const ty = (y >> shift) & JERSEY_TILE_MASK;
  return COTTON_JERSEY_TILE[ty * JERSEY_TILE_SIZE + tx]!;
}

/**
 * Deterministic multi-octave anisotropic horizontal marled yarn synthesis in [-1, 1]
 * for rendering HEATHER colorways from a SOLID blank base.
 */
export function sampleSyntheticHeather(x: number, y: number, canvasScale: number): number {
  const s = Math.max(0.75, canvasScale);
  const oct1 = valueNoise2D(x / (14 * s), y / (1.8 * s));
  const oct2 = valueNoise2D(x / (6 * s) + 31.7, y / (1.1 * s) + 12.4);
  const oct3 = valueNoise2D(x / (2.8 * s) + 5.2, y / (0.9 * s) + 43.9);
  return 0.55 * oct1 + 0.3 * oct2 + 0.15 * oct3;
}

export interface RecolorFabricPixelInput {
  readonly targetLinearRgb: readonly [number, number, number];
  readonly targetLum: number;
  readonly smoothFoldL: number;
  readonly seamDetail: number;
  readonly rawFine: number;
  readonly medianChestLum: number;
  readonly targetPattern: TextilePattern;
  readonly sourcePattern: TextilePattern;
  readonly x?: number;
  readonly y?: number;
  readonly canvasScale?: number;
}

/**
 * Recolors a single garment pixel in linear RGB using two-lobe cloth reflectance
 * (diffuse + neutral softbox sheen), structure-coherent seams, and pattern synthesis.
 */
export function recolorFabricPixelLinear(
  input: RecolorFabricPixelInput,
): [number, number, number] {
  const px = input.x ?? 0;
  const py = input.y ?? 0;
  const scale = input.canvasScale ?? 1;
  const isHeather = input.targetPattern === 'HEATHER';

  let effL: number;
  if (isHeather && input.sourcePattern === 'HEATHER') {
    effL = input.smoothFoldL + 0.92 * input.rawFine;
  } else if (isHeather) {
    const synth = sampleSyntheticHeather(px, py, scale);
    const amp = input.medianChestLum * 0.055;
    effL = input.smoothFoldL + 0.9 * input.seamDetail + 0.25 * input.rawFine + amp * synth;
  } else if (input.targetPattern === 'GARMENT_DYED') {
    const seamPatina =
      input.medianChestLum * 0.045 * clampVal(Math.abs(input.seamDetail) / 7.5, 0, 1);
    const micro = 0.011 * input.medianChestLum * sampleCottonMicroGrain(px, py, scale);
    effL = input.smoothFoldL + 0.95 * input.seamDetail + seamPatina + micro;
  } else if (input.sourcePattern !== 'HEATHER') {
    effL = input.smoothFoldL + 0.88 * input.rawFine;
  } else {
    const micro = 0.011 * input.medianChestLum * sampleCottonMicroGrain(px, py, scale);
    effL = input.smoothFoldL + input.seamDetail + micro;
  }

  const relL = clampVal(effL / input.medianChestLum, 0.32, 1.6);
  const irr = lookupIrr(relL);

  const [tR, tG, tB] = input.targetLinearRgb;
  const maxChan = Math.max(tR, tG, tB);
  const minChan = Math.min(tR, tG, tB);
  const sat = maxChan > 1e-4 ? (maxChan - minChan) / maxChan : 0;

  let shade: number;
  let sheen: number;
  if (input.targetLum > 0.78) {
    shade = clampVal(1.0 + (isHeather ? 0.88 : 0.78) * (irr - 1.0), 0.5, 1.15);
    sheen = 0.012 * smoothstep(0.92, 1.35, irr);
  } else if (input.targetLum < 0.25) {
    shade = clampVal(1.0 + 1.08 * (irr - 1.0), 0.3, 1.45);
    sheen = (0.016 + 0.012 * sat) * smoothstep(0.88, 1.35, irr);
  } else {
    shade = clampVal(1.0 + (1.0 + 0.08 * sat) * (irr - 1.0), 0.32, 1.42);
    sheen = (0.016 + 0.014 * sat) * smoothstep(0.88, 1.35, irr);
  }

  const albedoScale = maxChan > 0.84 ? (0.84 + (maxChan - 0.84) * 0.25) / maxChan : 1.0;

  return [
    clampVal(tR * albedoScale * shade + sheen, 0, 1),
    clampVal(tG * albedoScale * shade + sheen, 0, 1),
    clampVal(tB * albedoScale * shade + sheen, 0, 1),
  ];
}

export interface RecolorCanvasLinearInput {
  readonly width: number;
  readonly height: number;
  readonly maskAlpha: Uint8Array;
  readonly maps: GuidedTextileMaps;
  readonly medianChestLum: number;
  readonly targetLinearRgb: readonly [number, number, number];
  readonly targetLum: number;
  readonly targetPattern: TextilePattern;
  readonly sourcePattern: TextilePattern;
  readonly outLinearRgb: Float32Array;
}

/**
 * Zero-allocation batch linear-RGB garment recoloring onto STUDIO_BACKDROP_LINEAR_RGB.
 */
export function recolorCanvasLinear(input: RecolorCanvasLinearInput): void {
  const { width, height, maskAlpha, maps, medianChestLum, targetLum, outLinearRgb } = input;
  const { smoothFoldBuf, seamDetailBuf, rawFineBuf } = maps;
  const [bgLinR, bgLinG, bgLinB] = STUDIO_BACKDROP_LINEAR_RGB;
  const [tR, tG, tB] = input.targetLinearRgb;
  const maxChan = Math.max(tR, tG, tB);
  const minChan = Math.min(tR, tG, tB);
  const sat = maxChan > 1e-4 ? (maxChan - minChan) / maxChan : 0;
  const albedoScale = maxChan > 0.84 ? (0.84 + (maxChan - 0.84) * 0.25) / maxChan : 1.0;
  const effTR = tR * albedoScale;
  const effTG = tG * albedoScale;
  const effTB = tB * albedoScale;

  const isHeather = input.targetPattern === 'HEATHER';
  let kShade: number;
  let minShade: number;
  let maxShade: number;
  let sheenGain: number;
  let sheenStart: number;
  if (targetLum > 0.78) {
    kShade = isHeather ? 0.88 : 0.78;
    minShade = 0.5;
    maxShade = 1.15;
    sheenGain = 0.012;
    sheenStart = 0.92;
  } else if (targetLum < 0.25) {
    kShade = 1.08;
    minShade = 0.3;
    maxShade = 1.45;
    sheenGain = 0.016 + 0.012 * sat;
    sheenStart = 0.88;
  } else {
    kShade = 1.0 + 0.08 * sat;
    minShade = 0.32;
    maxShade = 1.42;
    sheenGain = 0.016 + 0.014 * sat;
    sheenStart = 0.88;
  }

  const sheenSpanInv = 1 / (1.35 - sheenStart);
  const invMedian = 1 / medianChestLum;
  const canvasScale = width / 1000;
  const grainShift = canvasScale >= 1.5 ? 1 : 0;
  const isSourceHeather = input.sourcePattern === 'HEATHER' || maps.detectedHeather;
  // Modes: 0=HEATHER_FROM_HEATHER, 1=SYNTH_HEATHER, 2=GARMENT_DYED, 3=SOLID_FROM_SOLID, 4=SOLID_FROM_HEATHER
  const mode =
    isHeather && isSourceHeather
      ? 0
      : isHeather
        ? 1
        : input.targetPattern === 'GARMENT_DYED'
          ? 2
          : !isSourceHeather
            ? 3
            : 4;

  const synthAmp = medianChestLum * 0.055;
  const microAmp = medianChestLum * 0.011;
  const patinaAmp = medianChestLum * 0.045;

  for (let y = 0; y < height; y++) {
    const rowOff = y * width;
    const tyOff = ((y >> grainShift) & JERSEY_TILE_MASK) * JERSEY_TILE_SIZE;
    for (let x = 0; x < width; x++) {
      const p = rowOff + x;
      const ri = p * 3;
      const alpha = maskAlpha[p]! / 255;
      if (alpha <= 0.002) {
        outLinearRgb[ri] = bgLinR;
        outLinearRgb[ri + 1] = bgLinG;
        outLinearRgb[ri + 2] = bgLinB;
        continue;
      }

      const smoothFold = smoothFoldBuf[p]!;
      let effL: number;
      if (mode === 0) {
        effL = smoothFold + 0.92 * rawFineBuf[p]!;
      } else if (mode === 1) {
        effL =
          smoothFold +
          0.9 * seamDetailBuf[p]! +
          0.25 * rawFineBuf[p]! +
          synthAmp * sampleSyntheticHeather(x, y, canvasScale);
      } else if (mode === 2) {
        const seam = seamDetailBuf[p]!;
        const patina = patinaAmp * clampVal(Math.abs(seam) / 7.5, 0, 1);
        const grain = COTTON_JERSEY_TILE[tyOff + ((x >> grainShift) & JERSEY_TILE_MASK)]!;
        effL = smoothFold + 0.95 * seam + patina + microAmp * grain;
      } else if (mode === 3) {
        effL = smoothFold + 0.88 * rawFineBuf[p]!;
      } else {
        const grain = COTTON_JERSEY_TILE[tyOff + ((x >> grainShift) & JERSEY_TILE_MASK)]!;
        effL = smoothFold + seamDetailBuf[p]! + microAmp * grain;
      }

      const irr = lookupIrr(effL * invMedian);
      let shade = 1.0 + kShade * (irr - 1.0);
      if (shade < minShade) shade = minShade;
      else if (shade > maxShade) shade = maxShade;

      let sheen = 0;
      if (irr > sheenStart) {
        const t = irr >= 1.35 ? 1 : (irr - sheenStart) * sheenSpanInv;
        sheen = sheenGain * t * t * (3 - 2 * t);
      }

      const sr = clampVal(effTR * shade + sheen, 0, 1);
      const sg = clampVal(effTG * shade + sheen, 0, 1);
      const sb = clampVal(effTB * shade + sheen, 0, 1);

      const invAlpha = 1 - alpha;
      outLinearRgb[ri] = bgLinR * invAlpha + sr * alpha;
      outLinearRgb[ri + 1] = bgLinG * invAlpha + sg * alpha;
      outLinearRgb[ri + 2] = bgLinB * invAlpha + sb * alpha;
    }
  }
}

/**
 * Recolors a single garment pixel and returns sRGB byte values [R, G, B].
 */
export function recolorFabricPixel(input: RecolorFabricPixelInput): [number, number, number] {
  const [lr, lg, lb] = recolorFabricPixelLinear(input);
  return [linearToSrgb(lr), linearToSrgb(lg), linearToSrgb(lb)];
}

export interface BlendDtgInkPixelInput {
  readonly artR: number;
  readonly artG: number;
  readonly artB: number;
  readonly targetLum: number;
  readonly smoothFoldL: number;
  readonly seamDetail?: number;
  readonly medianChestLum: number;
  readonly hasWhiteUnderbase?: boolean;
  readonly foldDampening?: number;
  readonly x?: number;
  readonly y?: number;
  readonly canvasScale?: number;
}

export interface BlendDtgInkLinearInput {
  readonly aLinR: number;
  readonly aLinG: number;
  readonly aLinB: number;
  readonly targetLum: number;
  readonly smoothFoldL: number;
  readonly seamDetail?: number;
  readonly medianChestLum: number;
  readonly hasWhiteUnderbase?: boolean;
  readonly foldDampening?: number;
  readonly x?: number;
  readonly y?: number;
  readonly canvasScale?: number;
}

/**
 * Exterior border-seeded BFS flood-fill mask extraction over near-white studio pixels.
 * Preserves interior #FFFFFF stripes, tie-dye patches, and white raglan panels at 255
 * while feathering only the exterior silhouette boundary.
 */
export function extractExteriorWhiteMask(
  rgbBuf: Uint8Array | Buffer,
  width: number,
  height: number,
  channels: 3 | 4 = 3,
): Uint8Array {
  const total = width * height;
  const exterior = new Uint8Array(total);
  const distBuf = new Float32Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  for (let p = 0; p < total; p++) {
    const si = p * channels;
    const r = rgbBuf[si]!;
    const g = rgbBuf[si + 1]!;
    const b = rgbBuf[si + 2]!;
    const dr = 255 - r;
    const dg = 255 - g;
    const db = 255 - b;
    distBuf[p] = Math.sqrt(dr * dr + dg * dg + db * db);
  }

  const trySeed = (p: number) => {
    if (exterior[p]! === 1) return;
    if (distBuf[p]! < 38) {
      exterior[p] = 1;
      queue[tail++] = p;
    }
  };

  for (let x = 0; x < width; x++) {
    trySeed(x);
    trySeed((height - 1) * width + x);
  }
  for (let y = 1; y < height - 1; y++) {
    trySeed(y * width);
    trySeed(y * width + width - 1);
  }

  while (head < tail) {
    const p = queue[head++]!;
    const x = p % width;
    const y = (p - x) / width;

    if (x > 0) {
      const n = p - 1;
      if (exterior[n] === 0 && distBuf[n]! < 34) {
        exterior[n] = 1;
        queue[tail++] = n;
      }
    }
    if (x + 1 < width) {
      const n = p + 1;
      if (exterior[n] === 0 && distBuf[n]! < 34) {
        exterior[n] = 1;
        queue[tail++] = n;
      }
    }
    if (y > 0) {
      const n = p - width;
      if (exterior[n] === 0 && distBuf[n]! < 34) {
        exterior[n] = 1;
        queue[tail++] = n;
      }
    }
    if (y + 1 < height) {
      const n = p + width;
      if (exterior[n] === 0 && distBuf[n]! < 34) {
        exterior[n] = 1;
        queue[tail++] = n;
      }
    }
  }

  const mask = new Uint8Array(total);
  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) {
      const p = row + x;
      if (exterior[p] === 1) {
        mask[p] = 0;
        continue;
      }
      const touchesExterior =
        (x > 0 && exterior[p - 1] === 1) ||
        (x + 1 < width && exterior[p + 1] === 1) ||
        (y > 0 && exterior[p - width] === 1) ||
        (y + 1 < height && exterior[p + width] === 1);
      if (touchesExterior) {
        mask[p] = clampByte(smoothstep(6, 36, distBuf[p]!) * 255);
      } else {
        mask[p] = 255;
      }
    }
  }

  return mask;
}

export interface RenderTiledPatternCanvasInput {
  readonly width: number;
  readonly height: number;
  readonly maskAlpha: Uint8Array;
  readonly maps: GuidedTextileMaps;
  readonly medianChestLum: number;
  readonly swatchRgb: Uint8Array | Buffer;
  readonly swatchW: number;
  readonly swatchH: number;
  readonly tileRepeatScale?: number;
  readonly outLinearRgb: Float32Array;
}

/**
 * Wraps a repeating fabric swatch across garment displacement fields and shades
 * it in linear RGB using two-lobe fold irradiance, softbox sheen, and seams.
 */
export function renderTiledPatternCanvasLinear(input: RenderTiledPatternCanvasInput): void {
  const { width, height, maskAlpha, maps, medianChestLum, swatchRgb, swatchW, swatchH, outLinearRgb } =
    input;
  const { smoothFoldBuf, seamDetailBuf, dispXBuf, dispYBuf } = maps;
  const [bgLinR, bgLinG, bgLinB] = STUDIO_BACKDROP_LINEAR_RGB;

  const tileWorldSize = Math.max(64, Math.round(width * (input.tileRepeatScale ?? 0.28)));
  const scaleToSwatchX = swatchW / tileWorldSize;
  const scaleToSwatchY = swatchH / tileWorldSize;
  const invMedian = 1 / medianChestLum;
  const dispGain = (width / 1000) * 1.4;

  for (let y = 0; y < height; y++) {
    const rowOff = y * width;
    for (let x = 0; x < width; x++) {
      const p = rowOff + x;
      const ri = p * 3;
      const alpha = maskAlpha[p]! / 255;
      if (alpha <= 0.002) {
        outLinearRgb[ri] = bgLinR;
        outLinearRgb[ri + 1] = bgLinG;
        outLinearRgb[ri + 2] = bgLinB;
        continue;
      }

      const sxRaw = (x + dispXBuf[p]! * dispGain) * scaleToSwatchX;
      const syRaw = (y + dispYBuf[p]! * dispGain) * scaleToSwatchY;
      const sxWrap = ((sxRaw % swatchW) + swatchW) % swatchW;
      const syWrap = ((syRaw % swatchH) + swatchH) % swatchH;

      const x0 = Math.floor(sxWrap) % swatchW;
      const y0 = Math.floor(syWrap) % swatchH;
      const x1 = (x0 + 1) % swatchW;
      const y1 = (y0 + 1) % swatchH;
      const wx = sxWrap - Math.floor(sxWrap);
      const wy = syWrap - Math.floor(syWrap);

      const i00 = (y0 * swatchW + x0) * 3;
      const i10 = (y0 * swatchW + x1) * 3;
      const i01 = (y1 * swatchW + x0) * 3;
      const i11 = (y1 * swatchW + x1) * 3;

      const w00 = (1 - wx) * (1 - wy);
      const w10 = wx * (1 - wy);
      const w01 = (1 - wx) * wy;
      const w11 = wx * wy;

      const tR =
        srgbToLinear(swatchRgb[i00]!) * w00 +
        srgbToLinear(swatchRgb[i10]!) * w10 +
        srgbToLinear(swatchRgb[i01]!) * w01 +
        srgbToLinear(swatchRgb[i11]!) * w11;
      const tG =
        srgbToLinear(swatchRgb[i00 + 1]!) * w00 +
        srgbToLinear(swatchRgb[i10 + 1]!) * w10 +
        srgbToLinear(swatchRgb[i01 + 1]!) * w01 +
        srgbToLinear(swatchRgb[i11 + 1]!) * w11;
      const tB =
        srgbToLinear(swatchRgb[i00 + 2]!) * w00 +
        srgbToLinear(swatchRgb[i10 + 2]!) * w10 +
        srgbToLinear(swatchRgb[i01 + 2]!) * w01 +
        srgbToLinear(swatchRgb[i11 + 2]!) * w11;

      const effL = smoothFoldBuf[p]! + 0.9 * seamDetailBuf[p]!;
      const irr = lookupIrr(effL * invMedian);
      const shade = clampVal(1.0 + 0.95 * (irr - 1.0), 0.35, 1.38);
      const sheen = 0.015 * smoothstep(0.9, 1.35, irr);

      const sr = clampVal(tR * shade + sheen, 0, 1);
      const sg = clampVal(tG * shade + sheen, 0, 1);
      const sb = clampVal(tB * shade + sheen, 0, 1);

      const invAlpha = 1 - alpha;
      outLinearRgb[ri] = bgLinR * invAlpha + sr * alpha;
      outLinearRgb[ri + 1] = bgLinG * invAlpha + sg * alpha;
      outLinearRgb[ri + 2] = bgLinB * invAlpha + sb * alpha;
    }
  }
}

/**
 * Physically continuous DTG ink model accepting and returning linear RGB [0..1]
 * with neutral matte black ink floor, smooth dark-underbase transition, and
 * shared garment fold/weave shading.
 */
export function blendDtgInkFromLinear(
  input: BlendDtgInkLinearInput,
): [number, number, number] {
  const { aLinR, aLinG, aLinB } = input;
  const baseInkR = INK_FLOOR_LINEAR + aLinR * (1 - INK_FLOOR_LINEAR);
  const baseInkG = INK_FLOOR_LINEAR + aLinG * (1 - INK_FLOOR_LINEAR);
  const baseInkB = INK_FLOOR_LINEAR + aLinB * (1 - INK_FLOOR_LINEAR);

  const artLum = 0.2126 * aLinR + 0.7152 * aLinG + 0.0722 * aLinB;
  const damp = clampVal(input.foldDampening ?? 0, 0, 0.9);
  const baseFold =
    input.smoothFoldL * (1 - damp) + input.medianChestLum * damp;
  const seamWeight = input.hasWhiteUnderbase ? 0.15 * (1 - damp) : 0.35;
  const effFold = baseFold + seamWeight * (input.seamDetail ?? 0);
  const foldIrr = Math.pow(clampVal(effFold / input.medianChestLum, 0.58, 1.35), 2.1);

  const weave =
    input.x !== undefined && input.y !== undefined
      ? sampleCottonMicroGrain(input.x, input.y, input.canvasScale ?? 1)
      : 0;
  const darkWeight = input.hasWhiteUnderbase
    ? 1.0
    : clampVal((0.4 - input.targetLum) / 0.28, 0, 1);
  const foldGain = 1.0 + (1.12 - 0.35 * darkWeight) * (foldIrr - 1.0);
  const weaveGain = 1.0 + (0.018 - 0.01 * darkWeight) * weave;
  const gain = foldGain * weaveGain;
  const inkSpec = (0.014 + 0.016 * (1 - artLum)) * smoothstep(0.92, 1.35, foldIrr);

  return [
    clampVal(baseInkR * gain + inkSpec, 0, 1),
    clampVal(baseInkG * gain + inkSpec, 0, 1),
    clampVal(baseInkB * gain + inkSpec, 0, 1),
  ];
}

/**
 * Physically continuous DTG ink model returning linear RGB [R, G, B] with neutral
 * matte black ink floor, smooth dark-underbase transition, and shared fold/weave shading.
 */
export function blendDtgInkPixelLinear(
  input: BlendDtgInkPixelInput,
): [number, number, number] {
  return blendDtgInkFromLinear({
    aLinR: srgbFloatToLinear(input.artR),
    aLinG: srgbFloatToLinear(input.artG),
    aLinB: srgbFloatToLinear(input.artB),
    targetLum: input.targetLum,
    smoothFoldL: input.smoothFoldL,
    ...(input.seamDetail !== undefined ? { seamDetail: input.seamDetail } : {}),
    medianChestLum: input.medianChestLum,
    ...(input.hasWhiteUnderbase !== undefined ? { hasWhiteUnderbase: input.hasWhiteUnderbase } : {}),
    ...(input.foldDampening !== undefined ? { foldDampening: input.foldDampening } : {}),
    ...(input.x !== undefined ? { x: input.x } : {}),
    ...(input.y !== undefined ? { y: input.y } : {}),
    ...(input.canvasScale !== undefined ? { canvasScale: input.canvasScale } : {}),
  });
}

/**
 * Physically continuous DTG ink model returning sRGB bytes [R, G, B].
 */
export function blendDtgInkPixel(input: BlendDtgInkPixelInput): [number, number, number] {
  const [lr, lg, lb] = blendDtgInkPixelLinear(input);
  return [linearToSrgb(lr), linearToSrgb(lg), linearToSrgb(lb)];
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
