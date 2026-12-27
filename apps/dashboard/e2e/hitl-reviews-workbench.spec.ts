import { expect, test, type Page } from '@playwright/test';

const TINY_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAFElEQVR42mP8z8BQz0AEYBxVSF+FABJADveWkH6oAAAAAElFTkSuQmCC';

function makeReviewFixtures() {
  const review1 = {
    reviewId: 'rev-e2e-1',
    draftId: 'draft-e2e-1',
    offerId: 'offer-e2e-1',
    title: 'Organic Studio Tee — Mountain Linework',
    currentVersion: 1,
    currentContentHash: 'aaa111bbb222ccc333ddd444eee555fff666',
    status: 'PENDING_REVIEW',
    triagePriority: 80,
    publishingEligibility: 'SAMPLE_ONLY',
    minMarginBps: 3800,
    submittedBy: 'operator@cilqe.local',
    submittedAt: '2026-12-20T10:00:00.000Z',
    updatedAt: '2026-12-20T10:00:00.000Z',
  };

  const review2 = {
    reviewId: 'rev-e2e-2',
    draftId: 'draft-e2e-2',
    offerId: 'offer-e2e-2',
    title: 'All-Over Print Hoodie — Solstice Grid',
    currentVersion: 1,
    currentContentHash: 'bbb222ccc333ddd444eee555fff666aaa111',
    status: 'PENDING_REVIEW',
    triagePriority: 95,
    publishingEligibility: 'BLOCKED',
    minMarginBps: 3200,
    submittedBy: 'operator@cilqe.local',
    submittedAt: '2026-12-20T10:05:00.000Z',
    updatedAt: '2026-12-20T10:05:00.000Z',
  };

  const makeDraft = (rev: typeof review1) => ({
    id: rev.draftId,
    offerId: rev.offerId,
    title: rev.title,
    version: rev.currentVersion,
    contentHash: rev.currentContentHash,
    reviewId: rev.reviewId,
    reviewStatus: rev.status,
    listingCopy: {
      seoTitle: 'Organic Studio Tee with Mountain Linework Graphic Print',
      metaDescription:
        'Premium 180gsm organic cotton crewneck printed with water-based inks. Soft hand feel, calibrated studio fit, and durable fade-resistant print.',
      handle: rev.reviewId === 'rev-e2e-1' ? 'organic-mountain-tee' : 'solstice-aop-hoodie',
      descriptionHtml: '<p>Crafted organic tee.</p>',
      bulletHighlights: ['180gsm organic cotton'],
      careInstructions: ['Wash cold inside out'],
      tags: ['organic', 'tee'],
      collections: ['new-arrivals'],
      sizeGuide: null,
    },
    seoWarnings: [],
    country: 'DE',
    currency: 'EUR',
    variants: [],
    pricing: {},
    marginSummary: {},
    creativeBinding: {
      placements: [],
      mockupAssetIds: ['mock-front-1', 'mock-back-2'],
      primaryMockupAssetId: 'mock-front-1',
    },
    publishingEligibility: rev.publishingEligibility,
    unverifiedPrintSpecWarnings:
      rev.publishingEligibility === 'BLOCKED'
        ? ['TIER_3_STRUCTURAL AOP zone lacks SUPPLIER_GUIDE or SAMPLE_VERIFIED provenance.']
        : ['TIER_1_PLATEN expanded safe margin applied.'],
    createdBy: 'operator@cilqe.local',
    createdAt: rev.submittedAt,
    updatedAt: rev.updatedAt,
  });

  return {
    items: [review1, review2],
    details: {
      [review1.reviewId]: { review: review1, draft: makeDraft(review1), decisions: [] },
      [review2.reviewId]: { review: review2, draft: makeDraft(review2), decisions: [] },
    } as Record<string, { review: typeof review1; draft: ReturnType<typeof makeDraft>; decisions: unknown[] }>,
  };
}

