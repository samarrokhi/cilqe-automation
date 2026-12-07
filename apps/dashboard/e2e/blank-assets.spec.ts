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

function buildWhiteStudioTshirtPng(size: number): Buffer {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const rowBytes = 1 + size * 4;
  const raw = Buffer.alloc(rowBytes * size);
  for (let y = 0; y < size; y++) {
    const rowStart = y * rowBytes;
    raw[rowStart] = 0;
    const inTorso = y >= 150 && y <= 900;
    for (let x = 0; x < size; x++) {
      const px = rowStart + 1 + x * 4;
      const isGarment = inTorso && x >= 220 && x <= 780;
      if (isGarment) {
        raw[px] = 141;
        raw[px + 1] = 144;
        raw[px + 2] = 137;
        raw[px + 3] = 255;
      } else {
        raw[px] = 255;
        raw[px + 1] = 255;
        raw[px + 2] = 255;
        raw[px + 3] = 255;
      }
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

test.describe('Blank Asset Packs, Textile Calibration & Catalog Readiness E2E', () => {
  test('calibrates a studio blank photo, updates print zone, previews a swatch, and renders readiness badges on /raw-products', async ({
    page,
  }) => {
    await page.goto('/login');
    await page.getByLabel('Email').fill('operator@cilqe.local');
    await page.getByLabel('Password').fill('cilqe-operator-dev');
    await page.getByRole('button', { name: 'Sign In' }).click();
    await expect(page).toHaveURL(/\/$/);

    await page.getByRole('link', { name: 'Artwork Library', exact: true }).click();
    await expect(page).toHaveURL(/\/studio/);
    await page.getByRole('link', { name: /Blank Asset Packs/i }).click();
    await expect(page).toHaveURL(/\/studio\/blanks/);

    const familyKey = `e2e-family-${Date.now()}`;
    const blankTitle = `E2E Heather Crew ${Date.now()}`;
    const studioBlankPng = buildWhiteStudioTshirtPng(1000);

    await page.getByLabel('Blank Family Key').fill(familyKey);
    await page.getByLabel('Title').fill(blankTitle);
    await page.getByLabel('Textile Pattern').selectOption('HEATHER');
    await page.getByLabel('Tint Mode').selectOption('RECOLOR');
    await page
      .getByLabel('Blank Photo File (PNG / JPEG / WebP)')
      .setInputFiles({ name: 'blank.png', mimeType: 'image/png', buffer: studioBlankPng });
    await page.getByRole('button', { name: /Upload & Auto-Calibrate/i }).click();

    await expect(page.getByText(new RegExp(`Calibrated "${blankTitle}"`))).toBeVisible();
    await expect(page.getByTestId('blank-bases-grid')).toContainText(blankTitle);
    await expect(page.getByTestId('blank-calibration-panel')).toContainText('v1');

    // Update printZone X offset & save calibration -> version bumps to v2
    await page.getByLabel('X (px)').fill('335');
    await page.getByRole('button', { name: 'Save Calibration' }).click();
    await expect(page.getByText(new RegExp(`Saved calibration for "${blankTitle}" \\(v2\\)`))).toBeVisible();

    // Render live swatch preview for Charcoal Black (#25282A)
    await page.getByRole('button', { name: 'Charcoal Black' }).click();
    await expect(page.getByTestId('blank-live-preview-img')).toBeVisible();

    // Verify readiness badges render on legacy /raw-products cards
    await page.goto('/raw-products');
    await expect(page).toHaveURL(/\/raw-products/);
    await expect(page.getByTestId('blank-readiness-badge').first()).toBeVisible();
  });
});
