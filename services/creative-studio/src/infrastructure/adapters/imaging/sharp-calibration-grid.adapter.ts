import { DomainError } from '@cilqe/domain-primitives';
import sharp from 'sharp';
import {
  CM_PER_INCH,
  computeCalibrationGridDimensions,
} from '../../../domain/entities/print-spec-document.js';
import type {
  CalibrationGridRendererPort,
  RenderCalibrationGridInput,
  RenderedCalibrationGrid,
} from '../../../domain/ports/calibration-grid-renderer.port.js';

function escapeXml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export class SharpCalibrationGridAdapter implements CalibrationGridRendererPort {
  public async renderCalibrationGrid(
    input: RenderCalibrationGridInput,
  ): Promise<RenderedCalibrationGrid> {
    const dims = computeCalibrationGridDimensions(
      input.widthInches,
      input.heightInches,
      input.dpi,
    );
    if (!dims.withinLimits) {
      throw new DomainError(
        'CALIBRATION_GRID_TOO_LARGE',
        `Calibration grid ${dims.widthPx}x${dims.heightPx} exceeds 10000px per axis or 64 MP memory guardrail.`,
      );
    }

    const { widthPx, heightPx, dpi } = dims;
    const strokeTrim = Math.max(2, Math.round(dpi / 75));
    const strokeGuide = Math.max(2, Math.round(dpi / 100));
    const fontScale = Math.max(12, Math.round(Math.min(widthPx, heightPx) * 0.018));

    const bleedInset = Math.max(0, Math.min(Math.floor(Math.min(widthPx, heightPx) * 0.25), Math.round(input.bleedMarginPx)));
    const safeInset = Math.max(0, Math.min(Math.floor(Math.min(widthPx, heightPx) * 0.45), Math.round(input.safeMarginPx)));

    const inchTicks: string[] = [];
    const maxInchesX = Math.floor(widthPx / dpi);
    for (let i = 1; i <= maxInchesX; i++) {
      const x = Math.round(i * dpi);
      if (x >= widthPx) break;
      const tickLen = Math.min(heightPx, Math.round(dpi * 0.18));
      inchTicks.push(
        `<line x1="${x}" y1="0" x2="${x}" y2="${tickLen}" stroke="#0f172a" stroke-width="${strokeGuide}"/>` +
          `<text x="${x + 4}" y="${Math.min(heightPx - 4, tickLen + fontScale)}" font-family="sans-serif" font-size="${fontScale}" font-weight="700" fill="#0f172a">${i}in</text>`,
      );
    }

    const maxInchesY = Math.floor(heightPx / dpi);
    for (let j = 1; j <= maxInchesY; j++) {
      const y = Math.round(j * dpi);
      if (y >= heightPx) break;
      const tickLen = Math.min(widthPx, Math.round(dpi * 0.18));
      inchTicks.push(
        `<line x1="0" y1="${y}" x2="${tickLen}" y2="${y}" stroke="#0f172a" stroke-width="${strokeGuide}"/>` +
          `<text x="${Math.min(widthPx - fontScale * 2, tickLen + 6)}" y="${y - 4}" font-family="sans-serif" font-size="${fontScale}" font-weight="700" fill="#0f172a">${j}in</text>`,
      );
    }

    // 10mm ruler ticks along bottom & right edges
    const tenMmPx = dpi / CM_PER_INCH;
    const mmTicks: string[] = [];
    const maxMmX = Math.floor(widthPx / tenMmPx);
    for (let m = 1; m <= maxMmX; m++) {
      const x = Math.round(m * tenMmPx);
      if (x >= widthPx) break;
      const tickLen = Math.min(heightPx, Math.round(dpi * 0.1));
      mmTicks.push(
        `<line x1="${x}" y1="${heightPx}" x2="${x}" y2="${heightPx - tickLen}" stroke="#475569" stroke-width="${Math.max(1, Math.round(strokeGuide * 0.75))}"/>`,
      );
    }
    const maxMmY = Math.floor(heightPx / tenMmPx);
    for (let m = 1; m <= maxMmY; m++) {
      const y = Math.round(m * tenMmPx);
      if (y >= heightPx) break;
      const tickLen = Math.min(widthPx, Math.round(dpi * 0.1));
      mmTicks.push(
        `<line x1="${widthPx}" y1="${y}" x2="${widthPx - tickLen}" y2="${y}" stroke="#475569" stroke-width="${Math.max(1, Math.round(strokeGuide * 0.75))}"/>`,
      );
    }

    const bleedW = widthPx - bleedInset * 2;
    const bleedH = heightPx - bleedInset * 2;
    const bleedRect =
      bleedInset > 0 && bleedW > 4 && bleedH > 4
        ? `<rect x="${bleedInset}" y="${bleedInset}" width="${bleedW}" height="${bleedH}" fill="none" stroke="#ef4444" stroke-width="${strokeGuide}" stroke-dasharray="${strokeGuide * 4} ${strokeGuide * 3}"/>`
        : '';

    const safeW = widthPx - safeInset * 2;
    const safeH = heightPx - safeInset * 2;
    const safeRect =
      safeInset > 0 && safeW > 4 && safeH > 4
        ? `<rect x="${safeInset}" y="${safeInset}" width="${safeW}" height="${safeH}" fill="none" stroke="#0891b2" stroke-width="${strokeGuide}" stroke-dasharray="${strokeGuide * 5} ${strokeGuide * 3}"/>`
        : '';

    const cx = Math.round(widthPx / 2);
    const cy = Math.round(heightPx / 2);
    const bullseyeR = Math.max(12, Math.round(Math.min(widthPx, heightPx) * 0.04));

    const labelText = input.label?.trim() ? ` · ${input.label.trim()}` : '';
    const legendText = escapeXml(
      `${input.widthInches}×${input.heightInches} in @ ${dpi} DPI (${widthPx}×${heightPx} px)${labelText}`,
    );
    const legendW = Math.min(
      Math.max(40, widthPx - 16),
      Math.max(200, Math.round(legendText.length * fontScale * 0.6 + fontScale * 2)),
    );
    const legendH = Math.min(Math.max(24, heightPx - 16), Math.round(fontScale * 2));
    const legendX = Math.max(8, Math.round((widthPx - legendW) / 2));
    const legendY = Math.max(8, Math.min(heightPx - legendH - 8, cy + bullseyeR + fontScale));

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${widthPx}" height="${heightPx}" viewBox="0 0 ${widthPx} ${heightPx}">
      <rect x="${Math.floor(strokeTrim / 2)}" y="${Math.floor(strokeTrim / 2)}" width="${Math.max(1, widthPx - strokeTrim)}" height="${Math.max(1, heightPx - strokeTrim)}" fill="none" stroke="#0f172a" stroke-width="${strokeTrim}"/>
      ${bleedRect}
      ${safeRect}
      ${inchTicks.join('')}
      ${mmTicks.join('')}
      <line x1="${cx}" y1="0" x2="${cx}" y2="${heightPx}" stroke="#0284c7" stroke-width="${strokeGuide}" stroke-opacity="0.75"/>
      <line x1="0" y1="${cy}" x2="${widthPx}" y2="${cy}" stroke="#0284c7" stroke-width="${strokeGuide}" stroke-opacity="0.75"/>
      <circle cx="${cx}" cy="${cy}" r="${bullseyeR}" fill="none" stroke="#0284c7" stroke-width="${strokeGuide}"/>
      <rect x="${legendX}" y="${legendY}" width="${legendW}" height="${legendH}" fill="#0f172a" fill-opacity="0.88" rx="6"/>
      <text x="${cx}" y="${Math.round(legendY + legendH * 0.68)}" text-anchor="middle" font-family="sans-serif" font-size="${fontScale}" font-weight="700" fill="#f8fafc">${legendText}</text>
    </svg>`;

    const baseImage = sharp({
      create: {
        width: widthPx,
        height: heightPx,
        channels: 4,
        background: input.requireAlpha
          ? { r: 0, g: 0, b: 0, alpha: 0 }
          : { r: 255, g: 255, b: 255, alpha: 1 },
      },
    }).composite([{ input: Buffer.from(svg), left: 0, top: 0 }]);

    const pipeline = input.requireAlpha
      ? baseImage
      : baseImage.flatten({ background: '#ffffff' }).removeAlpha();

    const pngBuf = await pipeline.withMetadata({ density: dpi }).png({ compressionLevel: 6 }).toBuffer();

    return {
      pngBytes: new Uint8Array(pngBuf),
      widthPx,
      heightPx,
      dpi,
      requireAlpha: input.requireAlpha,
    };
  }
}
