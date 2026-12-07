import { expect, test } from '@playwright/test';

test('redirects unauthenticated / to /login and renders POD & Merchandising Control Plane after sign-in', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page).toHaveURL(/\/login\?next=%2F/);
  await expect(page.getByRole('heading', { name: 'Operator Sign In' })).toBeVisible();

  await page.getByLabel('Email').fill('operator@cilqe.local');
  await page.getByLabel('Password').fill('cilqe-operator-dev');
  await page.getByRole('button', { name: 'Sign In' }).click();

  await expect(page).toHaveURL(/\/$/);
  await expect(
    page.getByRole('heading', { name: 'POD & Merchandising Control Plane' }),
  ).toBeVisible();
  await expect(page.getByText('Product Templates').first()).toBeVisible();
  await expect(page.getByText('New Product Template')).toBeVisible();
  await expect(page.getByRole('link', { name: /Artwork Library/i }).first()).toBeVisible();
  await expect(page.getByRole('link', { name: /Offers & Bundles/i }).first()).toBeVisible();
});
