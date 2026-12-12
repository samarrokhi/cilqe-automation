import type {
  BlankCategory,
  ColorwayContrastSpecDto,
  PatternSubtype,
  TextilePattern,
} from '@cilqe/generated-types';

const COLOR_NAME_HEX_MAP_CLIENT: Readonly<Record<string, string>> = {
  black: '#1F2429',
  'pitch black': '#18181B',
  white: '#F4F6F8',
  navy: '#1D2D44',
  royal: '#224C98',
  'royal blue': '#224C98',
  blue: '#2563EB',
  red: '#C82829',
  'cardinal red': '#8E2430',
  maroon: '#68222B',
  burgundy: '#6B1D2F',
  'forest green': '#264B37',
  'irish green': '#1F8A4C',
  green: '#2E6F40',
  olive: '#556B2F',
  'military green': '#4B5320',
  'sport grey': '#9AA0A6',
  'sports grey': '#9AA0A6',
  'sport gray': '#9AA0A6',
  'sports gray': '#9AA0A6',
  'heather grey': '#8D9089',
  'heather gray': '#8D9089',
  'heather navy': '#2C3E55',
  'heather red': '#A63A3E',
  grey: '#80848A',
  gray: '#80848A',
  ash: '#D5D8DC',
  'dark heather': '#474B4F',
  'carolina blue': '#6CA6CD',
  'light blue': '#9BC4E2',
  'light pink': '#F4C2C2',
  pink: '#EC4899',
  azalea: '#E36B9C',
  heliconia: '#D93879',
  purple: '#5B3A70',
  charcoal: '#3B3F44',
  natural: '#EAE3D2',
  cream: '#F3EDE0',
  sand: '#D8CCB8',
  oatmeal: '#DCD3C1',
  khaki: '#C3B091',
  brown: '#5C4033',
  orange: '#EA580C',
  yellow: '#EAB308',
  gold: '#D97706',
  teal: '#0D9488',
  slate: '#475569',
};

const RIGID_CATEGORIES = new Set<string>(['mug', 'poster', 'phone-case']);
const ORGANIC_DYE_RE =
  /tie[-\s_]?dye|crystal[-\s_]?wash|shibori|ombr[eé]|dip[-\s_]?dye|spiral|swirl|marbl(?:ed|ing)|splatter|acid[-\s_]?wash|mineral[-\s_]?wash|oil[-\s_]?wash|snow[-\s_]?wash|bleached|\bstorm\b|\bnebula\b|\bgalaxy\b/i;
const ALLOVER_REPEAT_RE =
  /camo|camouflage|stripe[ds]?|plaid|tartan|check(?:ered|s)?|houndstooth|leopard|cheetah|zebra|animal|floral|paisley|polka|speckl(?:ed|e)/i;
const CONTRAST_TRIM_RE =
  /raglan|ringer|color[-\s_]?block|bi[-\s_]?color|two[-\s_]?tone|contrast/i;
const HEATHER_RE =
  /heather|melange|marl|tri[-\s_]?blend|sports?[-\s_]?gr[ae]y|ash|oatmeal|\bslub\b|\bnep\b/i;
const GARMENT_DYED_RE = /garment[-\s_]?dyed|pigment|vintage\s?wash/i;

export function resolveColorNameHexClient(
  colorName: string,
  fallbackHex?: string | null,
): string {
  if (fallbackHex && /^#[0-9A-Fa-f]{6}$/.test(fallbackHex)) {
    return fallbackHex;
  }
  const normalized = colorName.trim().toLowerCase().replace(/[-_]+/g, ' ');
  if (COLOR_NAME_HEX_MAP_CLIENT[normalized]) {
    return COLOR_NAME_HEX_MAP_CLIENT[normalized]!;
  }
  for (const [token, hex] of Object.entries(COLOR_NAME_HEX_MAP_CLIENT)) {
    if (normalized.includes(token)) {
      return hex;
    }
  }
  return '#475569';
}

