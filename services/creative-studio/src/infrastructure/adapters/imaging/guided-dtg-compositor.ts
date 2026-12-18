import { createHash } from 'node:crypto';
import type {
  BlankCategory,
  ColorwayContrastSpecDto,
  PrintPlacement,
  PrintZoneVisualCalibrationDto,
  TextilePattern,
} from '@cilqe/generated-types';
import sharp from 'sharp';
import type { GarmentCalibrationLayers } from '../../../domain/ports/garment-calibration-vision.port.js';
import type { RelightAspectRatio } from '../../../domain/ports/garment-relight.port.js';
import type { RenderedImageResult } from '../../../domain/ports/mockup-compositor.port.js';
import {
  RENDER_TARGET_SIZE_PX,
  blendDtgInkPixelLinear,
  clampByte,
  clampVal,
  computeGuidedTextileMaps,
  linearToSrgb,
  parseHexRgb,
  smoothstep,
  srgbToLinear,
} from './textile-recolor.js';

const SUPPORTED_RATIOS: readonly { readonly label: RelightAspectRatio; readonly value: number }[] = [
  { label: '4:5', value: 4 / 5 },
  { label: '3:4', value: 3 / 4 },
  { label: '2:3', value: 2 / 3 },
  { label: '1:1', value: 1 },
  { label: '4:3', value: 4 / 3 },
  { label: '3:2', value: 3 / 2 },
  { label: '16:9', value: 16 / 9 },
];

export function pickNearestAspectRatio(width: number, height: number): RelightAspectRatio {
  if (width <= 0 || height <= 0) return '1:1';
  const ratio = width / height;
  let best = SUPPORTED_RATIOS[0]!;
  let bestErr = Math.abs(Math.log(ratio / best.value));
  for (const cand of SUPPORTED_RATIOS) {
    const err = Math.abs(Math.log(ratio / cand.value));
    if (err < bestErr) {
      best = cand;
      bestErr = err;
    }
  }
  return best.label;
}

