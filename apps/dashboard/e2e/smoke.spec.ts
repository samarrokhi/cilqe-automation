import { expect, test } from '@playwright/test';

test('renders POD & Merchandising Control Plane shell', async ({ page }) => {
  await page.goto('/');
  await expect(
    page.getByRole('heading', { name: 'POD & Merchandising Control Plane' }),
  ).toBeVisible();
  await expect(page.getByText('Classic 11oz White Ceramic Mug')).toBeVisible();
});
