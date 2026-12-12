export type CanonicalBlankCategory =
  | 'mug'
  | 't-shirt'
  | 'hoodie'
  | 'poster'
  | 'tote'
  | 'phone-case'
  | 'pillow'
  | 'uncategorized';

export type CanonicalTextilePattern =
  | 'SOLID'
  | 'HEATHER'
  | 'GARMENT_DYED'
  | 'PATTERNED'
  | 'RIGID';

export type CanonicalPatternSubtype = 'CONTRAST_TRIM' | 'ALLOVER_REPEAT' | 'ORGANIC_DYE';

export type CanonicalContrastAccentZone =
  | 'sleeves'
  | 'collar_cuffs'
  | 'hood_pocket'
  | 'panels';

export interface CanonicalContrastSpec {
  readonly bodyHex: string;
  readonly accentHex: string;
  readonly accentZone: CanonicalContrastAccentZone;
}

export interface TextileClassificationResult {
  readonly textilePattern: CanonicalTextilePattern;
  readonly patternSubtype: CanonicalPatternSubtype | null;
  readonly contrastSpec: CanonicalContrastSpec | null;
}

export const COLOR_NAME_HEX_MAP: Readonly<Record<string, string>> = {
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

/**
 * Normalizes a colorway name or slug into a deterministic URL/DB-safe slug.
 */
export function normalizeColorSlug(
  colorName?: string | null,
  colorSlug?: string | null,
): string | undefined {
  const raw = (colorSlug ?? colorName ?? '').trim().toLowerCase();
  if (!raw) return undefined;
  const normalized = raw
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return normalized || undefined;
}

/**
 * Resolves a standard supplier color name to a representative #RRGGBB hex string.
 */
export function resolveColorNameHex(
  colorName: string,
  fallbackHex?: string | null,
): string {
  if (fallbackHex && /^#[0-9A-Fa-f]{6}$/.test(fallbackHex)) {
    return fallbackHex;
  }
  const normalized = colorName.trim().toLowerCase().replace(/[-_]+/g, ' ');
  if (COLOR_NAME_HEX_MAP[normalized]) {
    return COLOR_NAME_HEX_MAP[normalized]!;
  }
  for (const [token, hex] of Object.entries(COLOR_NAME_HEX_MAP)) {
    if (normalized.includes(token)) {
      return hex;
    }
  }
  return '#475569';
}

function splitTwoToneColorNames(colorName: string): [string, string] | null {
  const trimmed = colorName.trim();
  if (!trimmed) return null;

  const slashParts = trimmed
    .split(/\s*(?:\/|\+|&|\bwith\b)\s*/i)
    .map((p) => p.trim())
    .filter(Boolean);
  if (slashParts.length >= 2) {
    const first = slashParts[0]!;
    const second = slashParts[1]!;
    if (first.toLowerCase() !== second.toLowerCase()) {
      return [first, second];
    }
  }
  return null;
}

/**
 * Extracts a two-tone contrast specification (body vs. accent zone) from
 * multi-color colorway names and family metadata (e.g. "White / Black" on a Raglan).
 */
export function parseContrastColorway(input: {
  readonly colorName?: string | null;
  readonly familyName?: string | null;
  readonly familyAttributes?: Readonly<Record<string, string>> | null;
}): CanonicalContrastSpec | null {
  const colorName = (input.colorName ?? '').trim();
  if (!colorName) return null;

  const pair = splitTwoToneColorNames(colorName);
  if (!pair) return null;

  const contextText = [
    colorName,
    input.familyName ?? '',
    ...Object.values(input.familyAttributes ?? {}),
  ]
    .join(' ')
    .trim();

  let accentZone: CanonicalContrastAccentZone = 'panels';
  if (/raglan|baseball|3\/4\s?sleeve/i.test(contextText)) {
    accentZone = 'sleeves';
  } else if (/ringer|contrast\s?(?:collar|neck|rib|trim)/i.test(contextText)) {
    accentZone = 'collar_cuffs';
  } else if (/hoodie|sweatshirt/i.test(contextText) && /contrast|two[-\s]?tone/i.test(contextText)) {
    accentZone = 'hood_pocket';
  }

  const bodyHex = resolveColorNameHex(pair[0], null);
  const accentHex = resolveColorNameHex(pair[1], null);

  return {
    bodyHex,
    accentHex,
    accentZone,
  };
}

/**
 * Classifies a blank colorway into canonical TextilePattern, optional PatternSubtype,
 * and optional ColorwayContrastSpec across backend services and frontend dashboard.
 */
export function classifyTextileAppearance(input: {
  readonly category: string;
  readonly colorName?: string | null;
  readonly fabricType?: string | null;
  readonly familyName?: string | null;
  readonly familyAttributes?: Readonly<Record<string, string>> | null;
  readonly explicitPattern?: CanonicalTextilePattern;
  readonly explicitSubtype?: CanonicalPatternSubtype;
}): TextileClassificationResult {
  if (RIGID_CATEGORIES.has(input.category)) {
    return {
      textilePattern: input.explicitPattern ?? 'RIGID',
      patternSubtype: null,
      contrastSpec: null,
    };
  }

  const colorText = (input.colorName ?? '').trim();
  const fabricText = (input.fabricType ?? '').trim();
  const familyText = [
    input.familyName ?? '',
    ...Object.values(input.familyAttributes ?? {}),
  ]
    .join(' ')
    .trim();
  const combined = `${colorText} ${fabricText}`.trim();

  const contrastSpec = parseContrastColorway({
    colorName: colorText,
    familyName: input.familyName ?? null,
    familyAttributes: input.familyAttributes ?? null,
  });

  const derivePatternDetails = (): {
    patternSubtype: CanonicalPatternSubtype | null;
    contrastSpec: CanonicalContrastSpec | null;
  } => {
    if (input.explicitSubtype) {
      return {
        patternSubtype: input.explicitSubtype,
        contrastSpec: input.explicitSubtype === 'CONTRAST_TRIM' ? contrastSpec : null,
      };
    }
    if (ORGANIC_DYE_RE.test(colorText)) {
      return { patternSubtype: 'ORGANIC_DYE', contrastSpec: null };
    }
    if (ALLOVER_REPEAT_RE.test(colorText)) {
      return { patternSubtype: 'ALLOVER_REPEAT', contrastSpec: null };
    }
    if (CONTRAST_TRIM_RE.test(colorText) || contrastSpec !== null) {
      return { patternSubtype: 'CONTRAST_TRIM', contrastSpec };
    }
    return { patternSubtype: 'ALLOVER_REPEAT', contrastSpec: null };
  };

  if (input.explicitPattern) {
    if (input.explicitPattern === 'PATTERNED') {
      const details = derivePatternDetails();
      return {
        textilePattern: 'PATTERNED',
        patternSubtype: details.patternSubtype,
        contrastSpec: details.contrastSpec,
      };
    }
    return {
      textilePattern: input.explicitPattern,
      patternSubtype: null,
      contrastSpec: null,
    };
  }

  if (ORGANIC_DYE_RE.test(colorText)) {
    return {
      textilePattern: 'PATTERNED',
      patternSubtype: 'ORGANIC_DYE',
      contrastSpec: null,
    };
  }

  if (ALLOVER_REPEAT_RE.test(colorText)) {
    return {
      textilePattern: 'PATTERNED',
      patternSubtype: 'ALLOVER_REPEAT',
      contrastSpec: null,
    };
  }

  if (
    CONTRAST_TRIM_RE.test(colorText) ||
    (contrastSpec !== null &&
      (CONTRAST_TRIM_RE.test(familyText) || /\/|\+|&|\bwith\b/i.test(colorText)))
  ) {
    return {
      textilePattern: 'PATTERNED',
      patternSubtype: 'CONTRAST_TRIM',
      contrastSpec,
    };
  }

  if (HEATHER_RE.test(combined)) {
    return {
      textilePattern: 'HEATHER',
      patternSubtype: null,
      contrastSpec: null,
    };
  }

  if (GARMENT_DYED_RE.test(combined)) {
    return {
      textilePattern: 'GARMENT_DYED',
      patternSubtype: null,
      contrastSpec: null,
    };
  }

  return {
    textilePattern: 'SOLID',
    patternSubtype: null,
    contrastSpec: null,
  };
}

/**
 * Backwards-compatible wrapper returning only the canonical TextilePattern.
 */
export function inferTextilePattern(input: {
  readonly category: string;
  readonly colorName?: string | null;
  readonly fabricType?: string | null;
  readonly familyName?: string | null;
  readonly familyAttributes?: Readonly<Record<string, string>> | null;
  readonly explicitPattern?: CanonicalTextilePattern;
}): CanonicalTextilePattern {
  return classifyTextileAppearance(input).textilePattern;
}
