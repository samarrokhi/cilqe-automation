import type { ReviewDecisionDto, StorefrontListingCopyDto } from '@cilqe/generated-types';
import { describe, expect, it } from 'vitest';
import {
  canonicalizeJson,
  computeReviewMetrics,
  computeSeoWarnings,
  computeTriagePriority,
  validateReasonCodes,
} from '../domain/entities/product-draft.js';

function baseCopy(overrides: Partial<StorefrontListingCopyDto> = {}): StorefrontListingCopyDto {
  return {
    seoTitle: 'Heavyweight Organic Cotton Graphic Tee | Cilqe Studio',
    metaDescription:
      'Premium heavyweight organic cotton tee printed at 300+ DPI on demand. Soft hand-feel with accurate sizing guide included, crafted locally.',
    handle: 'heavyweight-organic-cotton-graphic-tee',
    descriptionHtml: '<p>Built to last.</p>',
    bulletHighlights: ['100% organic combed cotton', '300+ DPI DTG print'],
    fitSummary: 'Relaxed unisex fit',
    careInstructions: ['Machine wash cold inside out'],
    tags: ['tee', 'organic'],
    collections: ['apparel'],
    productType: 'T-Shirt',
    vendor: 'Cilqe',
    sizeGuide: {
      unit: 'cm',
      columns: ['S', 'M', 'L'],
      rows: [{ label: 'Chest Width', values: { S: '48', M: '51', L: '54' } }],
    },
    ...overrides,
  };
}

function makeDecision(overrides: Partial<ReviewDecisionDto> = {}): ReviewDecisionDto {
  return {
    id: 'dec_1',
    reviewId: 'rev_1',
    version: 1,
    contentHash: 'a'.repeat(64),
    decision: 'APPROVE',
    source: 'DASHBOARD',
    reasonCodes: [],
    notes: null,
    reviewerId: 'usr-1',
    reviewerRoles: ['operator'],
    dwellMs: 12000,
    decidedAt: '2026-12-21T00:00:00.000Z',
    ...overrides,
  };
}

describe('staging-hitl domain rules', () => {
  it('canonicalizes JSON identically regardless of object key order', () => {
    const a = canonicalizeJson({ z: 1, a: { c: 3, b: 2 } });
    const b = canonicalizeJson({ a: { b: 2, c: 3 }, z: 1 });
    expect(a).toBe(b);
  });

  it('computes risk-first triage priorities', () => {
    expect(computeTriagePriority('BLOCKED', 5000)).toBeLessThan(
      computeTriagePriority('SAMPLE_ONLY', 5000),
    );
    expect(computeTriagePriority('SAMPLE_ONLY', 5000)).toBeLessThan(
      computeTriagePriority('LIVE_READY', 3600),
    );
    expect(computeTriagePriority('LIVE_READY', 3600)).toBeLessThan(
      computeTriagePriority('LIVE_READY', 4500),
    );
  });

  it('emits SEO warnings when title, meta description, or size guide fall outside standards', () => {
    expect(computeSeoWarnings(baseCopy())).toEqual([]);
    const warnings = computeSeoWarnings(
      baseCopy({ seoTitle: 'Too short', metaDescription: 'Also short', sizeGuide: null }),
    );
    expect(warnings).toHaveLength(3);
  });

  it('requires at least one RejectionReasonCode on REJECT or REQUEST_CHANGES', () => {
    expect(validateReasonCodes('APPROVE', []).ok).toBe(true);
    expect(validateReasonCodes('REJECT', []).ok).toBe(false);
    expect(validateReasonCodes('REQUEST_CHANGES', []).ok).toBe(false);
    expect(validateReasonCodes('REJECT', ['LOW_DPI_OR_BLURRY']).ok).toBe(true);
  });

  it('flags rubberStampAlert when sampleSize >= 10 and approvalRate > 0.98 or medianDwellMs < 5000', () => {
    const highApproval = Array.from({ length: 10 }, (_, i) =>
      makeDecision({ id: `dec_${i}`, decision: 'APPROVE', dwellMs: 12000 }),
    );
    expect(computeReviewMetrics(highApproval).rubberStampAlert).toBe(true);

    const fastDwell = Array.from({ length: 10 }, (_, i) =>
      makeDecision({
        id: `dec_${i}`,
        decision: i % 2 === 0 ? 'APPROVE' : 'REJECT',
        reasonCodes: i % 2 === 0 ? [] : ['COPY_OR_BRAND_VOICE'],
        dwellMs: 2500,
      }),
    );
    expect(computeReviewMetrics(fastDwell).rubberStampAlert).toBe(true);

    const healthy = Array.from({ length: 10 }, (_, i) =>
      makeDecision({
        id: `dec_${i}`,
        decision: i === 0 ? 'REJECT' : 'APPROVE',
        reasonCodes: i === 0 ? ['COPY_OR_BRAND_VOICE'] : [],
        dwellMs: 15000,
      }),
    );
    expect(computeReviewMetrics(healthy).rubberStampAlert).toBe(false);
  });
});