async function mockHitlAndMockupRoutes(page: Page) {
  const store = makeReviewFixtures();
  const imgBuf = Buffer.from(TINY_PNG_BASE64, 'base64');

  await page.route('**/api/creative/mockups/*/image', (route) =>
    route.fulfill({ status: 200, contentType: 'image/png', body: imgBuf }),
  );

  await page.route('**/api/commerce/publish-receipts**', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: [] }) }),
  );

  await page.route('**/api/hitl/reviews**', async (route) => {
    const reqUrl = new URL(route.request().url());
    const pathname = reqUrl.pathname;
    const method = route.request().method();

    if (pathname === '/api/hitl/reviews/metrics') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          totalDecisions: 12,
          approvedCount: 12,
          rejectedCount: 0,
          changesRequestedCount: 0,
          approvalRate: 1,
          medianDwellMs: 3200,
          rubberStampAlert: true,
          sampleSize: 12,
        }),
      });
    }

    if (pathname === '/api/hitl/reviews' && method === 'GET') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          items: store.items,
          total: store.items.length,
          limit: 50,
          offset: 0,
        }),
      });
    }

    const editMatch = pathname.match(/^\/api\/hitl\/reviews\/([^/]+)\/edit-and-approve$/);
    if (editMatch && method === 'POST') {
      const id = decodeURIComponent(editMatch[1]!);
      const body = route.request().postDataJSON() as {
        title: string;
        listingCopy: Record<string, unknown>;
      };
      const entry = store.details[id]!;
      const nextVersion = entry.review.currentVersion + 1;
      entry.review = {
        ...entry.review,
        currentVersion: nextVersion,
        status: 'APPROVED',
        title: body.title,
      };
      entry.draft = {
        ...entry.draft,
        version: nextVersion,
        title: body.title,
        reviewStatus: 'APPROVED',
        listingCopy: body.listingCopy as typeof entry.draft.listingCopy,
      };
      entry.decisions.push({
        id: `dec-${nextVersion}`,
        reviewId: id,
        version: nextVersion,
        contentHash: entry.review.currentContentHash,
        decision: 'APPROVE',
        source: 'DASHBOARD',
        reasonCodes: [],
        notes: 'Inline edit & approve',
        reviewerId: 'operator@cilqe.local',
        reviewerRoles: ['operator'],
        dwellMs: 8200,
        decidedAt: new Date().toISOString(),
      });
      const idx = store.items.findIndex((x) => x.reviewId === id);
      if (idx >= 0) store.items[idx] = entry.review;
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(entry),
      });
    }

    const decMatch = pathname.match(/^\/api\/hitl\/reviews\/([^/]+)\/decisions$/);
    if (decMatch && method === 'POST') {
      const id = decodeURIComponent(decMatch[1]!);
      const body = route.request().postDataJSON() as {
        decision: string;
        reasonCodes: string[];
        notes: string | null;
      };
      const entry = store.details[id]!;
      const status =
        body.decision === 'APPROVE'
          ? 'APPROVED'
          : body.decision === 'REJECT'
            ? 'REJECTED'
            : 'CHANGES_REQUESTED';
      entry.review = { ...entry.review, status };
      entry.draft = { ...entry.draft, reviewStatus: status };
      entry.decisions.push({
        id: `dec-${entry.decisions.length + 1}`,
        reviewId: id,
        version: entry.review.currentVersion,
        contentHash: entry.review.currentContentHash,
        decision: body.decision,
        source: 'DASHBOARD',
        reasonCodes: body.reasonCodes,
        notes: body.notes,
        reviewerId: 'operator@cilqe.local',
        reviewerRoles: ['operator'],
        dwellMs: 7400,
        decidedAt: new Date().toISOString(),
      });
      const idx = store.items.findIndex((x) => x.reviewId === id);
      if (idx >= 0) store.items[idx] = entry.review;
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(entry),
      });
    }

    const detailMatch = pathname.match(/^\/api\/hitl\/reviews\/([^/]+)$/);
    if (detailMatch && method === 'GET') {
      const id = decodeURIComponent(detailMatch[1]!);
      const entry = store.details[id];
      if (!entry) return route.fulfill({ status: 404, body: '{}' });
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(entry),
      });
    }

    return route.fulfill({ status: 404, body: '{}' });
  });
}

