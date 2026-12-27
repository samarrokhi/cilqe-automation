import type {
  OfferVariantSnapshotDto,
  ProductDraftDto,
  ProviderMode,
  PublishTargetStatus,
  ReviewDecisionDto,
} from '@cilqe/generated-types';

export interface DomainError {
  readonly code: string;
  readonly message: string;
}

export type DomainResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: DomainError };

export function canonicalizeJson(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalizeJson(item)).join(',')}]`;
  }
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => a.localeCompare(b));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalizeJson(v)}`).join(',')}}`;
}

export function slugToken(raw: string): string {
  const cleaned = raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || 'STD';
}

export function buildVariantSku(
  skuPrefix: string,
  variant: OfferVariantSnapshotDto,
  shortHash6: string,
): string {
  const colorRaw =
    variant.options.Color ??
    variant.options.color ??
    variant.options.GarmentColor ??
    variant.colorHex ??
    'STD';
  const sizeRaw =
    variant.options.Size ?? variant.options.size ?? variant.options.ApparelSize ?? 'OS';
  return `${slugToken(skuPrefix)}-${slugToken(colorRaw)}-${slugToken(sizeRaw)}-${shortHash6
    .slice(0, 6)
    .toUpperCase()}`;
}

export function buildPublishIdempotencyKey(offerId: string, reviewVersion: number): string {
  return `cilqe:shopify:publish-offer:${offerId}:v${reviewVersion}`;
}

export interface EvaluatePublishGatesInput {
  readonly draft: ProductDraftDto;
  readonly approvedDecision: ReviewDecisionDto;
  readonly requestedStatus: PublishTargetStatus;
  readonly providerMode: ProviderMode;
  readonly dryRun: boolean;
  readonly actorRoles: readonly string[];
}

export interface EvaluatedPublishPlan {
  readonly effectiveStatus: PublishTargetStatus;
  readonly effectiveDryRun: boolean;
}

export function evaluatePublishGates(
  input: EvaluatePublishGatesInput,
): DomainResult<EvaluatedPublishPlan> {
  const { draft, approvedDecision, requestedStatus, providerMode, dryRun, actorRoles } = input;

  if (approvedDecision.decision !== 'APPROVE') {
    return {
      ok: false,
      error: {
        code: 'HITL_APPROVAL_REQUIRED',
        message: 'Publishing to Shopify requires a persisted APPROVED ReviewDecision.',
      },
    };
  }

  if (
    approvedDecision.reviewId !== draft.reviewId ||
    approvedDecision.version !== draft.version ||
    approvedDecision.contentHash !== draft.contentHash
  ) {
    return {
      ok: false,
      error: {
        code: 'APPROVAL_CONTENT_HASH_MISMATCH',
        message: `Approved decision (${approvedDecision.reviewId} v${approvedDecision.version}) does not match active ProductDraft (${draft.reviewId} v${draft.version}).`,
      },
    };
  }

  if (!draft.marginSummary.allVariantsMeetFloor) {
    return {
      ok: false,
      error: {
        code: 'MARGIN_BELOW_FLOOR',
        message: `One or more variants fall below the ${draft.marginSummary.targetMinMarginBps} bps gross-margin floor.`,
      },
    };
  }

  if (draft.publishingEligibility === 'BLOCKED') {
    return {
      ok: false,
      error: {
        code: 'UNVERIFIED_STRUCTURAL_PRINT_SPEC',
        message:
          'TIER_3_STRUCTURAL product without SUPPLIER_GUIDE or SAMPLE_VERIFIED print spec is blocked from Shopify publishing.',
      },
    };
  }

  if (providerMode === 'live' && dryRun) {
    return {
      ok: false,
      error: {
        code: 'DRY_RUN_PUBLISH_ENABLED',
        message: 'Live publishing is blocked while DRY_RUN_PUBLISH=true.',
      },
    };
  }

  if (
    providerMode === 'live' &&
    draft.publishingEligibility === 'SAMPLE_ONLY' &&
    requestedStatus === 'ACTIVE'
  ) {
    return {
      ok: false,
      error: {
        code: 'SAMPLE_ONLY_CANNOT_ACTIVATE',
        message:
          'SAMPLE_ONLY product cannot be published as ACTIVE in live mode; publish as DRAFT or verify a physical sample first.',
      },
    };
  }

  if (
    providerMode === 'live' &&
    requestedStatus === 'ACTIVE' &&
    !actorRoles.includes('admin')
  ) {
    return {
      ok: false,
      error: {
        code: 'ADMIN_ROLE_REQUIRED_FOR_LIVE_ACTIVE',
        message: 'Only admin operators may publish ACTIVE products in live mode.',
      },
    };
  }

  const effectiveDryRun = providerMode === 'mock' ? true : dryRun;
  const effectiveStatus: PublishTargetStatus =
    providerMode === 'mock' ||
    dryRun ||
    draft.publishingEligibility === 'SAMPLE_ONLY'
      ? 'DRAFT'
      : requestedStatus;

  return { ok: true, value: { effectiveStatus, effectiveDryRun } };
}
