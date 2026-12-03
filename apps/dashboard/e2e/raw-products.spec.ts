import { expect, test } from '@playwright/test';

test.describe('Live Raw Product Detail, Chunked Pricing & Offers/Bundles UI (Spec 004)', () => {
  test('operator browses live catalog, configures variants & prices on detail page, commits Offer & Bundle, and manages them in Offers & Bundles', async ({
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

    // Saved Products tab & legacy Select Product DB save must be gone
    await expect(page.getByRole('tab', { name: /Saved Products/i })).not.toBeVisible();
    await expect(page.getByRole('button', { name: 'Select Product' })).not.toBeVisible();

    await expect(page.getByTestId('catalog-product-grid')).toBeVisible();
    await page.getByRole('button', { name: 'Organic Tees (4-0)' }).click();
    await expect(page.getByTestId('catalog-results-summary')).toContainText(
      /Showing products \d+–\d+/,
    );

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

    // Click Inspect & Configure -> redirects to live non-DB product detail route
    await sttuCard.getByRole('button', { name: /Inspect & Configure/i }).click();
    await expect(page).toHaveURL(
      /\/raw-products\/gelato\/t-shirts\/.+\?country=DE&currency=EUR/,
    );
    await expect(page.getByText('Live Preview (Not Saved)')).toBeVisible();
    await expect(page.getByTestId('target-market-bar')).toBeVisible();
    await expect(page.getByTestId('variant-selection-matrix')).toBeVisible();
    await expect(
      page.getByRole('heading', { name: /Variant Matrix \(3\/3 selected\)/ }),
    ).toBeVisible();

    // Market Availability Notice & auto-unselect in RU
    await page.getByLabel('Target Country').fill('RU');
    await expect(page.getByTestId('market-availability-notice')).toBeVisible();
    await expect(
      page.getByRole('heading', { name: /Variant Matrix \(0\/3 selected\)/ }),
    ).toBeVisible();

    // Switch back to DE · EUR and load chunked prices
    await page.getByRole('button', { name: 'DE · EUR' }).click();
    await expect(
      page.getByRole('heading', { name: /Variant Matrix \(3\/3 selected\)/ }),
    ).toBeVisible();

    await page.getByTestId('load-prices-button').click();
    await expect(page.getByTestId('load-prices-button')).toContainText(
      'All 3 Selected Prices Loaded',
    );
    await expect(page.getByTestId('commit-bar')).toContainText(
      'Base unit cost (excl. shipping)',
    );

    // Save as Single Product Offer
    await page.getByRole('button', { name: 'Save as Single Product Offer' }).click();
    const offerPopover = page.getByTestId('save-offer-popover');
    await expect(offerPopover).toBeVisible();
    const offerName = `E2E STTU200 Offer ${Date.now()}`;
    await offerPopover.getByLabel('Offer Title').fill(offerName);
    await offerPopover.getByRole('button', { name: 'Confirm Save Offer' }).click();

    await expect(page.getByTestId('offer-created-banner')).toBeVisible();
    await page.getByTestId('offer-created-banner').getByRole('link', { name: 'Open Offer →' }).click();
    await expect(page).toHaveURL(/\/offers\/.+/);
    await expect(page.getByRole('heading', { name: offerName })).toBeVisible();

    // Rename & refresh prices on Offer Detail
    const renamedOffer = `${offerName} v2`;
    await page.getByLabel('Offer Title').fill(renamedOffer);
    await page.getByRole('button', { name: 'Save Name' }).click();
    await expect(page.getByRole('heading', { name: renamedOffer })).toBeVisible();
    await page.getByRole('button', { name: 'Refresh Prices' }).click();
    await expect(page.getByText(/Refreshed \d+ variant price/)).toBeVisible();

    // Return to live product detail to create a Bundle and add 2 separate items from same family
    await page.getByRole('link', { name: 'Configure Another Variant Set →' }).click();
    await expect(page).toHaveURL(/\/raw-products\/gelato\/t-shirts\/.+/);

    await page.getByRole('button', { name: 'Add to Bundle ▾' }).click();
    const bundlePopover = page.getByTestId('add-to-bundle-popover');
    await expect(bundlePopover).toBeVisible();
    await bundlePopover.getByRole('button', { name: '+ Create New Bundle' }).click();
    const bundleTitle = `E2E Bundle ${Date.now()}`;
    await bundlePopover.getByLabel('New Bundle Title').fill(bundleTitle);
    await bundlePopover.getByLabel('Item Label').fill('His Organic Tee');
    await bundlePopover.getByLabel('Qty').fill('1');
    await bundlePopover.getByRole('button', { name: 'Confirm Add to Bundle' }).click();
    await expect(page.getByTestId('bundle-added-toast')).toBeVisible();

    // Add second item from SAME family into the existing bundle
    await page.getByRole('button', { name: 'Add to Bundle ▾' }).click();
    await expect(bundlePopover).toBeVisible();
    await bundlePopover.getByRole('button', { name: /Existing/ }).click();
    await bundlePopover.getByLabel('Item Label').fill('Her Organic Tee');
    await bundlePopover.getByLabel('Qty').fill('2');
    await bundlePopover.getByRole('button', { name: 'Confirm Add to Bundle' }).click();
    await expect(page.getByTestId('bundle-added-toast')).toBeVisible();

    await page.getByTestId('bundle-added-toast').getByRole('link', { name: 'Open Bundle →' }).click();
    await expect(page).toHaveURL(/\/bundles\/.+/);
    await expect(page.getByRole('heading', { name: bundleTitle })).toBeVisible();
    await expect(page.getByTestId('bundle-item-0')).toContainText('His Organic Tee');
    await expect(page.getByTestId('bundle-item-1')).toContainText('Her Organic Tee');

    // Refresh bundle prices & visit Offers & Bundles top-nav
    await page.getByRole('button', { name: 'Refresh Prices' }).click();
    await expect(page.getByText(/Refreshed \d+ variant price/)).toBeVisible();

    await page.getByRole('link', { name: 'Offers & Bundles', exact: true }).click();
    await expect(page).toHaveURL(/\/offers/);
    await expect(page.getByTestId('offers-list')).toContainText(renamedOffer);
    await page
      .getByTestId('offer-card')
      .filter({ hasText: renamedOffer })
      .getByRole('button', { name: 'Delete' })
      .click();
    await expect(page.getByText(`Deleted offer "${renamedOffer}".`)).toBeVisible();

    await page.getByRole('tab', { name: /Product Bundles/i }).click();
    await expect(page.getByTestId('bundles-list')).toContainText(bundleTitle);
    await page
      .getByTestId('bundle-card')
      .filter({ hasText: bundleTitle })
      .getByRole('button', { name: 'Delete' })
      .click();
    await expect(page.getByText(`Deleted bundle "${bundleTitle}".`)).toBeVisible();

    // Creative Studio remains separate and functional (retired /templates returns 404)
    await page.getByRole('link', { name: 'Creative Studio', exact: true }).click();
    await expect(page).toHaveURL(/\/studio/);
    await expect(
      page.getByRole('heading', { name: /Creative Studio/i }),
    ).toBeVisible();
  });

  test('viewer can inspect live product detail and Offers/Bundles read-only while price/offer mutations return 403', async ({
    page,
  }) => {
    await page.goto('/login');
    await page.getByLabel('Email').fill('viewer@cilqe.local');
    await page.getByLabel('Password').fill('cilqe-viewer-dev');
    await page.getByRole('button', { name: 'Sign In' }).click();
    await expect(page).toHaveURL(/\/$/);

    await page.getByRole('link', { name: 'Raw Products', exact: true }).click();
    await expect(page.getByTestId('catalog-product-grid')).toBeVisible();

    const firstCard = page.getByTestId('catalog-family-card').first();
    await firstCard.getByRole('button', { name: /Inspect & Configure/i }).click();
    await expect(page).toHaveURL(/\/raw-products\/gelato\/.+/);
    await expect(page.getByText('Read-only viewer mode')).toBeVisible();
    await expect(page.getByTestId('load-prices-button')).not.toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Save as Single Product Offer' }),
    ).not.toBeVisible();

    const priceRes = await page.request.post('/api/catalog/providers/gelato/prices', {
      data: {
        productUids: ['sku-1'],
        country: 'DE',
        currency: 'EUR',
      },
    });
    expect(priceRes.status()).toBe(403);

    const offerRes = await page.request.post('/api/merchandising/offers', {
      data: {
        title: 'Blocked',
      },
    });
    expect(offerRes.status()).toBe(403);
  });
});
