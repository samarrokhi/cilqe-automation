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

    // Step 1: Select supplier product family from embedded grid
    await expect(page.getByTestId('wizard-supplier-grid')).toBeVisible();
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
});
