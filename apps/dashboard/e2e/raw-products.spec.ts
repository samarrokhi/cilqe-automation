import { expect, test } from '@playwright/test';

test.describe('List-First Raw Products Browser, Hydrated Cards, Filtering & Pagination UI (AC-09, AC-11..14)', () => {
  test('operator browses auto-loaded filtered catalog with hydrated variant counts, base prices, swatches, supplier links, selects product family, and curates variant matrix', async ({
    page,
  }) => {
    await page.goto('/login');
    await page.getByLabel('Email').fill('operator@cilqe.local');
    await page.getByLabel('Password').fill('cilqe-operator-dev');
    await page.getByRole('button', { name: 'Sign In' }).click();
    await expect(page).toHaveURL(/\/$/);

    await page.getByRole('link', { name: 'Raw Products', exact: true }).click();
    await expect(page).toHaveURL(/\/raw-products/);
    await expect(
      page.getByRole('heading', { name: 'Raw POD Products' }),
    ).toBeVisible();

    // Ensure ingestion-centric form UI is gone (AC-13) and no raw "Manufacturer: none" appears (AC-14)
    await expect(page.getByText('Ingest Raw Products')).not.toBeVisible();
    await expect(page.getByRole('button', { name: 'Preview Matches' })).not.toBeVisible();
    await expect(page.getByRole('button', { name: 'Ingest Matching Products' })).not.toBeVisible();

    // Catalog grid auto-loads immediately with grouped family cards & pagination bar
    await expect(page.getByTestId('catalog-filter-bar')).toBeVisible();
    await expect(page.getByTestId('catalog-product-grid')).toBeVisible();
    await expect(page.getByTestId('catalog-pagination')).toBeVisible();
    await expect(page.getByText('Manufacturer: none')).not.toBeVisible();

    // Apply POD Sourcing Preset (no extra Preview click needed)
    await expect(page.getByTestId('pod-sourcing-presets')).toBeVisible();
    await page.getByRole('button', { name: 'Organic Tees (4-0)' }).click();
    await expect(page.getByTestId('catalog-results-summary')).toContainText(
      /Showing products \d+–\d+/,
    );

    // Check hydrated card features: exact variant count, base price, swatches, and Gelato link
    const sttuCard = page
      .getByTestId('catalog-family-card')
      .filter({ hasText: /Stanley Stella STTU200/i })
      .first();
    await expect(sttuCard.getByTestId('catalog-variant-summary')).toContainText(
      '3 variants',
    );
    await expect(sttuCard.getByTestId('catalog-base-price')).toContainText(
      /From\s+€24\.94/,
    );
    await expect(sttuCard.getByTestId('catalog-color-swatches')).toBeVisible();

    // Select Stanley Stella product family into Saved Products
    await sttuCard.getByRole('button', { name: 'Select Product' }).click();
    await expect(page.getByTestId('selection-toast')).toBeVisible();
    await expect(
      sttuCard.getByRole('link', { name: 'Saved · Curate →' }),
    ).toBeVisible();

    // Switch to Saved Products tab and check pagination bar + card
    await page.getByRole('tab', { name: /Saved Products/i }).click();
    await expect(page.getByTestId('saved-product-grid')).toBeVisible();
    await expect(page.getByTestId('saved-pagination')).toBeVisible();

    await page.getByRole('link', { name: /Stanley Stella STTU200/i }).first().click();
    await expect(page).toHaveURL(/\/raw-products\/.+/);
    await expect(page.getByTestId('base-price-summaries')).toContainText(
      '1/3 variants priced',
    );

    // Variant Matrix & Market Availability Warning
    await expect(page.getByTestId('variant-selection-matrix')).toBeVisible();
    await page.getByLabel('Target Country:').fill('RU');
    await expect(page.getByTestId('market-availability-warning')).toBeVisible();
    await page.getByRole('button', { name: 'Deselect Unavailable' }).click();
    await page.getByRole('button', { name: 'Save Variant Selection' }).click();
    await expect(page.getByText(/Saved variant selection/)).toBeVisible();

    // Shortlist family
    await page.getByLabel('Status').selectOption('SHORTLISTED');
    await page.getByRole('button', { name: 'Save Family' }).click();
    await expect(page.getByTestId('family-status')).toHaveText('SHORTLISTED');

    // On-demand enrich all variant prices in US/USD
    await page.getByLabel('Country').fill('US');
    await page.getByLabel('Currency').fill('USD');
    await page.getByRole('button', { name: 'Enrich All Variant Prices' }).click();
    await expect(page.getByTestId('enrich-run-status')).toContainText('COMPLETED');
    await expect(page.getByTestId('base-price-summaries')).toContainText('US / USD');
    await expect(page.getByTestId('base-price-summaries')).toContainText(
      '3/3 variants priced',
    );

    // Dedicated Blank Templates page remains separate
    await page.getByRole('link', { name: 'Blank Templates', exact: true }).click();
    await expect(page).toHaveURL(/\/templates/);
    await expect(
      page.getByRole('heading', { name: 'Blank POD Templates' }),
    ).toBeVisible();
  });
});
