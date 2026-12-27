import type {
  PublishingEligibility,
  RejectionReasonCode,
  ReviewDecisionDto,
  ReviewDecisionType,
  ReviewMetricsSummaryDto,
  ReviewStatus,
  StorefrontListingCopyDto,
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

export function computeSeoWarnings(copy: StorefrontListingCopyDto): string[] {
  const warnings: string[] = [];
  const titleLen = copy.seoTitle.trim().length;
  if (titleLen < 45 || titleLen > 65) {
    warnings.push(`SEO title length (${titleLen}) is outside the recommended 45–65 characters.`);
  }
  const metaLen = copy.metaDescription.trim().length;
  if (metaLen < 120 || metaLen > 155) {
    warnings.push(
      `Meta description length (${metaLen}) is outside the recommended 120–155 characters.`,
    );
  }
  if (!copy.sizeGuide) {
    warnings.push('No size guide snapshot attached to this listing.');
  }
  return warnings;
}

/**
 * Risk-first triage priority (lower number = higher urgency in queue):
 *   10: BLOCKED (unverified TIER_3_STRUCTURAL)
 *   20: SAMPLE_ONLY (unverified TIER_2_GEOMETRY)
 *   30: Thin margin (< 4000 bps / 40%)
 *   50: Standard LIVE_READY
 */
export function computeTriagePriority(
  publishingEligibility: PublishingEligibility,
  minMarginBps: number,
): number {
  if (publishingEligibility === 'BLOCKED') return 10;
  if (publishingEligibility === 'SAMPLE_ONLY') return 20;
  if (minMarginBps < 4000) return 30;
  return 50;
}

export function mapDecisionToReviewStatus(decision: ReviewDecisionType): ReviewStatus {
  if (decision === 'APPROVE') return 'APPROVED';
  if (decision === 'REJECT') return 'REJECTED';
  return 'CHANGES_REQUESTED';
}

export function validateReasonCodes(
  decision: ReviewDecisionType,
  reasonCodes: readonly RejectionReasonCode[] | undefined,
): DomainResult<RejectionReasonCode[]> {
  const normalized = [...(reasonCodes ?? [])];
  if ((decision === 'REJECT' || decision === 'REQUEST_CHANGES') && normalized.length === 0) {
    return {
      ok: false,
      error: {
        code: 'REASON_CODE_REQUIRED',
        message: 'At least one rejection reason code is required for REJECT or REQUEST_CHANGES.',
      },
    };
  }
  return { ok: true, value: normalized };
}

export function computeReviewMetrics(
  decisions: readonly ReviewDecisionDto[],
): ReviewMetricsSummaryDto {
  const totalDecisions = decisions.length;
  if (totalDecisions === 0) {
    return {
      totalDecisions: 0,
      approvedCount: 0,
      rejectedCount: 0,
      changesRequestedCount: 0,
      approvalRate: 0,
      medianDwellMs: null,
      rubberStampAlert: false,
      sampleSize: 0,
    };
  }

  let approvedCount = 0;
  let rejectedCount = 0;
  let changesRequestedCount = 0;
  const dwellValues: number[] = [];

  for (const d of decisions) {
    if (d.decision === 'APPROVE') approvedCount++;
    else if (d.decision === 'REJECT') rejectedCount++;
    else changesRequestedCount++;

    if (typeof d.dwellMs === 'number' && Number.isFinite(d.dwellMs) && d.dwellMs >= 0) {
      dwellValues.push(d.dwellMs);
    }
  }

  dwellValues.sort((a, b) => a - b);
  let medianDwellMs: number | null = null;
  if (dwellValues.length > 0) {
    const mid = Math.floor(dwellValues.length / 2);
    medianDwellMs =
      dwellValues.length % 2 === 1
        ? (dwellValues[mid] ?? null)
        : ((dwellValues[mid - 1] ?? 0) + (dwellValues[mid] ?? 0)) / 2;
  }

  const approvalRate = approvedCount / totalDecisions;
  const rubberStampAlert =
    totalDecisions >= 10 &&
    (approvalRate > 0.98 || (medianDwellMs !== null && medianDwellMs < 5000));

  return {
    totalDecisions,
    approvedCount,
    rejectedCount,
    changesRequestedCount,
    approvalRate,
    medianDwellMs,
    rubberStampAlert,
    sampleSize: totalDecisions,
  };
}
