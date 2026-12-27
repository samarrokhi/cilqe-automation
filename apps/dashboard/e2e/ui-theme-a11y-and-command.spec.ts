import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

async function signInAsOperator(page: Page) {
  await page.goto('/login');
  await page.getByLabel('Email').fill('operator@cilqe.local');
  await page.getByLabel('Password').fill('cilqe-operator-dev');
  await page.getByRole('button', { name: 'Sign In' }).click();
  await expect(page).toHaveURL(/\/$/);
}

async function assertMinTargetSize(page: Page) {
  const smallTargets = await page.evaluate(() => {
    const els = Array.from(
      document.querySelectorAll('button:not([disabled]), a[href], input[type="range"]'),
    );
    const bad: Array<{ text: string; width: number; height: number }> = [];
    for (const el of els) {
      const style = window.getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden') continue;
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) continue;
      if (rect.width < 24 || rect.height < 24) {
        bad.push({
          text: (el.textContent ?? el.getAttribute('aria-label') ?? el.tagName).trim().slice(0, 40),
          width: Math.round(rect.width),
          height: Math.round(rect.height),
        });
      }
    }
    return bad;
  });
  expect(smallTargets, `Interactive targets < 24x24px: ${JSON.stringify(smallTargets)}`).toEqual(
    [],
  );
}

async function assertNoAxeViolations(page: Page, contextLabel: string) {
  const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  expect(
    results.violations,
    `Axe violations on ${contextLabel}: ${JSON.stringify(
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

test.describe('Live Theme Picker, Command Palette & WCAG 2.2 AA (Platform Spec 0002)', () => {
  test('persists preset, mode, and density across reload and navigates via Cmd/Ctrl+K', async ({
    page,
  }) => {
    await signInAsOperator(page);

    // Default theme on fresh profile
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'cilqe-emerald');
    await expect(page.locator('html')).toHaveAttribute('data-density', 'compact');
    await expect(page.locator('html')).toHaveClass(/\bdark\b/);

    // Switch via Live Theme Picker
    await page.getByTestId('theme-picker-trigger').click();
    await page.getByTestId('theme-preset-studio-graphite').click();
    await page.getByTestId('theme-mode-light').click();
    await page.getByTestId('theme-density-comfortable').click();

    await expect(page.locator('html')).toHaveAttribute('data-theme', 'studio-graphite');
    await expect(page.locator('html')).toHaveAttribute('data-density', 'comfortable');
    await expect(page.locator('html')).not.toHaveClass(/\bdark\b/);

    // Reload and confirm zero-FOUC persistence
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'studio-graphite');
    await expect(page.locator('html')).toHaveAttribute('data-density', 'comfortable');
    await expect(page.locator('html')).not.toHaveClass(/\bdark\b/);

    // Command Palette opens with Ctrl+K / Cmd+K and updates theme + navigates to /reviews
    await page.keyboard.press('ControlOrMeta+k');
    const search = page.getByPlaceholder('Type a command or search routes...');
    await expect(search).toBeVisible();
    await search.fill('Preset: Cobalt Ops');
    await page.getByRole('option', { name: /Preset: Cobalt Ops/i }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'cobalt-ops');
    await expect(page.getByRole('dialog')).toHaveCount(0);

    await page.getByTestId('command-palette-trigger').click();
    await expect(search).toBeVisible();
    await search.fill('Reviews');
    await page.getByRole('option', { name: /^Reviews/i }).click();
    await expect(page).toHaveURL(/\/reviews$/);
  });

  test('passes WCAG 2.2 AA and 24x24px target size checks on /login, /, and /reviews in Dark & Light modes', async ({
    page,
  }) => {
    // 1. /login (dark default)
    await page.goto('/login');
    await expect(page.getByRole('heading', { name: 'Operator Sign In' })).toBeVisible();
    await assertNoAxeViolations(page, '/login (dark)');
    await assertMinTargetSize(page);

    // Sign in and check / in Dark & Light modes
    await page.getByLabel('Email').fill('operator@cilqe.local');
    await page.getByLabel('Password').fill('cilqe-operator-dev');
    await page.getByRole('button', { name: 'Sign In' }).click();
    await expect(page).toHaveURL(/\/$/);

    await assertNoAxeViolations(page, '/ (dark cilqe-emerald)');
    await assertMinTargetSize(page);

    await page.getByTestId('theme-picker-trigger').click();
    await page.getByTestId('theme-mode-light').click();
    await page.keyboard.press('Escape');
    await expect(page.locator('html')).not.toHaveClass(/\bdark\b/);
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await page.waitForTimeout(300);
    await assertNoAxeViolations(page, '/ (light cilqe-emerald)');

    // Navigate to /reviews in Light mode, then Dark mode
    await page.goto('/reviews');
    await expect(
      page.getByRole('heading', { name: /Reviews & Shopify Publish Queue/i }),
    ).toBeVisible();
    await assertNoAxeViolations(page, '/reviews (light cilqe-emerald)');
    await assertMinTargetSize(page);

    await page.getByTestId('theme-picker-trigger').click();
    await page.getByTestId('theme-mode-dark').click();
    await page.keyboard.press('Escape');
    await expect(page.locator('html')).toHaveClass(/\bdark\b/);
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await page.waitForTimeout(300);
    await assertNoAxeViolations(page, '/reviews (dark cilqe-emerald)');
  });
});