export function rgbToLabD65(r: number, g: number, b: number): [number, number, number] {
  const lr = srgbToLinear(r);
  const lg = srgbToLinear(g);
  const lb = srgbToLinear(b);
  const x = (0.4124564 * lr + 0.3575761 * lg + 0.1804375 * lb) / 0.95047;
  const y = 0.2126729 * lr + 0.7151522 * lg + 0.072175 * lb;
  const z = (0.0193339 * lr + 0.119192 * lg + 0.9503041 * lb) / 1.08883;
  const f = (t: number): number => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const fx = f(x);
  const fy = f(y);
  const fz = f(z);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

export function deltaE2000(
  lab1: readonly [number, number, number],
  lab2: readonly [number, number, number],
): number {
  const [L1, a1, b1] = lab1;
  const [L2, a2, b2] = lab2;
  const rad2deg = (r: number): number => (r * 180) / Math.PI;
  const deg2rad = (d: number): number => (d * Math.PI) / 180;

  const C1 = Math.hypot(a1, b1);
  const C2 = Math.hypot(a2, b2);
  const Cbar = (C1 + C2) / 2;
  const Cbar7 = Math.pow(Cbar, 7);
  const G = 0.5 * (1 - Math.sqrt(Cbar7 / (Cbar7 + Math.pow(25, 7))));
  const a1p = (1 + G) * a1;
  const a2p = (1 + G) * a2;
  const C1p = Math.hypot(a1p, b1);
  const C2p = Math.hypot(a2p, b2);

  const hp = (bp: number, ap: number): number => {
    if (bp === 0 && ap === 0) return 0;
    const deg = rad2deg(Math.atan2(bp, ap));
    return deg >= 0 ? deg : deg + 360;
  };
  const h1p = hp(b1, a1p);
  const h2p = hp(b2, a2p);

  const dLp = L2 - L1;
  const dCp = C2p - C1p;
  let dhp = 0;
  if (C1p * C2p !== 0) {
    if (Math.abs(h2p - h1p) <= 180) dhp = h2p - h1p;
    else if (h2p - h1p > 180) dhp = h2p - h1p - 360;
    else dhp = h2p - h1p + 360;
  }
  const dHp = 2 * Math.sqrt(C1p * C2p) * Math.sin(deg2rad(dhp / 2));

  const Lbarp = (L1 + L2) / 2;
  const Cbarp = (C1p + C2p) / 2;
  let hbarp = h1p + h2p;
  if (C1p * C2p !== 0) {
    if (Math.abs(h1p - h2p) <= 180) hbarp = (h1p + h2p) / 2;
    else if (h1p + h2p < 360) hbarp = (h1p + h2p + 360) / 2;
    else hbarp = (h1p + h2p - 360) / 2;
  }

  const T =
    1 -
    0.17 * Math.cos(deg2rad(hbarp - 30)) +
    0.24 * Math.cos(deg2rad(2 * hbarp)) +
    0.32 * Math.cos(deg2rad(3 * hbarp + 6)) -
    0.2 * Math.cos(deg2rad(4 * hbarp - 63));
  const dTheta = 30 * Math.exp(-Math.pow((hbarp - 275) / 25, 2));
  const Cbarp7 = Math.pow(Cbarp, 7);
  const Rc = 2 * Math.sqrt(Cbarp7 / (Cbarp7 + Math.pow(25, 7)));
  const Lbarp50Sq = Math.pow(Lbarp - 50, 2);
  const Sl = 1 + (0.015 * Lbarp50Sq) / Math.sqrt(20 + Lbarp50Sq);
  const Sc = 1 + 0.045 * Cbarp;
  const Sh = 1 + 0.015 * Cbarp * T;
  const Rt = -Math.sin(deg2rad(2 * dTheta)) * Rc;

  return Math.sqrt(
    Math.pow(dLp / Sl, 2) +
      Math.pow(dCp / Sc, 2) +
      Math.pow(dHp / Sh, 2) +
      Rt * (dCp / Sc) * (dHp / Sh),
  );
}

function medianSorted(values: number[], fallback: number): number {
  if (values.length === 0) return fallback;
  values.sort((a, b) => a - b);
  return values[Math.floor(values.length / 2)]!;
}

function applyChestDeltaE00Calibration(params: {
  readonly surfaceLinear: Float32Array;
  readonly garmentAlpha: Uint8Array;
  readonly width: number;
  readonly height: number;
  readonly targetHex: string;
  readonly visualCalibration?: PrintZoneVisualCalibrationDto | null;
}): void {
  const { surfaceLinear, garmentAlpha, width, height, targetHex, visualCalibration } = params;
  const [tr, tg, tb] = parseHexRgb(targetHex);
  const targetLab = rgbToLabD65(tr, tg, tb);
  const tLinR = Math.max(0.01, srgbToLinear(tr));
  const tLinG = Math.max(0.01, srgbToLinear(tg));
  const tLinB = Math.max(0.01, srgbToLinear(tb));

  const reg = visualCalibration?.region;
  const cx0 = Math.round((reg ? reg.xNorm + reg.widthNorm * 0.2 : 0.4) * width);
  const cy0 = Math.round((reg ? reg.yNorm + reg.heightNorm * 0.2 : 0.35) * height);
  const cx1 = Math.round((reg ? reg.xNorm + reg.widthNorm * 0.8 : 0.6) * width);
  const cy1 = Math.round((reg ? reg.yNorm + reg.heightNorm * 0.8 : 0.5) * height);

  const sampleMedianChestLinear = (): [number, number, number] | null => {
    const rs: number[] = [];
    const gs: number[] = [];
    const bs: number[] = [];
    for (let y = Math.max(0, cy0); y < Math.min(height, cy1); y += 2) {
      const row = y * width;
      for (let x = Math.max(0, cx0); x < Math.min(width, cx1); x += 2) {
        const p = row + x;
        if (garmentAlpha[p]! < 220) continue;
        const ri = p * 3;
        rs.push(surfaceLinear[ri]!);
        gs.push(surfaceLinear[ri + 1]!);
        bs.push(surfaceLinear[ri + 2]!);
      }
    }
    if (rs.length < 16) return null;
    return [medianSorted(rs, tLinR), medianSorted(gs, tLinG), medianSorted(bs, tLinB)];
  };

  for (let iter = 0; iter < 4; iter++) {
    const cur = sampleMedianChestLinear();
    if (!cur) break;
    const curLab = rgbToLabD65(
      clampByte(linearToSrgb(cur[0])),
      clampByte(linearToSrgb(cur[1])),
      clampByte(linearToSrgb(cur[2])),
    );
    if (deltaE2000(curLab, targetLab) <= 1.2) break;

    const gainR = clampVal(tLinR / Math.max(0.003, cur[0]), 0.35, 4.5);
    const gainG = clampVal(tLinG / Math.max(0.003, cur[1]), 0.35, 4.5);
    const gainB = clampVal(tLinB / Math.max(0.003, cur[2]), 0.35, 4.5);

    const total = width * height;
    for (let p = 0; p < total; p++) {
      const ga = garmentAlpha[p]!;
      if (ga === 0) continue;
      const ri = p * 3;
      const w = ga / 255;
      const r = surfaceLinear[ri]!;
      const g = surfaceLinear[ri + 1]!;
      const b = surfaceLinear[ri + 2]!;
      surfaceLinear[ri] = r * (1 - w) + clampVal(r * gainR, 0, 1) * w;
      surfaceLinear[ri + 1] = g * (1 - w) + clampVal(g * gainG, 0, 1) * w;
      surfaceLinear[ri + 2] = b * (1 - w) + clampVal(b * gainB, 0, 1) * w;
    }
  }
}

export interface CompositeGuidedDtgMockupInput {
  readonly origPhotoBytes: Uint8Array;
  readonly relitBlankBytes: Uint8Array;
  readonly artworkBytes: Uint8Array;
  readonly category: BlankCategory;
  readonly view: string;
  readonly placement: PrintPlacement;
  readonly colorHex?: string;
  readonly textilePattern?: TextilePattern;
  readonly contrastSpec?: ColorwayContrastSpecDto;
  readonly skipRecolor?: boolean;
  readonly widthInches?: number;
  readonly heightInches?: number;
  readonly visualCalibration?: PrintZoneVisualCalibrationDto | null;
  readonly calibrationLayers?: GarmentCalibrationLayers | null;
}

export async function compositeGuidedDtgMockup(
  input: CompositeGuidedDtgMockupInput,
): Promise<RenderedImageResult> {
  const origRot = sharp(Buffer.from(input.origPhotoBytes)).rotate();
  const origMeta = await origRot.metadata();
  const rawW = origMeta.width ?? RENDER_TARGET_SIZE_PX;
  const rawH = origMeta.height ?? RENDER_TARGET_SIZE_PX;
  const fitScale = RENDER_TARGET_SIZE_PX / Math.max(rawW, rawH);
  const outW = Math.max(16, Math.round(rawW * fitScale));
  const outH = Math.max(16, Math.round(rawH * fitScale));
  const totalPixels = outW * outH;
  const canvasScale = Math.max(outW, outH) / 1000;

  const origRaw = await origRot
    .toColorspace('srgb')
    .resize(outW, outH, { kernel: 'lanczos3' })
    .removeAlpha()
    .raw()
    .toBuffer();

  const relitRaw = await sharp(Buffer.from(input.relitBlankBytes))
    .rotate()
    .toColorspace('srgb')
    .resize(outW, outH, { kernel: 'lanczos3' })
    .removeAlpha()
    .raw()
    .toBuffer();

  const cal = input.calibrationLayers ?? null;
  let garmentAlpha: Uint8Array;
  let hairAlpha: Uint8Array | null = null;
  let hairFgRaw: Buffer | null = null;
  let normalRaw: Buffer | null = null;

  if (cal) {
    garmentAlpha = new Uint8Array(
      await sharp(Buffer.from(cal.garmentAlphaPng))
        .resize(outW, outH, { kernel: 'lanczos3' })
        .extractChannel(0)
        .raw()
        .toBuffer(),
    );
    if (cal.hairAlphaPng) {
      hairAlpha = new Uint8Array(
        await sharp(Buffer.from(cal.hairAlphaPng))
          .resize(outW, outH, { kernel: 'lanczos3' })
          .extractChannel(0)
          .raw()
          .toBuffer(),
      );
      hairFgRaw = cal.decontaminatedHairFgPng
        ? await sharp(Buffer.from(cal.decontaminatedHairFgPng))
            .toColorspace('srgb')
            .resize(outW, outH, { kernel: 'lanczos3' })
            .removeAlpha()
            .raw()
            .toBuffer()
        : origRaw;
    }
    if (cal.normalMapPng) {
      normalRaw = await sharp(Buffer.from(cal.normalMapPng))
        .toColorspace('srgb')
        .resize(outW, outH, { kernel: 'lanczos3' })
        .removeAlpha()
        .raw()
        .toBuffer();
    }
  } else {
    garmentAlpha = new Uint8Array(totalPixels).fill(255);
  }

  // Convert relit surface into linear RGB [0..1]
  const workingLinear = new Float32Array(totalPixels * 3);
  for (let i = 0; i < totalPixels * 3; i++) {
    workingLinear[i] = srgbToLinear(relitRaw[i]!);
  }

  // Apply deterministic CIEDE2000 chest-core calibration when vision mask + hex are present
  if (cal && input.colorHex && !input.skipRecolor) {
    applyChestDeltaE00Calibration({
      surfaceLinear: workingLinear,
      garmentAlpha,
      width: outW,
      height: outH,
      targetHex: input.colorHex,
      ...(input.visualCalibration !== undefined
        ? { visualCalibration: input.visualCalibration }
        : {}),
    });
  }

  // Composite calibrated garment strictly inside garmentAlpha over untouched original photo
  const blankLinear = new Float32Array(totalPixels * 3);
  if (cal) {
    for (let p = 0; p < totalPixels; p++) {
      const a = garmentAlpha[p]! / 255;
      const ri = p * 3;
      if (a <= 0.002) {
        blankLinear[ri] = srgbToLinear(origRaw[ri]!);
        blankLinear[ri + 1] = srgbToLinear(origRaw[ri + 1]!);
        blankLinear[ri + 2] = srgbToLinear(origRaw[ri + 2]!);
      } else {
        const inv = 1 - a;
        blankLinear[ri] = srgbToLinear(origRaw[ri]!) * inv + workingLinear[ri]! * a;
        blankLinear[ri + 1] = srgbToLinear(origRaw[ri + 1]!) * inv + workingLinear[ri + 1]! * a;
        blankLinear[ri + 2] = srgbToLinear(origRaw[ri + 2]!) * inv + workingLinear[ri + 2]! * a;
      }
    }

    // Subtle directional hair-on-garment contact shadow (AO) so overlapping curls cast natural shadow
    if (hairAlpha) {
      const targetLum = input.colorHex
        ? (() => {
            const [tr, tg, tb] = parseHexRgb(input.colorHex);
            return 0.2126 * srgbToLinear(tr) + 0.7152 * srgbToLinear(tg) + 0.0722 * srgbToLinear(tb);
          })()
        : 0.5;
      const aoStrength = 0.16 * smoothstep(0.12, 0.75, targetLum);
      if (aoStrength > 0.01) {
        const dx = Math.max(2, Math.round(outW * 0.004));
        const dy = Math.max(3, Math.round(outH * 0.005));
        const blurRad = Math.max(3, Math.round(outW * 0.006));
        const shiftedHair = new Uint8Array(totalPixels);
        for (let y = dy; y < outH; y++) {
          for (let x = dx; x < outW; x++) {
            shiftedHair[y * outW + x] = hairAlpha[(y - dy) * outW + (x - dx)]!;
          }
        }
        const blurredShadow = await sharp(Buffer.from(shiftedHair), {
          raw: { width: outW, height: outH, channels: 1 },
        })
          .blur(blurRad)
          .raw()
          .toBuffer();

        for (let p = 0; p < totalPixels; p++) {
          const ga = garmentAlpha[p]! / 255;
          if (ga <= 0.02) continue;
          const notHair = 1 - hairAlpha[p]! / 255;
          const ao = (blurredShadow[p]! / 255) * ga * notHair * aoStrength;
          if (ao <= 0.002) continue;
          const mult = 1 - ao;
          const ri = p * 3;
          blankLinear[ri] = blankLinear[ri]! * mult;
          blankLinear[ri + 1] = blankLinear[ri + 1]! * mult;
          blankLinear[ri + 2] = blankLinear[ri + 2]! * mult;
        }
      }
    }
  } else {
    blankLinear.set(workingLinear);
  }

  // Extract textile shading + fold displacement maps from the working garment surface
  const lumBuf = new Uint8Array(totalPixels);
  for (let p = 0; p < totalPixels; p++) {
    const ri = p * 3;
    const r = clampByte(linearToSrgb(blankLinear[ri]!));
    const g = clampByte(linearToSrgb(blankLinear[ri + 1]!));
    const b = clampByte(linearToSrgb(blankLinear[ri + 2]!));
    lumBuf[p] = clampByte(0.299 * r + 0.587 * g + 0.114 * b);
  }

  const maps = await computeGuidedTextileMaps(lumBuf, garmentAlpha, outW, outH);

  // Sample median chest luminance inside print/torso center
  const calReg = input.visualCalibration?.region;
  const cx0 = Math.round((calReg ? calReg.xNorm + calReg.widthNorm * 0.15 : 0.35) * outW);
  const cx1 = Math.round((calReg ? calReg.xNorm + calReg.widthNorm * 0.85 : 0.65) * outW);
  const cy0 = Math.round((calReg ? calReg.yNorm + calReg.heightNorm * 0.15 : 0.3) * outH);
  const cy1 = Math.round((calReg ? calReg.yNorm + calReg.heightNorm * 0.85 : 0.55) * outH);
  const chestLums: number[] = [];
  for (let y = Math.max(0, cy0); y < Math.min(outH, cy1); y += 3) {
    const row = y * outW;
    for (let x = Math.max(0, cx0); x < Math.min(outW, cx1); x += 3) {
      const p = row + x;
      if (garmentAlpha[p]! >= 190) chestLums.push(lumBuf[p]!);
    }
  }
  const medianChestLum = Math.max(24, medianSorted(chestLums, 128));

  const targetLum = input.colorHex
    ? (() => {
        const [tr, tg, tb] = parseHexRgb(input.colorHex);
        return 0.2126 * srgbToLinear(tr) + 0.7152 * srgbToLinear(tg) + 0.0722 * srgbToLinear(tb);
      })()
    : clampVal(medianChestLum / 255, 0.05, 0.9);

  // Resolve artwork target box preserving visualCalibration or physical aspect ratio
  const isSmallZone =
    input.placement === 'sleeve_left' ||
    input.placement === 'sleeve_right' ||
    input.placement === 'neck_inner' ||
    input.placement === 'neck_outer';

  let boxLeft: number;
  let boxTop: number;
  let boxW: number;
  let boxH: number;
  if (calReg) {
    boxLeft = Math.round(calReg.xNorm * outW);
    boxTop = Math.round(calReg.yNorm * outH);
    boxW = Math.max(24, Math.round(calReg.widthNorm * outW));
    boxH = Math.max(24, Math.round(calReg.heightNorm * outH));
  } else {
    const widthIn = input.widthInches && input.widthInches > 0 ? input.widthInches : 12;
    const heightIn = input.heightInches && input.heightInches > 0 ? input.heightInches : 16;
    const maxW = Math.round(outW * (isSmallZone ? 0.18 : 0.36));
    const maxH = Math.round(outH * (isSmallZone ? 0.18 : 0.44));
    const ratio = widthIn / heightIn;
    boxW = ratio >= maxW / maxH ? maxW : Math.max(64, Math.round(maxH * ratio));
    boxH = ratio >= maxW / maxH ? Math.max(64, Math.round(maxW / ratio)) : maxH;
    boxLeft = Math.round((outW - boxW) / 2);
    boxTop = Math.round(
      outH * (isSmallZone ? 0.34 : input.view.toLowerCase() === 'back' ? 0.25 : 0.28),
    );
  }

  const artRot = sharp(Buffer.from(input.artworkBytes)).rotate();
  const artMeta = await artRot.metadata();
  const artAspect =
    artMeta.width && artMeta.height && artMeta.height > 0 ? artMeta.width / artMeta.height : 1;

  let targetW: number;
  let targetH: number;
  if (boxW / boxH >= artAspect) {
    targetH = boxH;
    targetW = Math.max(16, Math.round(boxH * artAspect));
  } else {
    targetW = boxW;
    targetH = Math.max(16, Math.round(boxW / artAspect));
  }

  const left = Math.round(boxLeft + (boxW - targetW) / 2);
  let top: number;
  if (calReg?.anchorMode === 'TOP_CENTER') {
    top = boxTop;
  } else if (calReg?.anchorMode === 'BOTTOM_CENTER') {
    top = boxTop + boxH - targetH;
  } else {
    top = Math.round(boxTop + (boxH - targetH) / 2);
  }

  const resizedArtworkRaw = await artRot
    .toColorspace('srgb')
    .ensureAlpha()
    .resize(targetW, targetH, {
      fit: 'contain',
      kernel: 'lanczos3',
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .raw()
    .toBuffer();

  const isPatternedSubstrate = input.textilePattern === 'PATTERNED';
  const hasDarkInkUnderbase = isPatternedSubstrate || Boolean(input.contrastSpec);
  const dispScalePx = normalRaw ? Math.max(2, outW * 0.004) : Math.max(1.5, outW * 0.0025);

  const sampleArtBilinear = (sx: number, sy: number): [number, number, number, number] => {
    const cx = clampVal(sx, 0, targetW - 1);
    const cy = clampVal(sy, 0, targetH - 1);
    const x0 = Math.floor(cx);
    const y0 = Math.floor(cy);
    const x1 = Math.min(targetW - 1, x0 + 1);
    const y1 = Math.min(targetH - 1, y0 + 1);
    const fx = cx - x0;
    const fy = cy - y0;
    const w00 = (1 - fx) * (1 - fy);
    const w10 = fx * (1 - fy);
    const w01 = (1 - fx) * fy;
    const w11 = fx * fy;
    const i00 = (y0 * targetW + x0) * 4;
    const i10 = (y0 * targetW + x1) * 4;
    const i01 = (y1 * targetW + x0) * 4;
    const i11 = (y1 * targetW + x1) * 4;
    return [
      resizedArtworkRaw[i00]! * w00 +
        resizedArtworkRaw[i10]! * w10 +
        resizedArtworkRaw[i01]! * w01 +
        resizedArtworkRaw[i11]! * w11,
      resizedArtworkRaw[i00 + 1]! * w00 +
        resizedArtworkRaw[i10 + 1]! * w10 +
        resizedArtworkRaw[i01 + 1]! * w01 +
        resizedArtworkRaw[i11 + 1]! * w11,
      resizedArtworkRaw[i00 + 2]! * w00 +
        resizedArtworkRaw[i10 + 2]! * w10 +
        resizedArtworkRaw[i01 + 2]! * w01 +
        resizedArtworkRaw[i11 + 2]! * w11,
      resizedArtworkRaw[i00 + 3]! * w00 +
        resizedArtworkRaw[i10 + 3]! * w10 +
        resizedArtworkRaw[i01 + 3]! * w01 +
        resizedArtworkRaw[i11 + 3]! * w11,
    ];
  };

  for (let ay = 0; ay < targetH; ay++) {
    const cy = top + ay;
    if (cy < 0 || cy >= outH) continue;
    const distY = Math.min(ay, targetH - 1 - ay);
    for (let ax = 0; ax < targetW; ax++) {
      const cx = left + ax;
      if (cx < 0 || cx >= outW) continue;
      const p = cy * outW + cx;
      const gAlpha = garmentAlpha[p]! / 255;
      if (gAlpha <= 0.002) continue;

      const minEdge = Math.min(ax, targetW - 1 - ax, distY);
      const edgeFade = minEdge >= 1.5 ? 1 : smoothstep(0, 1.5, minEdge);

      let dx = maps.dispXBuf[p]! * dispScalePx;
      let dy = maps.dispYBuf[p]! * dispScalePx;
      if (normalRaw) {
        const ri = p * 3;
        const nx = normalRaw[ri]! / 127.5 - 1;
        const ny = normalRaw[ri + 1]! / 127.5 - 1;
        dx = nx * dispScalePx;
        dy = -ny * dispScalePx;
      }

      const [artR, artG, artB, artA255] = sampleArtBilinear(ax - dx, ay - dy);
      const artAlpha = (artA255 / 255) * gAlpha * edgeFade;
      if (artAlpha <= 0.002) continue;

      const [inkR, inkG, inkB] = blendDtgInkPixelLinear({
        artR,
        artG,
        artB,
        targetLum: isPatternedSubstrate ? 0.22 : targetLum,
        smoothFoldL: maps.smoothFoldBuf[p]!,
        seamDetail: maps.seamDetailBuf[p]!,
        medianChestLum,
        hasWhiteUnderbase: hasDarkInkUnderbase,
        foldDampening: isPatternedSubstrate && input.skipRecolor ? 0.7 : 0,
        x: cx,
        y: cy,
        canvasScale,
      });

      const ri = p * 3;
      const invAlpha = 1 - artAlpha;
      blankLinear[ri] = blankLinear[ri]! * invAlpha + inkR * artAlpha;
      blankLinear[ri + 1] = blankLinear[ri + 1]! * invAlpha + inkG * artAlpha;
      blankLinear[ri + 2] = blankLinear[ri + 2]! * invAlpha + inkB * artAlpha;
    }
  }

  // Re-composite foreground hair on top of printed artwork so overlapping curls occlude ink naturally
  if (hairAlpha && hairFgRaw) {
    for (let p = 0; p < totalPixels; p++) {
      const ha = hairAlpha[p]! / 255;
      if (ha <= 0.002) continue;
      const ri = p * 3;
      const inv = 1 - ha;
      blankLinear[ri] = blankLinear[ri]! * inv + srgbToLinear(hairFgRaw[ri]!) * ha;
      blankLinear[ri + 1] = blankLinear[ri + 1]! * inv + srgbToLinear(hairFgRaw[ri + 1]!) * ha;
      blankLinear[ri + 2] = blankLinear[ri + 2]! * inv + srgbToLinear(hairFgRaw[ri + 2]!) * ha;
    }
  }

  const outSrgb = new Uint8Array(totalPixels * 3);
  for (let i = 0; i < totalPixels * 3; i++) {
    outSrgb[i] = clampByte(linearToSrgb(blankLinear[i]!));
  }

  const webpBytes = await sharp(outSrgb, {
    raw: { width: outW, height: outH, channels: 3 },
  })
    .webp({ quality: 95, smartSubsample: true })
    .toBuffer();

  const contentHash = createHash('sha256').update(webpBytes).digest('hex');
  return {
    bytes: webpBytes,
    contentHash,
    widthPx: outW,
    heightPx: outH,
    mimeType: 'image/webp',
  };
}