export function parseContrastColorwayClient(input: {
  readonly colorName?: string | null;
  readonly familyName?: string | null;
  readonly familyAttributes?: Readonly<Record<string, string>> | null;
}): ColorwayContrastSpecDto | null {
  const colorName = (input.colorName ?? '').trim();
  if (!colorName) return null;
  const parts = colorName
    .split(/\s*(?:\/|\+|&|\bwith\b)\s*/i)
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length < 2 || parts[0]!.toLowerCase() === parts[1]!.toLowerCase()) {
    return null;
  }

  const contextText = [
    colorName,
    input.familyName ?? '',
    ...Object.values(input.familyAttributes ?? {}),
  ]
    .join(' ')
    .trim();

  let accentZone: ColorwayContrastSpecDto['accentZone'] = 'panels';
  if (/raglan|baseball|3\/4\s?sleeve/i.test(contextText)) {
    accentZone = 'sleeves';
  } else if (/ringer|contrast\s?(?:collar|neck|rib|trim)/i.test(contextText)) {
    accentZone = 'collar_cuffs';
  } else if (/hoodie|sweatshirt/i.test(contextText) && /contrast|two[-\s]?tone/i.test(contextText)) {
    accentZone = 'hood_pocket';
  }

  return {
    bodyHex: resolveColorNameHexClient(parts[0]!, null),
    accentHex: resolveColorNameHexClient(parts[1]!, null),
    accentZone,
  };
}

export function classifyTextileAppearanceClient(input: {
  readonly category: BlankCategory;
  readonly colorName?: string | null;
  readonly fabricType?: string | null;
  readonly familyName?: string | null;
  readonly familyAttributes?: Readonly<Record<string, string>> | null;
}): {
  readonly textilePattern: TextilePattern;
  readonly patternSubtype: PatternSubtype | null;
  readonly contrastSpec: ColorwayContrastSpecDto | null;
} {
  if (RIGID_CATEGORIES.has(input.category)) {
    return { textilePattern: 'RIGID', patternSubtype: null, contrastSpec: null };
  }
  const c = (input.colorName ?? '').trim();
  const f = (input.fabricType ?? '').trim();
  const familyText = [input.familyName ?? '', ...Object.values(input.familyAttributes ?? {})]
    .join(' ')
    .trim();
  const combined = `${c} ${f}`.trim();
  const contrastSpec = parseContrastColorwayClient({
    colorName: c,
    familyName: input.familyName ?? null,
    familyAttributes: input.familyAttributes ?? null,
  });

  if (ORGANIC_DYE_RE.test(c)) {
    return { textilePattern: 'PATTERNED', patternSubtype: 'ORGANIC_DYE', contrastSpec: null };
  }
  if (ALLOVER_REPEAT_RE.test(c)) {
    return { textilePattern: 'PATTERNED', patternSubtype: 'ALLOVER_REPEAT', contrastSpec: null };
  }
  if (
    CONTRAST_TRIM_RE.test(c) ||
    (contrastSpec !== null &&
      (CONTRAST_TRIM_RE.test(familyText) || /\/|\+|&|\bwith\b/i.test(c)))
  ) {
    return { textilePattern: 'PATTERNED', patternSubtype: 'CONTRAST_TRIM', contrastSpec };
  }
  if (HEATHER_RE.test(combined)) {
    return { textilePattern: 'HEATHER', patternSubtype: null, contrastSpec: null };
  }
  if (GARMENT_DYED_RE.test(combined)) {
    return { textilePattern: 'GARMENT_DYED', patternSubtype: null, contrastSpec: null };
  }
  return { textilePattern: 'SOLID', patternSubtype: null, contrastSpec: null };
}

export function inferTextilePatternClient(
  category: BlankCategory,
  colorName?: string | null,
  fabricType?: string | null,
  familyName?: string | null,
  familyAttributes?: Readonly<Record<string, string>> | null,
): TextilePattern {
  return classifyTextileAppearanceClient({
    category,
    colorName: colorName ?? null,
    fabricType: fabricType ?? null,
    familyName: familyName ?? null,
    familyAttributes: familyAttributes ?? null,
  }).textilePattern;
}