test.describe('HITL Review Workbench (Platform Spec 0002 Phase 2)', () => {
  test('exception-first sorting, j/k nav, theme-isolated neutral gray canvas, keyboard comparison slider, Edit & Approve version bump, and structured rejection', async ({
    page,
  }) => {
    await mockHitlAndMockupRoutes(page);

    await page.goto('/login');
    await page.getByLabel('Email').fill('operator@cilqe.local');
    await page.getByLabel('Password').fill('cilqe-operator-dev');
    await page.getByRole('button', { name: 'Sign In' }).click();
    await expect(page).toHaveURL(/\/$/);

    await page.goto('/reviews');
    await expect(page.getByText('Rubber-stamp alert')).toBeVisible();

    // Exception-first puts BLOCKED item (rev-e2e-2) first in the list
    const queueItems = page.locator('[data-testid="review-queue-item"]:visible');
    await expect(queueItems).toHaveCount(2);
    await expect(queueItems.nth(0)).toContainText('BLOCKED');
    await expect(queueItems.nth(1)).toContainText('SAMPLE_ONLY');

    // j / k keyboard navigation moves selection
    await queueItems.nth(0).click();
    await expect(page.getByRole('heading', { name: 'All-Over Print Hoodie — Solstice Grid' })).toBeVisible();
    await page.keyboard.press('j');
    await expect(page.getByRole('heading', { name: 'Organic Studio Tee — Mountain Linework' })).toBeVisible();

    // Mockup viewport stays calibrated neutral gray (#374151 / #e5e7eb) across UI theme switches
    const viewport = page.locator('[data-testid="mockup-canvas-viewport"]:visible').first();
    await expect(viewport).toHaveCSS('background-color', 'rgb(55, 65, 81)');

    await page.getByTestId('theme-picker-trigger').click();
    await page.getByTestId('theme-preset-atelier-stone').click();
    await page.getByTestId('theme-mode-light').click();
    await page.keyboard.press('Escape');
    await expect(viewport).toHaveCSS('background-color', 'rgb(55, 65, 81)');

    // Independent canvas backdrop toggle switches to light neutral (#e5e7eb)
    await page.locator('[data-testid="canvas-backdrop-light"]:visible').click();
    await expect(viewport).toHaveCSS('background-color', 'rgb(229, 231, 235)');

    // ImageZoom opens in focus-trapped dialog and closes on Escape
    await page.locator('button[aria-label^="Zoom Mockup 1"]:visible').click();
    const zoomDialog = page.getByRole('dialog', {
      name: /Organic Studio Tee — Mountain Linework/i,
    });
    await expect(zoomDialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(zoomDialog).toHaveCount(0);

    // Kibo ImageComparison slider supports WCAG 2.5.7 keyboard range input
    await page.locator('[data-testid="toggle-compare-angles"]:visible').click();
    const range = page.locator('[data-testid="image-comparison-range"]:visible');
    await expect(range).toBeVisible();
    await range.fill('75');
    await expect(page.locator('[data-testid="image-comparison-readout"]:visible')).toHaveText('75%');

    // Inline Edit & Approve shows Atomic Version Bump and increments v1 -> v2
    await page.locator('[role="tab"]:has-text("Copy & SEO Diff"):visible').click();
    await page.locator('[data-testid="toggle-edit-approve"]:visible').click();
    await expect(page.locator('text=/Atomic Version Bump: v1/i').filter({ visible: true })).toBeVisible();
    await page.locator('#edit-title:visible').fill('Organic Studio Tee — Mountain Linework v2');
    await page.locator('button:has-text("Save (Bump Version) & Approve"):visible').click();
    await expect(page.locator('[data-testid="review-version-lock"]:visible')).toHaveText('v2');

    // Rejection requires searchable RejectionReasonCode selection
    await page.locator('button:has-text("Reject"):visible').click();
    const confirmReject = page.locator('button:has-text("Confirm REJECT"):visible');
    await expect(confirmReject).toBeDisabled();
    await page.locator('input[aria-label="Filter rejection reasons"]:visible').fill('DPI');
    await page.locator('[data-testid="reason-chip-LOW_DPI_OR_BLURRY"]:visible').click();
    await expect(confirmReject).toBeEnabled();
    await confirmReject.click();
    await expect(
      page.getByRole('status').filter({ hasText: /Recorded REJECT for v2/i }),
    ).toBeVisible();
  });
});
