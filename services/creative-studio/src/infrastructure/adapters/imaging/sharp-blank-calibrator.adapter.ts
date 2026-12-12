import { createHash } from 'node:crypto';
import { DomainError } from '@cilqe/domain-primitives';
import type {
  BlankCategory,
  BlankGeometryCalibrationDto,
  StudioPrintZoneDto,
} from '@cilqe/generated-types';
import sharp from 'sharp';
import type {
  BlankCalibratorPort,
  CalibrateBlankPhotoInput,
  CalibratedBlankAssetPack,
} from '../../../domain/ports/blank-calibrator.port.js';
import {
  RENDER_TARGET_SIZE_PX,
  clampByte,
  clampVal,
  computeGuidedTextileMaps,
  extractExteriorWhiteMask,
} from './textile-recolor.js';

const OUTPUT_SIZE_PX = RENDER_TARGET_SIZE_PX;
const MIN_BLANK_DIMENSION_PX = 800;

function defaultPrintZoneFor(category: BlankCategory, view: string): StudioPrintZoneDto {
  const v = view.trim().toLowerCase();
  switch (category) {
    case 't-shirt':
      return v === 'back'
        ? { xPx: 654, yPx: 410, widthPx: 690, heightPx: 920, rotationDeg: 0 }
        : { xPx: 654, yPx: 460, widthPx: 690, heightPx: 920, rotationDeg: 0 };
    case 'hoodie':
      return v === 'back'
        ? { xPx: 660, yPx: 490, widthPx: 680, heightPx: 860, rotationDeg: 0 }
        : { xPx: 684, yPx: 610, widthPx: 632, heightPx: 736, rotationDeg: 0 };
    case 'mug':
      return { xPx: 550, yPx: 600, widthPx: 800, heightPx: 760, rotationDeg: 0 };
    case 'poster':
      return { xPx: 400, yPx: 200, widthPx: 1200, heightPx: 1600, rotationDeg: 0 };
    case 'tote':
      return { xPx: 616, yPx: 730, widthPx: 768, heightPx: 768, rotationDeg: 0 };
    case 'phone-case':
      return { xPx: 700, yPx: 300, widthPx: 600, heightPx: 1400, rotationDeg: 0 };
    case 'pillow':
      return { xPx: 430, yPx: 430, widthPx: 1140, heightPx: 1140, rotationDeg: 0 };
    default:
      return { xPx: 500, yPx: 500, widthPx: 1000, heightPx: 1000, rotationDeg: 0 };
  }
}

function fitLinearRegression(xs: number[], ys: number[]): { slope: number; intercept: number } {
  const n = xs.length;
  if (n < 2) {
    return { slope: 0, intercept: ys[0] ?? 0 };
  }
  let sumX = 0;
  let sumY = 0;
  let sumXY = 0;
  let sumXX = 0;
  for (let i = 0; i < n; i++) {
    const x = xs[i]!;
    const y = ys[i]!;
    sumX += x;
    sumY += y;
    sumXY += x * y;
    sumXX += x * x;
  }
  const denom = n * sumXX - sumX * sumX;
  if (Math.abs(denom) < 1e-6) {
    return { slope: 0, intercept: sumY / n };
  }
  const slope = (n * sumXY - sumX * sumY) / denom;
  const intercept = (sumY - slope * sumX) / n;
  return { slope, intercept };
}

