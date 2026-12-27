import type {
  PrintPlacement,
  PrintSpecMatchConfidence,
  ProviderId,
  PublishingEligibility,
} from '@cilqe/generated-types';
import { normalizeBlankManufacturerTokenClient } from './print-spec-policy-client';

export function formatPublishingEligibilityBadge(eligibility: PublishingEligibility): {
  readonly label: string;
  readonly className: string;
} {
  switch (eligibility) {
    case 'BLOCKED':
      return {
        label: 'Blocked · Unverified',
        className:
          'border-rose-600/45 bg-rose-500/15 text-rose-950 dark:border-rose-500/40 dark:text-rose-200',
      };
    case 'SAMPLE_ONLY':
      return {
        label: 'Sample Only',
        className:
          'border-amber-600/45 bg-amber-500/15 text-amber-950 dark:border-amber-500/40 dark:text-amber-200',
      };
    case 'LIVE_READY':
    default:
      return {
        label: 'Live Ready',
        className:
          'border-emerald-600/45 bg-emerald-500/15 text-emerald-950 dark:border-emerald-500/40 dark:text-emerald-200',
      };
  }
}

export function formatMatchConfidenceBadge(confidence: PrintSpecMatchConfidence): {
  readonly label: string;
  readonly className: string;
} {
  switch (confidence) {
    case 'EXACT_MANUFACTURER_SKU':
      return {
        label: 'Exact SKU Match',
        className:
          'border-emerald-600/45 bg-emerald-500/15 text-emerald-950 dark:border-emerald-500/40 dark:text-emerald-200',
      };
    case 'SAME_FAMILY':
      return {
        label: 'Same Family',
        className:
          'border-sky-600/45 bg-sky-500/15 text-sky-950 dark:border-sky-500/40 dark:text-sky-200',
      };
    case 'EQUIVALENT_CATEGORY_DIMENSIONS':
    default:
      return {
        label: 'Equivalent Dimensions',
        className: 'border-border bg-muted text-foreground',
      };
  }
}

export function extractManufacturerMeta(
  familyAttributes: Readonly<Record<string, string>>,
  brand?: string | null,
): { readonly manufacturer: string | null; readonly manufacturerSku: string | null } {
  const rawManufacturer =
    familyAttributes.ApparelManufacturer ??
    familyAttributes.Manufacturer ??
    familyAttributes.Brand ??
    brand ??
    null;
  const rawSku =
    familyAttributes.ApparelManufacturerSKU ??
    familyAttributes.ManufacturerSKU ??
    familyAttributes.Model ??
    null;

  const manufacturer =
    normalizeBlankManufacturerTokenClient(rawManufacturer) !== null && rawManufacturer
      ? rawManufacturer.trim()
      : null;
  const manufacturerSku =
    normalizeBlankManufacturerTokenClient(rawSku) !== null && rawSku ? rawSku.trim() : null;

  return { manufacturer, manufacturerSku };
}

function formatPlacementHuman(placement: PrintPlacement): string {
  switch (placement) {
    case 'default':
      return 'Front / Primary (default)';
    case 'back':
      return 'Back (back)';
    case 'sleeve_left':
      return 'Left Sleeve (sleeve_left)';
    case 'sleeve_right':
      return 'Right Sleeve (sleeve_right)';
    case 'neck_outer':
      return 'Neck Outer (neck_outer)';
    case 'neck_inner':
      return 'Neck Inner (neck_inner)';
  }
}

export function buildSupplierSpecInquiryText(input: {
  readonly provider: ProviderId;
  readonly familyName: string;
  readonly catalogUid: string;
  readonly productUid?: string | null;
  readonly manufacturer?: string | null;
  readonly manufacturerSku?: string | null;
  readonly missingPlacements: readonly PrintPlacement[];
}): string {
  const placementsList =
    input.missingPlacements.length > 0
      ? input.missingPlacements.map(formatPlacementHuman).join(', ')
      : 'Primary Print Area (default)';
  const mfrLine =
    input.manufacturer || input.manufacturerSku
      ? `- Manufacturer / SKU: ${[input.manufacturer, input.manufacturerSku].filter(Boolean).join(' / ')}\n`
      : '';
  const uidLine = input.productUid ? `- Sample Product UID: ${input.productUid}\n` : '';

  return [
    `Subject: Print Area Specification & Template Request — ${input.familyName}`,
    '',
    `Hello ${input.provider.toUpperCase()} Partner Support,`,
    '',
    `We are onboarding the following blank product in our production catalog and could not locate an attached print-area template/guide:`,
    `- Product Family: ${input.familyName}`,
    `- Catalog UID: ${input.catalogUid}`,
    `${mfrLine}${uidLine}- Missing Placement Guide(s): ${placementsList}`.trimEnd(),
    '',
    'Could you please share the official print specifications (or PDF/PNG dieline template) covering:',
    '1. Exact printable width & height (in inches and cm) and minimum required DPI (300 DPI target)',
    '2. Recommended bleed & safe-zone inset margins (in mm or px)',
    '3. Alignment anchor / offset from collar seam, rim, handle, or outer edges',
    '4. Any non-printable exclusion zones (pockets, seams, camera cutouts)',
    '',
    'Thank you!',
  ].join('\n');
}
