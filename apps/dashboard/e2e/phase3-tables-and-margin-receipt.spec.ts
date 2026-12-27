import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

async function assertNoAxeViolations(page: Page, label: string) {
  const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  expect(
    results.violations,
    `Axe violations on ${label}: ${JSON.stringify(
      results.violations.map((v) => ({
        id: v.id,
        impact: v.impact,
        nodes: v.nodes.map((n) => n.target),
      })),
      null,
      2,
    )}`,
  ).toEqual([]);
}

async function signIn(page: Page) {
  await page.goto('/login');
  await page.getByLabel('Email').fill('operator@cilqe.local');
  await page.getByLabel('Password').fill('cilqe-operator-dev');
  await page.getByRole('button', { name: 'Sign In' }).click();
  await expect(page).toHaveURL(/\/$/);
}

test.describe('Phase 3: TableCN Data Grids & Sticky Margin Receipt (Platform Spec 0002)', () => {
  test('tests /product-templates and /offers TableCN grids, bulk selection bar, view toggles, StickyMarginReceiptCard presets, and WCAG 2.2 AA', async ({
    page,
  }) => {
    await signIn(page);

    // Seed a real offer on the live backend so /offers and /offers/[id] always have a test record
    const uniqueTitle = `Phase3 Table Offer ${Date.now()}`;
    const createRes = await page.request.post('/api/merchandising/offers', {
      headers: { 'idempotency-key': `phase3-e2e-${Date.now()}` },
      data: {
        title: uniqueTitle,
        provider: 'gelato',
        catalogUid: 't-shirts',
        externalFamilyKey: 'sttu200-phase3-e2e',
        familyName: 'Stanley Stella STTU200',
        brand: 'Stanley/Stella',
        country: 'DE',
        currency: 'EUR',
        familyAttributes: { GarmentQuality: 'organic' },
        variantAxes: ['color', 'size'],
        variants: [
          {
            externalProductUid: 'phase3-sku-black-m',
            title: 'Black / M',
            options: { color: 'Black', size: 'M' },
            colorHex: '#111827',
            weightGrams: 180,
            dimensions: [],
            supportedCountries: ['DE'],
            notSupportedCountries: [],
            unitCostCents: 1450,
            currency: 'EUR',
            priceFetchedAt: new Date().toISOString(),
          },
          {
            externalProductUid: 'phase3-sku-white-xl',
            title: 'White / XL',
            options: { color: 'White', size: 'XL' },
            colorHex: '#f8fafc',
            weightGrams: 205,
            dimensions: [],
            supportedCountries: ['DE'],
            notSupportedCountries: [],
            unitCostCents: 1650,
            currency: 'EUR',
            priceFetchedAt: new Date().toISOString(),
          },
        ],
      },
    });
    expect(createRes.ok(), await createRes.text()).toBe(true);
    const createdOffer = (await createRes.json()) as { id: string };

    try {
      // 1. /product-templates TableCN grid + view toggle + column menu + Axe
      await page.goto('/product-templates');
      await expect(page.getByRole('heading', { name: 'Cilqe Product Templates' })).toBeVisible();
      await expect(page.getByTestId('templates-view-table')).toHaveAttribute('aria-pressed', 'true');
      await expect(page.getByTestId('data-table-columns-btn')).toBeVisible();
      await assertNoAxeViolations(page, '/product-templates (dark)');

      await page.getByTestId('templates-view-cards').click();
      await expect(page.getByTestId('templates-view-cards')).toHaveAttribute('aria-pressed', 'true');
      await page.getByTestId('templates-view-table').click();

      // Switch to Light mode and verify contrast
      await page.getByTestId('theme-picker-trigger').click();
      await page.getByTestId('theme-mode-light').click();
      await page.keyboard.press('Escape');
      await expect(page.locator('html')).not.toHaveClass(/\bdark\b/);
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await page.waitForTimeout(300);
      await assertNoAxeViolations(page, '/product-templates (light)');

      // 2. /offers TableCN grid + row selection bulk bar + view toggle + Axe
      await page.goto('/offers');
      await expect(page.getByRole('heading', { name: 'Offers & Bundles' })).toBeVisible();
      await expect(page.getByTestId('offers-view-table')).toHaveAttribute('aria-pressed', 'true');
      await expect(page.getByTestId('offers-list')).toContainText(uniqueTitle);
      await assertNoAxeViolations(page, '/offers (light)');

      // Toggle column menu
      await page.getByTestId('data-table-columns-btn').click();
      await expect(page.getByRole('menuitemcheckbox', { name: 'Market' })).toBeVisible();
      await page.keyboard.press('Escape');

      // Select our seeded offer row -> bulk action bar appears
      const offerRow = page.getByTestId('offer-card').filter({ hasText: uniqueTitle }).first();
      await offerRow.getByRole('checkbox', { name: 'Select row' }).click();
      await expect(page.getByTestId('data-table-bulk-bar')).toBeVisible();
      await expect(page.getByTestId('data-table-bulk-bar')).toContainText('1 selected');

      // Toggle Cards <-> Table view
      await page.getByTestId('offers-view-cards').click();
      await expect(page.getByTestId('offers-list')).toContainText(uniqueTitle);
      await page.getByTestId('offers-view-table').click();

      // Switch back to Dark mode and verify /offers
      await page.getByTestId('theme-picker-trigger').click();
      await page.getByTestId('theme-mode-dark').click();
      await page.keyboard.press('Escape');
      await expect(page.locator('html')).toHaveClass(/\bdark\b/);
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await page.waitForTimeout(300);
      await assertNoAxeViolations(page, '/offers (dark)');

      // 3. /offers/[id] StickyMarginReceiptCard instant strategy presets
      await page.goto(`/offers/${createdOffer.id}`);
      const receipt = page.getByTestId('sticky-margin-receipt');
      await expect(receipt).toBeVisible();

      await page.getByTestId('margin-preset-35').click();
      const bps35 = Number(
        (await page.getByTestId('receipt-margin-bps').textContent())?.replace(/\D/g, '') ?? '0',
      );
      expect(bps35).toBeGreaterThanOrEqual(3500);

      await page.getByTestId('margin-preset-45').click();
      const bps45 = Number(
        (await page.getByTestId('receipt-margin-bps').textContent())?.replace(/\D/g, '') ?? '0',
      );
      expect(bps45).toBeGreaterThanOrEqual(4500);

      await page.getByTestId('margin-preset-55').click();
      const bps55 = Number(
        (await page.getByTestId('receipt-margin-bps').textContent())?.replace(/\D/g, '') ?? '0',
      );
      expect(bps55).toBeGreaterThanOrEqual(5500);
    } finally {
      await page.request.delete(`/api/merchandising/offers/${createdOffer.id}`).catch(() => null);
    }
  });
});
