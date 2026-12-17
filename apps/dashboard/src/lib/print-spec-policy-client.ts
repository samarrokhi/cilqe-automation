import type {
  AdminSpecOverrideDto,
  BlankCategory,
  NormalizedPrintRegionDto,
  PrintAnchorMode,
  PrintPlacement,
  PrintSpecProvenance,
  PrintSpecRiskTier,
  PrintZoneVisualCalibrationDto,
  PublishingEligibility,
} from '@cilqe/generated-types';

export interface ClassifyPrintSpecRiskTierClientInput {
  readonly category: BlankCategory;
  readonly familyName?: string | null | undefined;
  readonly catalogUid?: string | null | undefined;
  readonly printPlacementLabel?: string | null | undefined;
  readonly familyAttributes?: Readonly<Record<string, string>> | null | undefined;
  readonly placement?: PrintPlacement | null | undefined;
}

export interface DerivePrintSpecProvenanceClientInput {
  readonly explicitProvenance?: PrintSpecProvenance | null | undefined;
  readonly printSpecIds?: readonly string[] | null | undefined;
  readonly legacyPrintSpecId?: string | null | undefined;
  readonly hasVisualCalibration?: boolean | undefined;
  readonly matchesDynamicProfile?: boolean | undefined;
  readonly matchesCategoryFallback?: boolean | undefined;
}

export interface EvaluateUnverifiedSafeMarginClientInput {
  readonly baseSafeMarginPx: number;
  readonly widthInches: number;
  readonly heightInches: number;
  readonly minDpi: number;
  readonly provenance?: PrintSpecProvenance | null | undefined;
}

export interface UnverifiedSafeMarginClientResult {
  readonly effectiveSafeMarginPx: number;
  readonly unverifiedSafeMarginApplied: boolean;
}

export interface PublishingEligibilityZoneClientInput {
  readonly placement: PrintPlacement;
  readonly riskTier?: PrintSpecRiskTier | null | undefined;
  readonly specProvenance?: PrintSpecProvenance | null | undefined;
}

export interface EvaluatePublishingEligibilityClientInput {
  readonly zones: readonly PublishingEligibilityZoneClientInput[];
  readonly fallbackRiskTier?: PrintSpecRiskTier | null | undefined;
  readonly adminSpecOverride?: AdminSpecOverrideDto | null | undefined;
}

export interface PublishingEligibilityClientResult {
  readonly publishingEligibility: PublishingEligibility;
  readonly unverifiedPrintSpecWarnings: readonly string[];
}

export type VisualCalibrationValidationClientResult =
  | { readonly ok: true }
  | {
      readonly ok: false;
      readonly code: 'INVALID_VISUAL_CALIBRATION';
      readonly message: string;
    };

const TIER_3_STRUCTURAL_RE =
  /all[-_\s]?over|\baop\b|cut[-_\s]?and[-_\s]?sew|photobook|hardcover|\bbook\b|die[-_\s]?cut|packaging|\bbox\b|calendar/i;

const EMBROIDERY_RE = /_emb\b|embroid/i;

const NORM_BOUND_EPSILON = 1.0001;

export function classifyPrintSpecRiskTierClient(
  input: ClassifyPrintSpecRiskTierClientInput,
): PrintSpecRiskTier {
  const attrValues = input.familyAttributes ? Object.values(input.familyAttributes) : [];
  const structuralText = [
    input.familyName ?? '',
    input.catalogUid ?? '',
    input.printPlacementLabel ?? '',
    ...attrValues,
  ]
    .join(' ')
    .trim();

  if (structuralText && TIER_3_STRUCTURAL_RE.test(structuralText)) {
    return 'TIER_3_STRUCTURAL';
  }

  if (
    input.category === 'mug' ||
    input.category === 'phone-case' ||
    input.category === 'pillow' ||
    input.category === 'uncategorized'
  ) {
    return 'TIER_2_GEOMETRY';
  }

  const decorationHints = [
    input.familyAttributes?.GarmentPrint ?? '',
    input.printPlacementLabel ?? '',
    input.familyName ?? '',
  ]
    .join(' ')
    .trim();

  if (decorationHints && EMBROIDERY_RE.test(decorationHints)) {
    return 'TIER_2_GEOMETRY';
  }

  return 'TIER_1_PLATEN';
}

