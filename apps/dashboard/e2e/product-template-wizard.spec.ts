import { deflateSync } from 'node:zlib';
import { expect, test } from '@playwright/test';

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i]!;
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makePngChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function buildSolidPng(size: number, r: number, g: number, b: number): Buffer {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const rowBytes = 1 + size * 4;
  const raw = Buffer.alloc(rowBytes * size);
  for (let y = 0; y < size; y++) {
    const rowStart = y * rowBytes;
    raw[rowStart] = 0;
    for (let x = 0; x < size; x++) {
      const px = rowStart + 1 + x * 4;
      raw[px] = r;
      raw[px + 1] = g;
      raw[px + 2] = b;
      raw[px + 3] = 255;
    }
  }

  const compressed = deflateSync(raw, { level: 1 });
  return Buffer.concat([
    signature,
    makePngChunk('IHDR', ihdr),
    makePngChunk('IDAT', compressed),
    makePngChunk('IEND', Buffer.alloc(0)),
  ]);
}

test.describe('Cilqe Product Template 5-Step Wizard & Print-Spec Auto-Parsing E2E (Spec 007)', () => {
  test('replaces nav with Product Templates, resumes draft, auto-parses print-spec PDF, calibrates blank, publishes ACTIVE, and stamps an Offer', async ({
    page,
  }) => {
    await page.goto('/login');
    await page.getByLabel('Email').fill('operator@cilqe.local');
    await page.getByLabel('Password').fill('cilqe-operator-dev');
    await page.getByRole('button', { name: 'Sign In' }).click();
    await expect(page).toHaveURL(/\/$/);

    // AC-07: Top navbar shows Product Templates & Artwork Library instead of Raw Products / Blank Assets
    const nav = page.locator('nav');
    await expect(nav.getByRole('link', { name: 'Product Templates', exact: true })).toBeVisible();
    await expect(nav.getByRole('link', { name: 'Artwork Library', exact: true })).toBeVisible();
    await expect(nav.getByRole('link', { name: 'Raw Products', exact: true })).not.toBeVisible();
    await expect(nav.getByRole('link', { name: 'Blank Assets', exact: true })).not.toBeVisible();

    await nav.getByRole('link', { name: 'Product Templates', exact: true }).click();
    await expect(page).toHaveURL(/\/product-templates$/);

    await page.getByRole('link', { name: '+ New Product Template' }).click();
    await expect(page).toHaveURL(/\/product-templates\/new/);

    // Step 1: Select supplier product family from compact physical-blank grid
    await expect(page.getByTestId('wizard-supplier-grid')).toBeVisible();
    await expect(page.getByTestId('step1-results-count')).toContainText('Showing 1–2 of 2 blanks');
    const firstSupplierCard = page.getByTestId('wizard-supplier-card').first();
    await firstSupplierCard.click();
    await expect(page.getByTestId('step1-textile-buckets')).toBeVisible();

    // Save Draft -> leave to /product-templates -> Resume Wizard
    const uniqueTitle = `E2E Wizard Tee ${Date.now()}`;
    await page.getByTestId('wizard-next-btn').click();
    await page.getByTestId('wizard-title-input').fill(uniqueTitle);
    await page.getByTestId('wizard-save-draft-btn').click();
    await expect(page.getByText(new RegExp(`Saved draft "${uniqueTitle}"`))).toBeVisible();
    await expect(page).toHaveURL(/\/product-templates\/.+/);

    await page.getByRole('link', { name: 'Product Templates', exact: true }).click();
    await expect(page).toHaveURL(/\/product-templates$/);
    const tplCard = page
      .getByTestId('product-template-card')
      .filter({ hasText: uniqueTitle })
      .first();
    await expect(tplCard).toContainText('DRAFT · Step 2/5');
    await tplCard.getByRole('link', { name: /Resume Wizard/i }).click();
    await expect(page).toHaveURL(/\/product-templates\/.+/);

    // Step 2 -> Step 3: Paste CSV Size Guide & toggle cm -> in conversion
    await page.getByTestId('wizard-next-btn').click();
    await page.getByRole('button', { name: 'Paste CSV / Table' }).click();
    await page
      .getByTestId('size-guide-csv-input')
      .fill('Measurement,S,M,L\nChest Width,48,52,56\nBody Length,69,72,75');
    await page.getByRole('button', { name: 'Apply Pasted Table' }).click();
    await expect(page.getByLabel('Chest Width M')).toHaveValue('52');

    await page.getByTestId('size-guide-unit-toggle').getByRole('button', { name: 'in' }).click();
    // 52 / 2.54 = 20.47
    await expect(page.getByLabel('Chest Width M')).toHaveValue('20.47');

    // Step 3 -> Step 4: Supplier print zones auto-load, upload Front/Back photos, print guides, inline artwork & generate colorized guided mockups
    await page.getByTestId('wizard-next-btn').click();

    // All supplier print zones (including Back and Left Sleeve) load automatically as tabs
    await expect(page.getByTestId('supplier-print-zone-tabs')).toBeVisible();
    await expect(page.getByTestId('placement-tab-back')).toBeVisible();
    await expect(page.getByTestId('placement-tab-sleeve_left')).toBeVisible();

    const darkPhoto1 = buildSolidPng(600, 30, 41, 59);
    const darkPhoto2 = buildSolidPng(600, 51, 65, 85);
    const initialFrontPhotos = await page.getByTestId('reference-photo-card').count();
    await page.getByTestId('reference-photo-file-input').setInputFiles([
      { name: 'front-model.png', mimeType: 'image/png', buffer: darkPhoto1 },
      { name: 'front-flatlay.png', mimeType: 'image/png', buffer: darkPhoto2 },
    ]);
    await expect(page.getByTestId('reference-photo-card')).toHaveCount(initialFrontPhotos + 2);

    // Switch to Back supplier tab & upload a back reference photo
    await page.getByTestId('placement-tab-back').click();
    const initialBackPhotos = await page.getByTestId('reference-photo-card').count();
    await page.getByTestId('reference-photo-file-input').setInputFiles([
      { name: 'back-flatlay.png', mimeType: 'image/png', buffer: darkPhoto1 },
    ]);
    await expect(page.getByTestId('reference-photo-card')).toHaveCount(initialBackPhotos + 1);

    // Switch back to Front and upload two print guides (PDF + image)
    await page.getByTestId('placement-tab-default').click();
    const gelatoSamplePdf = Buffer.from(
      `%PDF-1.4\n1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0.0 0.0 864.0 1152.0] >> endobj\n% Front Maximum print area: 12 x 16 inches\n%%EOF\n`,
      'latin1',
    );
    const guideImg = buildSolidPng(1200, 240, 240, 240);
    await page.getByTestId('print-spec-file-input').setInputFiles([
      { name: 'gelato-front-spec.pdf', mimeType: 'application/pdf', buffer: gelatoSamplePdf },
      { name: 'placement-diagram.png', mimeType: 'image/png', buffer: guideImg },
    ]);
    await expect(page.getByTestId('print-guide-card')).toHaveCount(2);

    await page
      .getByTestId('placement-notes-input')
      .fill('Centered on upper chest, 3 inches below collar');

    // Inline artwork upload, select sides & colors in Section 3, and generate guided mockups
    const artworkPng = buildSolidPng(3600, 16, 185, 129);
    await page.getByTestId('inline-artwork-upload-input').setInputFiles({
      name: 'e2e-emblem.png',
      mimeType: 'image/png',
      buffer: artworkPng,
    });
    await expect(page.getByText(/Uploaded artwork "e2e-emblem"/)).toBeVisible();

    await expect(page.getByTestId('mockup-side-selector')).toBeVisible();
    await page.getByTestId('mockup-side-chip-back').click();
    await expect(page.getByTestId('mockup-color-selector')).toBeVisible();

    await page.getByTestId('generate-guided-mockup-btn').click();
    await expect(page.getByTestId('guided-mockup-preview-img').first()).toBeVisible();

    // Step 4 -> Step 5: Publish ACTIVE & stamp an Offer
    await page.getByTestId('wizard-next-btn').click();
    await page.getByTestId('publish-template-btn').click();
    await expect(page.getByTestId('step5-status-pill')).toHaveText('ACTIVE');
    await expect(page.getByTestId('step5-stamp-panel')).toBeVisible();

    await page.getByTestId('stamp-create-offer-btn').click();
    await expect(page).toHaveURL(/\/offers\/.+/);
    await expect(page.getByTestId('offer-template-badge')).toContainText('From Template');
    await expect(page.getByTestId('offer-guided-ai-badge')).toContainText('Guided AI Ready');
  });

  test('uploads pattern swatches, synthesizes a patterned blank, and previews camo + contrast raglan mockups (Spec 009)', async ({
    page,
  }) => {
    await page.goto('/login');
    await page.getByLabel('Email').fill('operator@cilqe.local');
    await page.getByLabel('Password').fill('cilqe-operator-dev');
    await page.getByRole('button', { name: 'Sign In' }).click();
    await expect(page).toHaveURL(/\/$/);

    const uniqueSuffix = Date.now();
    const createTplRes = await page.request.post('/api/merchandising/product-templates', {
      headers: {
        'idempotency-key': `e2e-patterned-tpl-${uniqueSuffix}`,
      },
      data: {
        title: `E2E Patterned Raglan ${uniqueSuffix}`,
        slug: `e2e-patterned-raglan-${uniqueSuffix}`,
        status: 'DRAFT',
        wizardStep: 4,
        category: 't-shirt',
        provider: 'gelato',
        catalogUid: 't-shirts',
        externalFamilyKey: `e2e-patterned-raglan-${uniqueSuffix}`,
        familyName: 'Unisex Baseball Raglan & Camo Tee',
        brand: 'Cilqe Studio',
        printPlacementLabel: 'Front Print',
        fabricSummary: '100% Combed Ring-Spun Cotton',
        familyAttributes: {
          ApparelCut: 'Raglan',
          GarmentPrint: '4-0',
        },
        variantAxes: ['GarmentColor', 'GarmentSize'],
        variants: [
          {
            externalProductUid: `e2e-camo-m-${uniqueSuffix}`,
            title: 'Woodland Camo / M',
            options: { GarmentColor: 'Woodland Camo', GarmentSize: 'M' },
            colorHex: null,
            weightGrams: 180,
            dimensions: [],
            supportedCountries: ['US', 'DE'],
            notSupportedCountries: [],
          },
          {
            externalProductUid: `e2e-raglan-m-${uniqueSuffix}`,
            title: 'White / Black / M',
            options: { GarmentColor: 'White / Black', GarmentSize: 'M' },
            colorHex: null,
            weightGrams: 180,
            dimensions: [],
            supportedCountries: ['US', 'DE'],
            notSupportedCountries: [],
          },
        ],
        printZones: [
          {
            placement: 'default',
            view: 'front',
            widthInches: 12,
            heightInches: 16,
            minDpi: 300,
            printSpecId: null,
            printSpecPreviewUrl: null,
            printSpecIds: [],
            referencePhotoIds: [],
            placementNotes: null,
            studioBlankBaseIds: [],
          },
        ],
      },
    });
    expect(createTplRes.ok()).toBe(true);
    const tpl = (await createTplRes.json()) as { id: string };

    await page.goto(`/product-templates/${tpl.id}`);
    await expect(page.getByTestId('patterned-colorways-panel')).toBeVisible();
    await expect(page.getByTestId('patterned-color-card-woodland-camo')).toBeVisible();
    await expect(page.getByTestId('patterned-color-card-white-black')).toBeVisible();

    const baseTeePng = buildSolidPng(600, 225, 225, 225);
    await page.getByTestId('reference-photo-file-input').setInputFiles([
      { name: 'raglan-base-front.png', mimeType: 'image/png', buffer: baseTeePng },
    ]);
    await expect(page.getByTestId('reference-photo-card')).toHaveCount(1);

    const camoSwatchPng = buildSolidPng(256, 74, 93, 63);
    await page.getByTestId('pattern-swatch-input-woodland-camo').setInputFiles([
      { name: 'woodland-camo-swatch.png', mimeType: 'image/png', buffer: camoSwatchPng },
    ]);
    await expect(page.getByTestId('patterned-color-card-woodland-camo')).toContainText(
      'Swatch Ready',
    );

    await page.getByTestId('synthesize-blank-btn-woodland-camo').click();
    await expect(page.getByTestId('patterned-color-card-woodland-camo')).toContainText(
      'Exact Photo',
    );
    await expect(page.getByTestId('reference-photo-card')).toHaveCount(2);

    const artworkPng = buildSolidPng(3600, 16, 185, 129);
    await page.getByTestId('inline-artwork-upload-input').setInputFiles({
      name: 'e2e-patterned-art.png',
      mimeType: 'image/png',
      buffer: artworkPng,
    });
    await expect(page.getByText(/Uploaded artwork "e2e-patterned-art"/)).toBeVisible();

    await page.getByRole('button', { name: 'Select All Colors' }).click();
    await page.getByTestId('generate-guided-mockup-btn').click();
    await expect(page.getByTestId('guided-mockup-preview-img')).toHaveCount(2);
  });

  test('selects a blank by Supplier Product ID with auto-family expansion and legacy UUID guidance', async ({
    page,
  }) => {
    await page.goto('/login');
    await page.getByLabel('Email').fill('operator@cilqe.local');
    await page.getByLabel('Password').fill('cilqe-operator-dev');
    await page.getByRole('button', { name: 'Sign In' }).click();
    await expect(page).toHaveURL(/\/$/);

    await page.goto('/product-templates/new');
    await expect(page.getByTestId('wizard-next-btn')).toBeDisabled();

    await page.getByTestId('step1-mode-by-id').click();
    await expect(page.getByTestId('step1-by-id-panel')).toBeVisible();

    // Pasting a Gelato Store Template UUID shows inline ADR 0006 guidance
    await page
      .getByTestId('supplier-product-id-input')
      .fill('c8f2b1a0-4e3d-4a9b-8c2e-1a2b3c4d5e6f');
    await page.getByTestId('resolve-product-id-btn').click();
    await expect(page.getByTestId('supplier-id-guidance')).toContainText('Template UUID');

    // Pasting a Gelato productUid auto-selects the full sibling family
    await page
      .getByTestId('supplier-product-id-input')
      .fill(
        'apparel_product_gca_t-shirt_gsc_longsleeve-crew_gcu_unisex_gqa_organic_gsi_xxs_gco_black_gpr_4-0_stanley-stella_sttu200',
      );
    await page.getByTestId('resolve-product-id-btn').click();

    await expect(page.getByTestId('selected-supplier-summary')).toBeVisible();
    await expect(page.getByTestId('resolved-product-banner')).toContainText(
      'Auto-selected full sibling family (3 active SKUs)',
    );
    await expect(page.getByTestId('wizard-next-btn')).toBeEnabled();

    // Toggle to matched color only, then back to full family
    await page.getByTestId('resolved-scope-color').click();
    await expect(page.getByTestId('selected-supplier-summary')).toContainText(
      '2 of 3 variant SKU(s) selected',
    );
    await page.getByTestId('resolved-scope-all').click();
    await expect(page.getByTestId('selected-supplier-summary')).toContainText(
      '3 of 3 variant SKU(s) selected',
    );
  });

  test('calibrates missing print guide visually with exclusion zone, shows pre-flight advisory, and generates synthetic-guide mockup (Spec 010)', async ({
    page,
  }) => {
    await page.goto('/login');
    await page.getByLabel('Email').fill('operator@cilqe.local');
    await page.getByLabel('Password').fill('cilqe-operator-dev');
    await page.getByRole('button', { name: 'Sign In' }).click();
    await expect(page).toHaveURL(/\/$/);

    const uniqueSuffix = Date.now();
    const createTplRes = await page.request.post('/api/merchandising/product-templates', {
      headers: {
        'idempotency-key': `e2e-mug-cal-${uniqueSuffix}`,
      },
      data: {
        title: `E2E Unverified Mug ${uniqueSuffix}`,
        slug: `e2e-unverified-mug-${uniqueSuffix}`,
        status: 'DRAFT',
        wizardStep: 4,
        category: 'mug',
        provider: 'gelato',
        catalogUid: 'mugs',
        externalFamilyKey: `e2e-mug-cal-${uniqueSuffix}`,
        familyName: '11oz Ceramic Mug',
        brand: 'Cilqe Studio',
        printPlacementLabel: 'Wraparound Print',
        fabricSummary: 'Ceramic',
        familyAttributes: {},
        variantAxes: ['MugSize', 'Color'],
        variants: [
          {
            externalProductUid: `e2e-mug-11oz-${uniqueSuffix}`,
            title: '11oz / White',
            options: { MugSize: '11oz', Color: 'White' },
            colorHex: '#FFFFFF',
            weightGrams: 340,
            dimensions: [],
            supportedCountries: ['US', 'DE'],
            notSupportedCountries: [],
          },
        ],
        printZones: [
          {
            placement: 'default',
            view: 'front',
            widthInches: 8.5,
            heightInches: 3.5,
            minDpi: 300,
            printSpecId: null,
            printSpecPreviewUrl: null,
            printSpecIds: [],
            referencePhotoIds: [],
            placementNotes: null,
            studioBlankBaseIds: [],
          },
        ],
      },
    });
    expect(createTplRes.ok()).toBe(true);
    const tpl = (await createTplRes.json()) as { id: string };

    await page.goto(`/product-templates/${tpl.id}`);
    await expect(page.getByTestId('zone-spec-provenance-badge')).toContainText('Manual Estimate');
    await expect(page.getByTestId('zone-risk-tier-badge')).toContainText('Tier 2 · Geometry');
    await expect(page.getByTestId('missing-print-guide-callout')).toBeVisible();
    await expect(page.getByTestId('open-visual-calibrator-btn')).toBeDisabled();

    const mugPhotoPng = buildSolidPng(600, 235, 235, 235);
    await page.getByTestId('reference-photo-file-input').setInputFiles([
      { name: 'mug-front.png', mimeType: 'image/png', buffer: mugPhotoPng },
    ]);
    await expect(page.getByTestId('reference-photo-card')).toHaveCount(1);
    await expect(page.getByTestId('open-visual-calibrator-btn')).toBeEnabled();

    await page.getByTestId('open-visual-calibrator-btn').click();
    await expect(page.getByTestId('visual-print-zone-calibrator')).toBeVisible();
    await expect(page.getByTestId('visual-calibration-print-box')).toBeVisible();
    await expect(page.getByTestId('zone-spec-provenance-badge')).toContainText('Visual Calibrated');

    await page.getByTestId('visual-cal-anchor-select').selectOption('CENTER');
    await page.getByTestId('add-exclusion-zone-btn').click();
    await expect(page.getByTestId('visual-calibration-exclusion-box')).toHaveCount(1);

    const solidArtworkPng = buildSolidPng(3600, 15, 23, 42);
    await page.getByTestId('inline-artwork-upload-input').setInputFiles({
      name: 'e2e-mug-framed-art.png',
      mimeType: 'image/png',
      buffer: solidArtworkPng,
    });
    await expect(page.getByText(/Uploaded artwork "e2e-mug-framed-art"/)).toBeVisible();
    await expect(page.getByTestId('artwork-preflight-warning-banner')).toBeVisible();

    await page.getByTestId('generate-guided-mockup-btn').click();
    await expect(page.getByTestId('guided-mockup-preview-img')).toHaveCount(1);
    await expect(page.getByTestId('synthetic-guide-badge')).toContainText('Synthetic Guide');

    await page.getByTestId('wizard-next-btn').click();
    await expect(page.getByText('Visual Calibrated')).toBeVisible();
    await expect(page.getByText('Tier 2 · Geometry')).toBeVisible();
  });

  test('reuses sibling print guide, downloads calibration grid, logs sample verification, copies inquiry, and surfaces Offer eligibility gate (Spec 011)', async ({
    page,
  }) => {
    await page.goto('/login');
    await page.getByLabel('Email').fill('operator@cilqe.local');
    await page.getByLabel('Password').fill('cilqe-operator-dev');
    await page.getByRole('button', { name: 'Sign In' }).click();
    await expect(page).toHaveURL(/\/$/);

    const uniqueSuffix = Date.now();
    const blankFamilyKey = `e2e-mug-reuse-${uniqueSuffix}`;

    const seedSpecRes = await page.request.post('/api/creative/print-specs/parse', {
      multipart: {
        file: {
          name: `sibling-mug-guide-${uniqueSuffix}.png`,
          mimeType: 'image/png',
          buffer: buildSolidPng(600, 240, 240, 240),
        },
        category: 'mug',
        placement: 'default',
        manufacturer: 'Cilqe Studio',
        manufacturerSku: 'CILQE-MUG-11OZ',
        catalogUid: 'mugs',
        blankFamilyKey,
      },
    });
    expect(seedSpecRes.ok()).toBe(true);

    const mugVariant = {
      externalProductUid: `e2e-mug-11oz-reuse-${uniqueSuffix}`,
      title: '11oz / White',
      options: { MugSize: '11oz', Color: 'White' },
      colorHex: '#FFFFFF',
      weightGrams: 340,
      dimensions: [],
      supportedCountries: ['US', 'DE'],
      notSupportedCountries: [],
    };

    const createMugRes = await page.request.post('/api/merchandising/product-templates', {
      headers: {
        'idempotency-key': `e2e-mug-011-${uniqueSuffix}`,
      },
      data: {
        title: `E2E Spec 011 Mug ${uniqueSuffix}`,
        slug: `e2e-spec-011-mug-${uniqueSuffix}`,
        status: 'DRAFT',
        wizardStep: 4,
        category: 'mug',
        provider: 'gelato',
        catalogUid: 'mugs',
        externalFamilyKey: blankFamilyKey,
        familyName: '11oz Ceramic Mug',
        brand: 'Cilqe Studio',
        printPlacementLabel: 'Wraparound Print',
        fabricSummary: 'Ceramic',
        familyAttributes: {},
        variantAxes: ['MugSize', 'Color'],
        variants: [mugVariant],
        printZones: [
          {
            placement: 'default',
            view: 'front',
            widthInches: 8.5,
            heightInches: 3.5,
            minDpi: 300,
            printSpecId: null,
            printSpecPreviewUrl: null,
            printSpecIds: [],
            referencePhotoIds: [],
            placementNotes: null,
            studioBlankBaseIds: [],
          },
        ],
      },
    });
    expect(createMugRes.ok()).toBe(true);
    const mugTpl = (await createMugRes.json()) as { id: string };

    await page.goto(`/product-templates/${mugTpl.id}`);
    await expect(page.getByTestId('missing-print-guide-callout')).toBeVisible();

    await page.getByTestId('copy-supplier-inquiry-btn').click();
    await expect(page.getByTestId('supplier-inquiry-preview')).toBeVisible();
    await expect(page.getByTestId('supplier-inquiry-preview')).toContainText('11oz Ceramic Mug');

    await page.getByTestId('download-calibration-grid-btn').click();
    await expect(
      page.getByText(/Generated \d+×\d+ px \(300 DPI\) calibration grid PNG\./),
    ).toBeVisible();

    await page.getByTestId('open-sample-verification-btn').click();
    await expect(page.getByTestId('sample-verification-modal')).toBeVisible();
    await page.getByTestId('sample-order-ref-input').fill('GEL-SAMPLE-E2E');
    await page.getByTestId('sample-width-input').fill('8.5');
    await page.getByTestId('sample-height-input').fill('3.5');
    await page
      .getByTestId('sample-notes-input')
      .fill('Measured cleanly against 300 DPI ruler grid.');
    await page.getByTestId('submit-sample-verification-btn').click();

    await expect(page.getByTestId('zone-spec-provenance-badge')).toContainText('Sample Verified');
    await expect(page.getByTestId('sample-verification-summary')).toContainText('8.5×3.5');

    await expect(page.getByTestId('print-spec-suggestions-panel')).toBeVisible();
    await page.getByTestId('reuse-print-spec-btn').first().click();
    await expect(page.getByTestId('zone-spec-provenance-badge')).toContainText('SKU Inherited');

    await page.getByTestId('wizard-next-btn').click();
    await expect(page.getByTestId('step5-publishing-eligibility-badge')).toContainText(
      'Live Ready',
    );

    const aopVariant = {
      externalProductUid: `e2e-aop-hoodie-${uniqueSuffix}`,
      title: 'M / Black',
      options: { Size: 'M', Color: 'Black' },
      colorHex: '#0F172A',
      weightGrams: 520,
      dimensions: [],
      supportedCountries: ['US'],
      notSupportedCountries: [],
    };

    const createAopRes = await page.request.post('/api/merchandising/product-templates', {
      headers: {
        'idempotency-key': `e2e-aop-011-${uniqueSuffix}`,
      },
      data: {
        title: `E2E Unverified AOP ${uniqueSuffix}`,
        slug: `e2e-unverified-aop-${uniqueSuffix}`,
        status: 'ACTIVE',
        wizardStep: 5,
        category: 'all_over',
        provider: 'gelato',
        catalogUid: 'all-over',
        externalFamilyKey: `e2e-aop-key-${uniqueSuffix}`,
        familyName: 'All-Over Print Hoodie',
        brand: 'Cilqe Studio',
        printPlacementLabel: 'All-Over Panels',
        fabricSummary: 'Recycled Poly',
        familyAttributes: {},
        variantAxes: ['Size', 'Color'],
        variants: [aopVariant],
        printZones: [
          {
            placement: 'default',
            view: 'front',
            widthInches: 24,
            heightInches: 32,
            minDpi: 150,
            printSpecId: null,
            printSpecPreviewUrl: null,
            printSpecIds: [],
            referencePhotoIds: [],
            placementNotes: null,
            studioBlankBaseIds: [],
          },
        ],
      },
    });
    expect(createAopRes.ok()).toBe(true);
    const aopTpl = (await createAopRes.json()) as { id: string };

    const createOfferRes = await page.request.post(
      `/api/merchandising/product-templates/${aopTpl.id}/create-offer`,
      {
        headers: {
          'idempotency-key': `e2e-aop-offer-${uniqueSuffix}`,
        },
        data: {
          country: 'US',
          currency: 'USD',
          variants: [
            {
              ...aopVariant,
              unitCostCents: 2400,
              currency: 'USD',
              priceFetchedAt: '2026-12-17T00:00:00.000Z',
            },
          ],
        },
      },
    );
    expect(createOfferRes.ok()).toBe(true);
    const aopOffer = (await createOfferRes.json()) as { id: string };

    await page.goto(`/offers/${aopOffer.id}`);
    await expect(page.getByTestId('offer-publishing-eligibility-badge')).toContainText(
      'Blocked · Unverified',
    );
    await expect(page.getByTestId('offer-eligibility-banner')).toBeVisible();
  });
});
