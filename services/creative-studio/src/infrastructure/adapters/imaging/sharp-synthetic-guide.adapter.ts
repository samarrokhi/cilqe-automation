import type { PrintAnchorMode } from '@cilqe/generated-types';
import sharp from 'sharp';
import type {
  RenderSyntheticGuideInput,
  RenderedSyntheticGuide,
  SyntheticGuideRendererPort,
} from '../../../domain/ports/synthetic-guide-renderer.port.js';

function escapeXml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function anchorCoordinates(
  rx: number,
  ry: number,
  rw: number,
  rh: number,
  anchorMode: PrintAnchorMode,
): { cx: number; cy: number } {
  const cx = Math.round(rx + rw / 2);
  switch (anchorMode) {
    case 'TOP_CENTER':
      return { cx, cy: Math.round(ry + Math.min(24, rh * 0.12)) };
    case 'BOTTOM_CENTER':
      return { cx, cy: Math.round(ry + rh - Math.min(24, rh * 0.12)) };
    case 'CENTER':
    case 'FULL_WRAP':
    default:
      return { cx, cy: Math.round(ry + rh / 2) };
  }
}

export class SharpSyntheticGuideAdapter implements SyntheticGuideRendererPort {
  public async renderSyntheticGuide(
    input: RenderSyntheticGuideInput,
  ): Promise<RenderedSyntheticGuide> {
    const basePhoto = await sharp(Buffer.from(input.referencePhotoBytes))
      .rotate()
      .toColorspace('srgb')
      .resize({ width: 1200, height: 1200, fit: 'inside', withoutEnlargement: true })
      .png()
      .toBuffer({ resolveWithObject: true });

    const width = Math.max(1, basePhoto.info.width);
    const height = Math.max(1, basePhoto.info.height);

    const { region } = input.visualCalibration;
    const rx = Math.round(region.xNorm * width);
    const ry = Math.round(region.yNorm * height);
    const rw = Math.max(8, Math.round(region.widthNorm * width));
    const rh = Math.max(8, Math.round(region.heightNorm * height));
    const rotationDeg = region.rotationDeg ?? 0;
    const boxCenterX = Math.round(rx + rw / 2);
    const boxCenterY = Math.round(ry + rh / 2);
    const anchor = anchorCoordinates(rx, ry, rw, rh, region.anchorMode);

    const dimsLabel =
      input.widthInches && input.heightInches
        ? ` ${input.widthInches}x${input.heightInches}in`
        : '';
    const printLabel = escapeXml(`PRINT AREA${dimsLabel} · ${region.anchorMode}`);

    const labelW = Math.min(width - 8, Math.max(180, printLabel.length * 8 + 20));
    const labelX = Math.max(4, Math.min(width - labelW - 4, rx));
    const labelY = ry >= 32 ? ry - 28 : Math.min(height - 28, ry + 6);

    const exclusionRects = (input.visualCalibration.exclusionZones ?? [])
      .map((z, idx) => {
        const ex = Math.round(z.xNorm * width);
        const ey = Math.round(z.yNorm * height);
        const ew = Math.max(8, Math.round(z.widthNorm * width));
        const eh = Math.max(8, Math.round(z.heightNorm * height));
        const exText = escapeXml(`NO-PRINT: ${z.label?.trim() || z.kind}`);
        const patternId = `hatch-${idx}`;
        return `
          <defs>
            <pattern id="${patternId}" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <line x1="0" y1="0" x2="0" y2="12" stroke="#f59e0b" stroke-width="2" stroke-opacity="0.55"/>
            </pattern>
          </defs>
          <rect x="${ex}" y="${ey}" width="${ew}" height="${eh}" fill="#f59e0b" fill-opacity="0.20" stroke="#f59e0b" stroke-width="2.5" stroke-dasharray="6 4" rx="4"/>
          <rect x="${ex}" y="${ey}" width="${ew}" height="${eh}" fill="url(#${patternId})" rx="4"/>
          <rect x="${ex}" y="${Math.max(0, ey)}" width="${Math.min(ew, Math.max(110, exText.length * 7 + 14))}" height="20" fill="#78350f" fill-opacity="0.88" rx="3"/>
          <text x="${ex + 6}" y="${Math.max(14, ey + 14)}" font-family="sans-serif" font-size="11" font-weight="700" fill="#fef3c7">${exText}</text>
        `;
      })
      .join('\n');

    const rotateAttr =
      rotationDeg !== 0 ? ` transform="rotate(${rotationDeg} ${boxCenterX} ${boxCenterY})"` : '';

    const overlaySvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
      ${exclusionRects}
      <g${rotateAttr}>
        <rect x="${rx}" y="${ry}" width="${rw}" height="${rh}" fill="#06b6d4" fill-opacity="0.12" stroke="#06b6d4" stroke-width="3" stroke-dasharray="10 6" rx="4"/>
        <line x1="${anchor.cx - 12}" y1="${anchor.cy}" x2="${anchor.cx + 12}" y2="${anchor.cy}" stroke="#22d3ee" stroke-width="2.5"/>
        <line x1="${anchor.cx}" y1="${anchor.cy - 12}" x2="${anchor.cx}" y2="${anchor.cy + 12}" stroke="#22d3ee" stroke-width="2.5"/>
        <circle cx="${anchor.cx}" cy="${anchor.cy}" r="5" fill="none" stroke="#083344" stroke-width="2"/>
      </g>
      <rect x="${labelX}" y="${labelY}" width="${labelW}" height="24" fill="#083344" fill-opacity="0.9" rx="4"/>
      <text x="${labelX + 10}" y="${labelY + 16}" font-family="sans-serif" font-size="12" font-weight="700" fill="#cffafe">${printLabel}</text>
    </svg>`;

    const pngBuf = await sharp(basePhoto.data)
      .composite([{ input: Buffer.from(overlaySvg), left: 0, top: 0 }])
      .png()
      .toBuffer();

    const pct = (n: number) => `${Math.round(n * 100)}%`;
    const exclDesc =
      input.visualCalibration.exclusionZones && input.visualCalibration.exclusionZones.length > 0
        ? `; avoid exclusion zones: ${input.visualCalibration.exclusionZones
            .map((z) => z.label?.trim() || z.kind)
            .join(', ')}`
        : '';

    const summary = `Calibrated ${input.category} (${input.placement}) print box at x=${pct(region.xNorm)}, y=${pct(region.yNorm)}, size=${pct(region.widthNorm)}x${pct(region.heightNorm)}, anchor=${region.anchorMode}${dimsLabel}${exclDesc}`;

    return {
      pngBytes: new Uint8Array(pngBuf),
      summary,
    };
  }
}