export function isVerifiedPrintSpecProvenanceClient(
  provenance?: PrintSpecProvenance | null,
): boolean {
  return provenance === 'SUPPLIER_GUIDE' || provenance === 'SAMPLE_VERIFIED';
}

export function derivePrintSpecProvenanceClient(
  input: DerivePrintSpecProvenanceClientInput,
): PrintSpecProvenance {
  if (
    input.explicitProvenance === 'SAMPLE_VERIFIED' ||
    input.explicitProvenance === 'MANUFACTURER_SKU_INHERITED'
  ) {
    return input.explicitProvenance;
  }

  const hasSpecIds =
    (input.printSpecIds?.some((id) => id.trim().length > 0) ?? false) ||
    Boolean(input.legacyPrintSpecId?.trim());
  if (hasSpecIds) {
    return 'SUPPLIER_GUIDE';
  }

  if (input.hasVisualCalibration) {
    return 'VISUAL_CALIBRATED';
  }

  if (input.matchesDynamicProfile) {
    return 'DYNAMIC_DIMENSIONS';
  }

  if (input.matchesCategoryFallback) {
    return 'CATEGORY_FALLBACK';
  }

  return 'MANUAL_ESTIMATE';
}

function validateNormalizedBoxClient(
  box: {
    readonly xNorm: number;
    readonly yNorm: number;
    readonly widthNorm: number;
    readonly heightNorm: number;
  },
  label: string,
): VisualCalibrationValidationClientResult {
  const { xNorm, yNorm, widthNorm, heightNorm } = box;
  if (
    !Number.isFinite(xNorm) ||
    !Number.isFinite(yNorm) ||
    !Number.isFinite(widthNorm) ||
    !Number.isFinite(heightNorm)
  ) {
    return {
      ok: false,
      code: 'INVALID_VISUAL_CALIBRATION',
      message: `${label} coordinates must be finite numbers.`,
    };
  }
  if (xNorm < 0 || xNorm >= 1 || yNorm < 0 || yNorm >= 1) {
    return {
      ok: false,
      code: 'INVALID_VISUAL_CALIBRATION',
      message: `${label} origin (xNorm, yNorm) must lie within [0, 1).`,
    };
  }
  if (widthNorm <= 0 || widthNorm > 1 || heightNorm <= 0 || heightNorm > 1) {
    return {
      ok: false,
      code: 'INVALID_VISUAL_CALIBRATION',
      message: `${label} widthNorm and heightNorm must lie within (0, 1].`,
    };
  }
  if (xNorm + widthNorm > NORM_BOUND_EPSILON || yNorm + heightNorm > NORM_BOUND_EPSILON) {
    return {
      ok: false,
      code: 'INVALID_VISUAL_CALIBRATION',
      message: `${label} exceeds normalized image bounds (xNorm + widthNorm <= 1 and yNorm + heightNorm <= 1).`,
    };
  }
  return { ok: true };
}

export function validateNormalizedPrintRegionClient(
  region: NormalizedPrintRegionDto,
): VisualCalibrationValidationClientResult {
  const boxResult = validateNormalizedBoxClient(region, 'Print region');
  if (!boxResult.ok) return boxResult;

  if (region.rotationDeg !== undefined) {
    if (!Number.isFinite(region.rotationDeg) || region.rotationDeg < -45 || region.rotationDeg > 45) {
      return {
        ok: false,
        code: 'INVALID_VISUAL_CALIBRATION',
        message: 'Print region rotationDeg must be between -45 and 45 degrees.',
      };
    }
  }
  return { ok: true };
}

export function validatePrintZoneVisualCalibrationClient(
  calibration: PrintZoneVisualCalibrationDto,
): VisualCalibrationValidationClientResult {
  if (!calibration.referencePhotoId.trim()) {
    return {
      ok: false,
      code: 'INVALID_VISUAL_CALIBRATION',
      message: 'Visual calibration requires a non-empty referencePhotoId.',
    };
  }

  const regionResult = validateNormalizedPrintRegionClient(calibration.region);
  if (!regionResult.ok) return regionResult;

  const zones = calibration.exclusionZones ?? [];
  if (zones.length > 8) {
    return {
      ok: false,
      code: 'INVALID_VISUAL_CALIBRATION',
      message: 'Visual calibration supports at most 8 exclusion zones.',
    };
  }

  for (let i = 0; i < zones.length; i++) {
    const z = zones[i]!;
    const zRes = validateNormalizedBoxClient(z, `Exclusion zone #${i + 1} (${z.kind})`);
    if (!zRes.ok) return zRes;
  }

  return { ok: true };
}

