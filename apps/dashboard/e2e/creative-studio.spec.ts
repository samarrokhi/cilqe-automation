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

function buildSolidRgbaPng(width: number, height: number): Buffer {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  // Use a single row filled with emerald RGBA repeated across height scanlines
  const rowBytes = 1 + width * 4;
  const raw = Buffer.alloc(rowBytes * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * rowBytes;
    raw[rowStart] = 0; // filter None
    for (let x = 0; x < width; x++) {
      const px = rowStart + 1 + x * 4;
      raw[px] = 16;
      raw[px + 1] = 185;
      raw[px + 2] = 129;
      raw[px + 3] = 220;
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

test.describe('Creative Studio, Artwork Pre-Flight, Mockups & Retail Pricing E2E', () => {
  test('uploads 300-DPI artwork, rejects low-DPI artwork, configures Offer pricing + mockups, and marks READY_FOR_REVIEW', async ({
    page,
  }) => {
    await page.goto('/login');
    await page.getByLabel('Email').fill('operator@cilqe.local');
    await page.getByLabel('Password').fill('cilqe-operator-dev');
    await page.getByRole('button', { name: 'Sign In' }).click();
    await expect(page).toHaveURL(/\/$/);

    // Visit /studio and test low-DPI rejection
    await page.getByRole('link', { name: 'Artwork Library', exact: true }).click();
    await expect(page).toHaveURL(/\/studio/);
    await expect(page.getByText(/Baseline Category Profiles/i)).toBeVisible();

    const lowResPng = buildSolidRgbaPng(400, 400);
    await page.getByLabel('Artwork Title').fill('Too Small E2E');
    await page
      .getByLabel('Artwork File (PNG / JPEG / WebP)')
      .setInputFiles({ name: 'small.png', mimeType: 'image/png', buffer: lowResPng });
    await page.getByRole('button', { name: /Upload & Pre-Flight/i }).click();
    await expect(page.getByRole('alert').filter({ hasText: /pre-flight/i })).toBeVisible();

    // Upload valid 3600x4800 transparent PNG
    const validPng = buildSolidRgbaPng(3600, 4800);
    const artworkTitle = `E2E Crest ${Date.now()}`;
    await page.getByLabel('Artwork Title').fill(artworkTitle);
    await page
      .getByLabel('Artwork File (PNG / JPEG / WebP)')
      .setInputFiles({ name: 'crest.png', mimeType: 'image/png', buffer: validPng });
    await page.getByRole('button', { name: /Upload & Pre-Flight/i }).click();
    await expect(page.getByText(`Uploaded "${artworkTitle}"`)).toBeVisible();
    await expect(page.getByTestId('artwork-library-grid')).toContainText(artworkTitle);

    // Create a Single Product Offer via legacy Raw Products -> Detail -> Save as Single Product Offer
    await page.goto('/raw-products');
    const firstCard = page.getByTestId('catalog-family-card').first();
    await firstCard.getByRole('button', { name: /Inspect & Configure/i }).click();
    await expect(page).toHaveURL(/\/raw-products\/gelato\/.+/);

    await page.getByTestId('load-prices-button').click();
    await expect(page.getByTestId('load-prices-button')).toContainText(/Prices Loaded/i);

    await page.getByRole('button', { name: 'Save as Single Product Offer' }).click();
    const offerPopover = page.getByTestId('save-offer-popover');
    await expect(offerPopover).toBeVisible();
    await offerPopover.getByLabel('Offer Title').fill(`Creative E2E Offer ${Date.now()}`);
    await offerPopover.getByRole('button', { name: 'Confirm Save Offer' }).click();

    await expect(page.getByTestId('offer-created-banner')).toBeVisible();
    await page.getByTestId('offer-created-banner').getByRole('link', { name: 'Open Offer →' }).click();
    await expect(page).toHaveURL(/\/offers\/.+/);
    await expect(page.getByTestId('offer-status-badge')).toHaveText('DRAFT');

    // Save below-floor pricing first -> warning shown & Ready for Review blocked
    await page.getByRole('spinbutton', { name: /Uniform Retail/i }).fill('12.00');
    await page.getByRole('button', { name: 'Save Retail Pricing' }).click();
    await expect(page.getByText(/below the margin floor/i)).toBeVisible();

    await page.getByRole('button', { name: 'Mark Ready for Review' }).click();
    await expect(page.getByRole('alert').filter({ hasText: /floor/i })).toBeVisible();

    // Save healthy retail price (>= 35% margin)
    await page.getByRole('spinbutton', { name: /Uniform Retail/i }).fill('65.00');
    await page.getByRole('button', { name: 'Save Retail Pricing' }).click();
    await expect(page.getByText(/all variants meet the margin floor/i)).toBeVisible();

    // Dynamic per-Offer PrintProfile card resolved from Gelato variant dimensions
    await expect(page.getByTestId('dynamic-print-profile-card')).toBeVisible();
    await expect(page.getByTestId('dynamic-print-profile-card')).toContainText(
      'Derived from Gelato Variant',
    );

    // Generate 2D + mock AI lifestyle mockups and save creative binding
    await page.getByLabel('Artwork Package').selectOption({ label: `${artworkTitle} (3600x4800)` });
    await page.getByLabel('Minimal Studio').check();
    await page.getByRole('button', { name: 'Generate Studio Mockups' }).click();
    await expect(page.getByTestId('offer-mockup-gallery')).toBeVisible();

    // Inspect generated mockup in full-size lightbox
    await page.getByTestId('mockup-open-lightbox-btn').first().click();
    await expect(page.getByTestId('mockup-lightbox')).toBeVisible();
    await expect(page.getByTestId('mockup-lightbox-img')).toBeVisible();
    await page.getByTestId('mockup-lightbox-close').click();
    await expect(page.getByTestId('mockup-lightbox')).toBeHidden();

    await page.getByRole('button', { name: 'Save Creative Binding' }).click();
    await expect(page.getByText(/Saved artwork placement/i)).toBeVisible();

    // Mark Ready for Review
    await page.getByRole('button', { name: 'Mark Ready for Review' }).click();
    await expect(page.getByTestId('offer-status-badge')).toHaveText('READY_FOR_REVIEW');

    // Clean up offer
    await page.getByRole('button', { name: 'Delete Offer' }).click();
    await page.getByRole('button', { name: 'Confirm Delete Offer' }).click();
    await expect(page).toHaveURL(/\/offers/);
  });
});
