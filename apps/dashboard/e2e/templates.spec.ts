import { expect, test } from '@playwright/test';

test.describe('Gelato Template Ingestion, Activation & Revision Timeline UI (AC-10, AC-12)', () => {
  test('operator ingests templates with partial failure, edits placement margins, activates, and inspects revision timeline', async ({
    page,
  }) => {
    await page.goto('/login');
    await page.getByLabel('Email').fill('operator@cilqe.local');
    await page.getByLabel('Password').fill('cilqe-operator-dev');
    await page.getByRole('button', { name: 'Sign In' }).click();
    await expect(page).toHaveURL(/\/$/);

    await page.getByRole('link', { name: 'Blank Templates', exact: true }).click();
    await expect(page).toHaveURL(/\/templates/);
    await expect(page.getByRole('heading', { name: 'Blank POD Templates' })).toBeVisible();

    await page
      .getByLabel('Template IDs (comma or space separated)')
      .fill('gelato-tpl-mug-11oz, gelato-tpl-missing-404');
    await page.getByRole('button', { name: 'Ingest Templates' }).click();

    await expect(page.getByTestId('ingestion-run-panel')).toBeVisible();
    await expect(page.getByTestId('ingestion-run-status')).toHaveText('PARTIAL_SUCCESS');
    await expect(page.getByTestId('run-item-gelato-tpl-missing-404')).toContainText('FAILED');

    const mugCard = page.getByTestId('template-card-gelato-tpl-mug-11oz');
    await expect(mugCard).toBeVisible();
    await mugCard.click();

    await expect(page).toHaveURL(/\/templates\/.+/);
    await expect(page.getByText('blanks/gelato/gelato-tpl-mug-11oz/')).toBeVisible();
    await expect(page.getByText('ImageFront')).toBeVisible();

    await page.getByLabel('Bleed Margin (px)').fill('36');
    await page.getByLabel('Safe Margin (px)').fill('75');
    await page.getByLabel('Status').selectOption('ACTIVE');
    await page.getByRole('button', { name: 'Save Changes' }).click();

    await expect(page.getByTestId('template-status')).toHaveText('ACTIVE');
    await expect(page.getByTestId('revision-timeline')).toBeVisible();
    await expect(page.getByTestId('revision-v1')).toContainText('INGESTION');
    const currentVersionText = await page.getByTestId('template-version').textContent();
    expect(currentVersionText).toMatch(/^v\d+$/);
  });

  test('viewer sees templates read-only without ingestion mutation controls', async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel('Email').fill('viewer@cilqe.local');
    await page.getByLabel('Password').fill('cilqe-viewer-dev');
    await page.getByRole('button', { name: 'Sign In' }).click();
    await expect(page).toHaveURL(/\/$/);

    await page.getByRole('link', { name: 'Blank Templates', exact: true }).click();
    await expect(page).toHaveURL(/\/templates/);
    await expect(page.getByRole('button', { name: 'Ingest Templates' })).not.toBeVisible();
  });
});
