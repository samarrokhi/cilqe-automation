import { createHash } from 'node:crypto';
import type { BlankCategory } from '@cilqe/generated-types';
import sharp from 'sharp';
import type {
  MockupCompositorPort,
  RenderStudioCompositeInput,
  RenderedImageResult,
} from '../../../domain/ports/mockup-compositor.port.js';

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

export class SharpMockupCompositorAdapter implements MockupCompositorPort {
  public async renderStudioComposite(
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