export function evaluateUnverifiedSafeMarginPxClient(
  input: EvaluateUnverifiedSafeMarginClientInput,
): UnverifiedSafeMarginClientResult {
  const baseSafe = Math.max(0, Math.round(input.baseSafeMarginPx));
  if (isVerifiedPrintSpecProvenanceClient(input.provenance)) {
    return {
      effectiveSafeMarginPx: baseSafe,
      unverifiedSafeMarginApplied: false,
    };
  }

  const safeW = Number.isFinite(input.widthInches) && input.widthInches > 0 ? input.widthInches : 1;
  const safeH = Number.isFinite(input.heightInches) && input.heightInches > 0 ? input.heightInches : 1;
  const safeDpi = Number.isFinite(input.minDpi) && input.minDpi >= 72 ? input.minDpi : 300;
  const reqW = Math.ceil(safeW * safeDpi);
  const reqH = Math.ceil(safeH * safeDpi);
  const maxCap = Math.max(0, Math.floor(Math.min(reqW, reqH) * 0.2));
  const expanded = Math.round(baseSafe * 1.5);

  return {
    effectiveSafeMarginPx: Math.min(expanded, maxCap),
    unverifiedSafeMarginApplied: true,
  };
}

function describeAnchorAlignmentClient(anchorMode?: PrintAnchorMode): string {
  switch (anchorMode) {
    case 'TOP_CENTER':
      return 'Anchor alignment: TOP_CENTER (align top edge of artwork near top boundary of printable box, horizontally centered).';
    case 'BOTTOM_CENTER':
      return 'Anchor alignment: BOTTOM_CENTER (align bottom edge of artwork near bottom boundary of printable box, horizontally centered).';
    case 'FULL_WRAP':
      return 'Anchor alignment: FULL_WRAP (fill printable wrap width evenly while respecting rim/bleed safe margins).';
    case 'CENTER':
      return 'Anchor alignment: CENTER (center artwork both horizontally and vertically inside the printable box).';
    default:
      return '';
  }
}

export function getAnatomicalPlacementGuidanceClient(
  category: BlankCategory,
  placement: PrintPlacement,
  anchorMode?: PrintAnchorMode,
): string {
  let base: string;

  if (placement === 'sleeve_left' || placement === 'sleeve_right') {
    const side = placement === 'sleeve_left' ? 'left' : 'right';
    base = `Place artwork centered on the outer ${side} sleeve face, roughly 1.5 inches above the sleeve cuff hem and clear of shoulder/underarm seams.`;
  } else if (placement === 'neck_inner' || placement === 'neck_outer') {
    const surface = placement === 'neck_inner' ? 'interior neck yoke' : 'exterior upper back neck';
    base = `Place neck label artwork centered on the ${surface}, roughly 1 inch below the collar binding seam and clear of collar stitching.`;
  } else if (placement === 'back') {
    base =
      'Place artwork horizontally centered across the upper back shoulder blades, roughly 3 inches below the back collar seam and clear of armhole seams.';
  } else {
    switch (category) {
      case 't-shirt':
        base =
          'DTG front chest placement: horizontally centered on the torso, with the top edge roughly 2.5 to 3 inches below the front collar rib seam and clear of underarm seams.';
        break;
      case 'hoodie':
        base =
          'DTG hoodie front placement: horizontally centered on the upper chest below the collar/drawstrings, staying strictly above the kangaroo pocket top seam.';
        break;
      case 'tote':
        base =
          'Tote front panel placement: horizontally centered on the main canvas body below the handle strap stitching and clear of side/bottom gusset seams.';
        break;
      case 'mug':
        base =
          'Drinkware wrap placement: centered horizontally on the visible side opposite the handle, keeping crisp top and bottom rim clearance margins.';
        break;
      case 'poster':
        base =
          'Flat print placement: centered proportionally inside the trim area with balanced outer margins and zero unintended edge clipping.';
        break;
      case 'phone-case':
        base =
          'Phone case backplate placement: centered on the flat back surface while keeping all critical elements completely clear of camera cutouts and beveled edges.';
        break;
      case 'pillow':
        base =
          'Throw pillow placement: centered on the front cushion panel with generous clearance inside outer piping and zipper seams.';
        break;
      case 'uncategorized':
      default:
        base =
          'Generic blank placement: centered within the primary flat printable surface with generous outer safe margins clear of edges, seams, and hardware.';
        break;
    }
  }

  const anchorSuffix = describeAnchorAlignmentClient(anchorMode);
  return anchorSuffix ? `${base} ${anchorSuffix}` : base;
}