export class SharpBlankCalibratorAdapter implements BlankCalibratorPort {
  public async calibrateBlankPhoto(
    input: CalibrateBlankPhotoInput,
  ): Promise<CalibratedBlankAssetPack> {
    const rawBuf = Buffer.from(input.bytes);
    let meta;
    try {
      meta = await sharp(rawBuf, { failOn: 'error' }).metadata();
    } catch (cause) {
      throw new DomainError(
        'INVALID_IMAGE_FILE',
        cause instanceof Error ? cause.message : 'Unable to decode studio blank photo.',
      );
    }

    const srcW = meta.width ?? 0;
    const srcH = meta.height ?? 0;
    if (srcW < MIN_BLANK_DIMENSION_PX || srcH < MIN_BLANK_DIMENSION_PX) {
      throw new DomainError(
        'INVALID_BLANK_DIMENSIONS',
        `Studio blank photo (${srcW}x${srcH}px) must be at least ${MIN_BLANK_DIMENSION_PX}x${MIN_BLANK_DIMENSION_PX}px.`,
      );
    }

    const normalizedRaw = await sharp(rawBuf)
      .toColorspace('srgb')
      .ensureAlpha()
      .resize(OUTPUT_SIZE_PX, OUTPUT_SIZE_PX, {
        fit: 'contain',
        kernel: 'lanczos3',
        background: { r: 255, g: 255, b: 255, alpha: 1 },
      })
      .raw()
      .toBuffer();

    // Validate uniform white studio background or existing transparent alpha border
    const borderSamples: number[] = [];
    let transparentBorderPixels = 0;
    const stride = OUTPUT_SIZE_PX * 4;
    for (let x = 0; x < OUTPUT_SIZE_PX; x += 12) {
      for (const y of [0, 4, OUTPUT_SIZE_PX - 5, OUTPUT_SIZE_PX - 1]) {
        const idx = y * stride + x * 4;
        const r = normalizedRaw[idx]!;
        const g = normalizedRaw[idx + 1]!;
        const b = normalizedRaw[idx + 2]!;
        const a = normalizedRaw[idx + 3]!;
        if (a < 200) transparentBorderPixels++;
        borderSamples.push(0.299 * r + 0.587 * g + 0.114 * b);
      }
    }
    const meanBorderL =
      borderSamples.reduce((acc, v) => acc + v, 0) / Math.max(1, borderSamples.length);

    if (transparentBorderPixels === 0 && meanBorderL < 235) {
      throw new DomainError(
        'INVALID_BLANK_BACKGROUND',
        `Studio blank background must be uniform white (#FFFFFF) or transparent PNG (detected border luminance ${meanBorderL.toFixed(1)}).`,
      );
    }

    const totalPixels = OUTPUT_SIZE_PX * OUTPUT_SIZE_PX;
    const rgbBase = Buffer.allocUnsafe(totalPixels * 3);
    const maskBuf = Buffer.allocUnsafe(totalPixels);
    const lumBuf = Buffer.allocUnsafe(totalPixels);
    const usesAlphaCutout = transparentBorderPixels > 10;

    const exteriorWhiteMask = usesAlphaCutout
      ? null
      : extractExteriorWhiteMask(normalizedRaw, OUTPUT_SIZE_PX, OUTPUT_SIZE_PX, 4);

    for (let p = 0; p < totalPixels; p++) {
      const si = p * 4;
      const ri = p * 3;
      const r = normalizedRaw[si]!;
      const g = normalizedRaw[si + 1]!;
      const b = normalizedRaw[si + 2]!;
      const a = normalizedRaw[si + 3]!;

      // Flatten onto pure white for base.png
      const alphaNorm = a / 255;
      const fr = r * alphaNorm + 255 * (1 - alphaNorm);
      const fg = g * alphaNorm + 255 * (1 - alphaNorm);
      const fb = b * alphaNorm + 255 * (1 - alphaNorm);

      rgbBase[ri] = clampByte(fr);
      rgbBase[ri + 1] = clampByte(fg);
      rgbBase[ri + 2] = clampByte(fb);

      if (usesAlphaCutout) {
        maskBuf[p] = a;
        lumBuf[p] = clampByte(0.299 * r + 0.587 * g + 0.114 * b);
      } else {
        const mByte = exteriorWhiteMask![p]!;
        const soft = mByte / 255;
        maskBuf[p] = mByte;

        // Decontaminate white studio fringe on semi-transparent border pixels for clean luminance
        if (soft > 0.1 && soft < 0.98) {
          const deR = clampByte((fr - 255 * (1 - soft)) / soft);
          const deG = clampByte((fg - 255 * (1 - soft)) / soft);
          const deB = clampByte((fb - 255 * (1 - soft)) / soft);
          lumBuf[p] = clampByte(0.299 * deR + 0.587 * deG + 0.114 * deB);
        } else {
          lumBuf[p] = clampByte(0.299 * fr + 0.587 * fg + 0.114 * fb);
        }
      }
    }

    const basePngBytes = await sharp(rgbBase, {
      raw: { width: OUTPUT_SIZE_PX, height: OUTPUT_SIZE_PX, channels: 3 },
    })
      .png({ compressionLevel: 6 })
      .toBuffer();

    const maskBlurredRaw = await sharp(maskBuf, {
      raw: { width: OUTPUT_SIZE_PX, height: OUTPUT_SIZE_PX, channels: 1 },
    })
      .blur(0.9)
      .toColorspace('b-w')
      .raw()
      .toBuffer();

    const maskPngBytes = await sharp(maskBlurredRaw, {
      raw: { width: OUTPUT_SIZE_PX, height: OUTPUT_SIZE_PX, channels: 1 },
    })
      .png({ compressionLevel: 6 })
      .toBuffer();

    // Fit torso contour for apparel (t-shirt / hoodie) across proportional torso rows
    let centerXSlope = 0;
    let centerXIntercept = OUTPUT_SIZE_PX / 2;
    let widthSlope = 0;
    let widthIntercept = Math.round(OUTPUT_SIZE_PX * 0.56);
    let refWidthPx = Math.round(OUTPUT_SIZE_PX * 0.56);

    if (input.category === 't-shirt' || input.category === 'hoodie') {
      const ysMeas: number[] = [];
      const centers: number[] = [];
      const widths: number[] = [];
      const yStart = Math.round(OUTPUT_SIZE_PX * 0.43);
      const yEnd = Math.round(OUTPUT_SIZE_PX * 0.88);
      for (let y = yStart; y <= yEnd; y += 20) {
        const rowOff = y * OUTPUT_SIZE_PX;
        let left = -1;
        let right = -1;
        for (let x = 0; x < OUTPUT_SIZE_PX; x++) {
          if (maskBlurredRaw[rowOff + x]! > 128) {
            if (left === -1) left = x;
            right = x;
          }
        }
        if (left !== -1 && right - left > 230) {
          ysMeas.push(y);
          centers.push(0.5 * (left + right));
          widths.push(right - left);
        }
      }
      if (ysMeas.length >= 5) {
        const cFit = fitLinearRegression(ysMeas, centers);
        const wFit = fitLinearRegression(ysMeas, widths);
        centerXSlope = Number(cFit.slope.toFixed(6));
        centerXIntercept = Number(cFit.intercept.toFixed(2));
        widthSlope = Number(clampVal(wFit.slope, -0.02, 0.015).toFixed(6));
        widthIntercept = Number(wFit.intercept.toFixed(2));
        refWidthPx = Math.max(
          160,
          Number((widthSlope * (OUTPUT_SIZE_PX * 0.45) + widthIntercept).toFixed(2)),
        );
      }
    }

    // Guided-filter mask-normalized frequency separation (zero background bleed / heather blotches)
    const maps = await computeGuidedTextileMaps(
      lumBuf,
      maskBlurredRaw,
      OUTPUT_SIZE_PX,
      OUTPUT_SIZE_PX,
    );

    const [displacementPngBytes, lightingPngBytes] = await Promise.all([
      sharp(maps.displacementRgb, {
        raw: { width: OUTPUT_SIZE_PX, height: OUTPUT_SIZE_PX, channels: 3 },
      })
        .png({ compressionLevel: 6 })
        .toBuffer(),
      sharp(maps.lightingRgb, {
        raw: { width: OUTPUT_SIZE_PX, height: OUTPUT_SIZE_PX, channels: 3 },
      })
        .png({ compressionLevel: 6 })
        .toBuffer(),
    ]);

    const contentHash = createHash('sha256').update(basePngBytes).digest('hex');

    const geometryCalibration: BlankGeometryCalibrationDto = {
      centerXSlope,
      centerXIntercept,
      widthSlope,
      widthIntercept,
      refWidthPx,
      drapeCurveFactor: input.category === 't-shirt' || input.category === 'hoodie' ? 0.024 : 0,
      wrinkleScalePx: input.category === 't-shirt' || input.category === 'hoodie' ? 2.2 : 1.0,
      inkProfile: 'AUTO',
    };

    return {
      contentHash,
      widthPx: srcW,
      heightPx: srcH,
      outputSizePx: OUTPUT_SIZE_PX,
      basePngBytes,
      maskPngBytes,
      displacementPngBytes,
      lightingPngBytes,
      defaultPrintZone: defaultPrintZoneFor(input.category, input.view),
      geometryCalibration,
    };
  }
}
