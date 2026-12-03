import type { BlankCategory, StudioBlankBaseDto } from '@cilqe/generated-types';

export const STUDIO_BLANK_BASES: readonly StudioBlankBaseDto[] = [
  {
    id: 'base-t-shirt-front',
    category: 't-shirt',
    view: 'front',
    title: 'Crewneck T-Shirt — Studio Front',
    printZone: { xPx: 390, yPx: 320, widthPx: 420, heightPx: 540, rotationDeg: 0 },
    outputSizePx: 1200,
  },
  {
    id: 'base-t-shirt-back',
    category: 't-shirt',
    view: 'back',
    title: 'Crewneck T-Shirt — Studio Back',
    printZone: { xPx: 390, yPx: 290, widthPx: 420, heightPx: 540, rotationDeg: 0 },
    outputSizePx: 1200,
  },
  {
    id: 'base-hoodie-front',
    category: 'hoodie',
    view: 'front',
    title: 'Pullover Hoodie — Studio Front',
    printZone: { xPx: 410, yPx: 370, widthPx: 380, heightPx: 440, rotationDeg: 0 },
    outputSizePx: 1200,
  },
  {
    id: 'base-hoodie-back',
    category: 'hoodie',
    view: 'back',
    title: 'Pullover Hoodie — Studio Back',
    printZone: { xPx: 400, yPx: 320, widthPx: 400, heightPx: 500, rotationDeg: 0 },
    outputSizePx: 1200,
  },
  {
    id: 'base-mug-front',
    category: 'mug',
    view: 'front',
    title: '11oz Ceramic Mug — Studio Front',
    printZone: { xPx: 330, yPx: 360, widthPx: 480, heightPx: 460, rotationDeg: 0 },
    outputSizePx: 1200,
  },
  {
    id: 'base-poster-front',
    category: 'poster',
    view: 'front',
    title: 'Fine Art Poster — Studio Front',
    printZone: { xPx: 240, yPx: 120, widthPx: 720, heightPx: 960, rotationDeg: 0 },
    outputSizePx: 1200,
  },
  {
    id: 'base-tote-front',
    category: 'tote',
    view: 'front',
    title: 'Canvas Tote Bag — Studio Front',
    printZone: { xPx: 370, yPx: 440, widthPx: 460, heightPx: 460, rotationDeg: 0 },
    outputSizePx: 1200,
  },
  {
    id: 'base-phone-case-front',
    category: 'phone-case',
    view: 'front',
    title: 'Phone Case — Studio Backplate',
    printZone: { xPx: 420, yPx: 180, widthPx: 360, heightPx: 840, rotationDeg: 0 },
    outputSizePx: 1200,
  },
  {
    id: 'base-pillow-front',
    category: 'pillow',
    view: 'front',
    title: 'Throw Pillow — Studio Front',
    printZone: { xPx: 260, yPx: 260, widthPx: 680, heightPx: 680, rotationDeg: 0 },
    outputSizePx: 1200,
  },
  {
    id: 'base-uncategorized-front',
    category: 'uncategorized',
    view: 'front',
    title: 'Generic Blank — Studio Front',
    printZone: { xPx: 300, yPx: 300, widthPx: 600, heightPx: 600, rotationDeg: 0 },
    outputSizePx: 1200,
  },
];

export function listStudioBlankBases(category?: BlankCategory): StudioBlankBaseDto[] {
  if (!category) return [...STUDIO_BLANK_BASES];
  return STUDIO_BLANK_BASES.filter((b) => b.category === category);
}

export function resolveStudioBlankBase(
  category: BlankCategory,
  view: string,
): StudioBlankBaseDto {
  const normalizedView = view.trim().toLowerCase() || 'front';
  const exact = STUDIO_BLANK_BASES.find(
    (b) => b.category === category && b.view === normalizedView,
  );
  if (exact) return exact;
  const fallbackCategory = STUDIO_BLANK_BASES.find((b) => b.category === category);
  if (fallbackCategory) return fallbackCategory;
  return STUDIO_BLANK_BASES[STUDIO_BLANK_BASES.length - 1]!;
}
