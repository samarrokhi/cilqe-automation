import { deflateSync } from 'node:zlib';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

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

function buildSolidPng(size: number, r: number, g: number, b: number, a = 255): Buffer {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const raw = Buffer.alloc((1 + size * 4) * size);
  for (let y = 0; y < size; y++) {
    const rowStart = y * (1 + size * 4);
    raw[rowStart] = 0;
    for (let x = 0; x < size; x++) {
      const px = rowStart + 1 + x * 4;
      raw[px] = r;
      raw[px + 1] = g;
      raw[px + 2] = b;
      raw[px + 3] = a;
    }
  }
  return Buffer.concat([
    signature,
    makePngChunk('IHDR', ihdr),
    makePngChunk('IDAT', deflateSync(raw, { level: 1 })),
    makePngChunk('IEND', Buffer.alloc(0)),
  ]);
}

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

async function assertMinTargetSize(page: Page) {
  const bad = await page.evaluate(() => {
    const els = Array.from(
      document.querySelectorAll('button:not([disabled]), a[href], input[type="range"]'),
    );
    const out: Array<{ label: string; width: number; height: number }> = [];
    for (const el of els) {
      const style = window.getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden') continue;
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) continue;
      if (rect.width < 24 || rect.height < 24) {
        out.push({
          label: (el.textContent ?? el.getAttribute('aria-label') ?? el.tagName).trim().slice(0, 32),
          width: Math.round(rect.width),
          height: Math.round(rect.height),
        });
      }
    }
    return out;
  });
  expect(bad, `Targets < 24x24px: ${JSON.stringify(bad)}`).toEqual([]);
}

test.describe('Phase 4: 5-Step Wizard Stepper & 3-Pane Print-Zone Studio (Platform Spec 0002)', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test('tests Stepper non-linear navigation, 3-pane split/stacked toggle, neutral calibrator backdrop, client DPI pre-flight, SampleVerificationModal, and WCAG 2.2 AA', async ({
    page,
  }) => {
    await page.goto('/login');
    await page.getByLabel('Email').fill('operator@cilqe.local');
    await page.getByLabel('Password').fill('cilqe-operator-dev');
    await page.getByRole('button', { name: 'Sign In' }).click();
    await expect(page).toHaveURL(/\/$/);

    const uniqueSuffix = Date.now();
    const createRes = await page.request.post('/api/merchandising/product-templates', {
      headers: { 'idempotency-key': `phase4-tpl-${uniqueSuffix}` },
      data: {
        title: `Phase4 Studio Tee ${uniqueSuffix}`,
        provider: 'gelato',
        catalogUid: 't-shirts',
        externalFamilyKey: `phase4-sttu200-${uniqueSuffix}`,
        familyName: 'Stanley Stella STTU200',
        brand: 'Stanley/Stella',
        category: 't-shirt',
        wizardStep: 4,
        status: 'DRAFT',
        familyAttributes: { GarmentQuality: 'organic' },
        variantAxes: ['color', 'size'],
        variants: [
          {
            externalProductUid: `phase4-sku-m-${uniqueSuffix}`,
            title: 'Black / M',
            options: { color: 'Black', size: 'M' },
            colorHex: '#111827',
            weightGrams: 180,
            dimensions: [],
            supportedCountries: ['DE'],
            notSupportedCountries: [],
          },
        ],
        details: {},
        sizeGuide: { unit: 'cm', columns: [], rows: [], diagramDataUrl: null, notes: null },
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
    expect(createRes.ok(), await createRes.text()).toBe(true);
    const tpl = (await createRes.json()) as { id: string };

    try {
      await page.goto(`/product-templates/${tpl.id}`);
      const stepper = page.getByTestId('wizard-stepper');
      await expect(stepper).toBeVisible();
      await expect(page.getByTestId('wizard-step-4')).toHaveAttribute('aria-current', 'step');

      // Non-linear jump to Step 2 and back to Step 4
      await page.getByTestId('wizard-step-2').click();
      await expect(page.getByTestId('wizard-step-2')).toHaveAttribute('aria-current', 'step');
      await page.getByTestId('wizard-step-4').click();
      await expect(page.getByTestId('wizard-step-4')).toHaveAttribute('aria-current', 'step');

      // Verify 3-Pane Studio <-> Stacked toggle
      await expect(page.getByTestId('studio-layout-split')).toHaveAttribute('aria-pressed', 'true');
      await page.getByTestId('studio-layout-stacked').click();
      await expect(page.getByTestId('studio-layout-stacked')).toHaveAttribute('aria-pressed', 'true');
      await page.getByTestId('studio-layout-split').click();

      // Upload reference photo & verify VisualPrintZoneCalibrator neutral mid-gray viewport
      const photoBuf = buildSolidPng(600, 30, 41, 59);
      await page.getByTestId('reference-photo-file-input').setInputFiles({
        name: 'front-studio.png',
        mimeType: 'image/png',
        buffer: photoBuf,
      });
      await expect(page.getByTestId('reference-photo-card')).toHaveCount(1);

      await page.getByTestId('open-visual-calibrator-btn').click();
      const stage = page.getByTestId('calibrator-canvas-stage');
      await expect(stage).toBeVisible();
      await expect(stage).toHaveCSS('background-color', 'rgb(55, 65, 81)');

      // Numeric alternative adjusts X% (WCAG 2.5.7)
      await page.getByTestId('visual-cal-x').fill('25');
      await expect(page.getByTestId('visual-cal-x')).toHaveValue('25');

      // Client-side DPI pre-flight warning on low-DPI image
      const tinyPng = buildSolidPng(200, 200, 40, 40);
      await page.getByTestId('inline-artwork-upload-input').setInputFiles({
        name: 'tiny-art.png',
        mimeType: 'image/png',
        buffer: tinyPng,
      });
      await expect(page.getByTestId('client-dpi-preflight-badge')).toContainText(/Warning/i);

      // SampleVerificationModal opens as accessible Radix Dialog & closes on Escape
      await page.getByTestId('open-sample-verification-btn').click();
      await expect(page.getByTestId('sample-verification-modal')).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(page.getByTestId('sample-verification-modal')).toHaveCount(0);

      // WCAG 2.2 AA & >=24x24px target size checks in Dark mode
      await assertNoAxeViolations(page, '/product-templates/[id] Step 4 (dark)');
      await assertMinTargetSize(page);

      // Switch to Light mode: calibrator stage MUST stay neutral gray (#374151) + 0 Axe violations
      await page.getByTestId('theme-picker-trigger').click();
      await page.getByTestId('theme-mode-light').click();
      await page.keyboard.press('Escape');
      await expect(page.locator('html')).not.toHaveClass(/\bdark\b/);
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await page.waitForTimeout(300);

      await expect(stage).toHaveCSS('background-color', 'rgb(55, 65, 81)');
      await assertNoAxeViolations(page, '/product-templates/[id] Step 4 (light)');
    } finally {
      await page.request
        .delete(`/api/merchandising/product-templates/${tpl.id}`)
        .catch(() => null);
    }
  });
});
