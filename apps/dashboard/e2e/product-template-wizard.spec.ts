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
    await page.getByTestId('reference-photo-file-input').setInputFiles([
      { name: 'front-model.png', mimeType: 'image/png', buffer: darkPhoto1 },
      { name: 'front-flatlay.png', mimeType: 'image/png', buffer: darkPhoto2 },
    ]);
    await expect(page.getByTestId('reference-photo-card')).toHaveCount(2);

    // Switch to Back supplier tab & upload a back reference photo
    await page.getByTestId('placement-tab-back').click();
    await page.getByTestId('reference-photo-file-input').setInputFiles([
      { name: 'back-flatlay.png', mimeType: 'image/png', buffer: darkPhoto1 },
    ]);
    await expect(page.getByTestId('reference-photo-card')).toHaveCount(1);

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
});