const MANUFACTURER_SENTINEL_TOKENS = new Set([
  '',
  'none',
  'unknown',
  'n/a',
  'na',
  '-1',
  'null',
]);

export function normalizeBlankManufacturerTokenClient(value?: string | null): string | null {
  if (value == null) return null;
  const normalized = value.trim().replace(/\s+/g, ' ').toLowerCase();
  if (MANUFACTURER_SENTINEL_TOKENS.has(normalized)) {
    return null;
  }
  return normalized;
}

const ELIGIBILITY_RANK: Readonly<Record<PublishingEligibility, number>> = {
  LIVE_READY: 0,
  SAMPLE_ONLY: 1,
  BLOCKED: 2,
};

export function combinePublishingEligibilityClient(
  items: readonly PublishingEligibility[],
): PublishingEligibility {
  let worst: PublishingEligibility = 'LIVE_READY';
  for (const item of items) {
    if (ELIGIBILITY_RANK[item] > ELIGIBILITY_RANK[worst]) {
      worst = item;
    }
  }
  return worst;
}

export function evaluatePublishingEligibilityClient(
  input: EvaluatePublishingEligibilityClientInput,
): PublishingEligibilityClientResult {
  if (input.zones.length === 0) {
    return {
      publishingEligibility: 'LIVE_READY',
      unverifiedPrintSpecWarnings: [],
    };
  }

  const override = input.adminSpecOverride;
  const hasValidTier2Override = Boolean(
    override && override.riskTier === 'TIER_2_GEOMETRY' && override.reason.trim().length > 0,
  );

  const zoneEligibilities: PublishingEligibility[] = [];
  const warnings: string[] = [];

  for (const zone of input.zones) {
    const tier = zone.riskTier ?? input.fallbackRiskTier ?? 'TIER_1_PLATEN';
    const provenance = zone.specProvenance ?? 'MANUAL_ESTIMATE';
    const isStrictlyVerified = isVerifiedPrintSpecProvenanceClient(provenance);

    if (tier === 'TIER_3_STRUCTURAL') {
      if (isStrictlyVerified) {
        zoneEligibilities.push('LIVE_READY');
      } else {
        zoneEligibilities.push('BLOCKED');
        warnings.push(
          `Zone "${zone.placement}" (${tier}, ${provenance}) requires a supplier print guide or verified sample before review/publishing.`,
        );
      }
      continue;
    }

    if (tier === 'TIER_2_GEOMETRY') {
      if (isStrictlyVerified) {
        zoneEligibilities.push('LIVE_READY');
      } else if (provenance === 'MANUFACTURER_SKU_INHERITED') {
        zoneEligibilities.push('LIVE_READY');
        warnings.push(
          `Zone "${zone.placement}" (${tier}, ${provenance}) uses an inherited sibling manufacturer guide; physical sample verification is recommended.`,
        );
      } else if (hasValidTier2Override && override) {
        zoneEligibilities.push('LIVE_READY');
        warnings.push(
          `Zone "${zone.placement}" (${tier}, ${provenance}) permitted under audited admin override by ${override.approvedBy}.`,
        );
      } else {
        zoneEligibilities.push('SAMPLE_ONLY');
        warnings.push(
          `Zone "${zone.placement}" (${tier}, ${provenance}) is restricted to SAMPLE_ONLY until a supplier guide, inherited manufacturer SKU, sample verification, or admin override is recorded.`,
        );
      }
      continue;
    }

    zoneEligibilities.push('LIVE_READY');
    if (!isStrictlyVerified) {
      warnings.push(
        `Zone "${zone.placement}" (${tier}, ${provenance}) lacks supplier or sample verification; applying defensive 1.5x safe margins.`,
      );
    }
  }

  return {
    publishingEligibility: combinePublishingEligibilityClient(zoneEligibilities),
    unverifiedPrintSpecWarnings: warnings,
  };
}
