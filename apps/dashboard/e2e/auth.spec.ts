import { expect, test, type Page } from '@playwright/test';

async function signIn(page: Page, email: string, password: string) {
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign In' }).click();
}

test.describe('Dashboard Authentication, BFF Internal JWT & RBAC', () => {
  test('AC-01 & AC-09: redirects unauthenticated /admin/users and hides unconfigured OAuth buttons', async ({
    page,
  }) => {
    await page.goto('/admin/users');
    await expect(page).toHaveURL(/\/login\?next=%2Fadmin%2Fusers/);
    await expect(page.getByRole('heading', { name: 'Operator Sign In' })).toBeVisible();
    await expect(page.getByText('Operator Directory')).not.toBeVisible();
    await expect(page.getByText('Continue with Google')).not.toBeVisible();
    await expect(page.getByText('Continue with Slack')).not.toBeVisible();
  });

  test('AC-02, AC-04, AC-06: operator session cookie, BFF JWT forwarding, 403 on /admin/users, and sign-out', async ({
    page,
    context,
  }) => {
    await signIn(page, 'operator@cilqe.local', 'cilqe-operator-dev');
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByTestId('header-user-email')).toHaveText('operator@cilqe.local');
    await expect(page.getByTestId('header-user-roles')).toContainText('operator');
    await expect(page.getByRole('link', { name: 'Admin Users' })).not.toBeVisible();

    const cookies = await context.cookies();
    const sessionCookie = cookies.find((c) => c.name === 'cilqe_session');
    expect(sessionCookie).toBeDefined();
    expect(sessionCookie?.httpOnly).toBe(true);

    // BFF forwards short-lived EdDSA JWT to catalog-templates and creative-studio
    const getRes = await page.request.get('/api/catalog/providers/gelato/catalogs');
    expect(getRes.status()).toBe(200);

    const postRes = await page.request.post('/api/catalog/providers/gelato/prices', {
      data: {
        productUids: [
          'apparel_product_gca_t-shirt_gsc_longsleeve-crew_gcu_unisex_gqa_organic_gsi_xxs_gco_black_gpr_4-0_stanley-stella_sttu200',
        ],
        country: 'DE',
        currency: 'EUR',
      },
    });
    expect(postRes.status()).toBe(200);

    // Operator cannot access /admin/users
    await page.goto('/admin/users');
    await expect(page.getByRole('heading', { name: 'Admin Access Required' })).toBeVisible();
    await expect(page.getByText('Operator Directory')).not.toBeVisible();

    // Sign out clears session and restores login gate
    await page.getByRole('button', { name: 'Sign Out' }).click();
    await expect(page).toHaveURL(/\/login/);
    await page.goto('/');
    await expect(page).toHaveURL(/\/login\?next=%2F/);
  });

  test('AC-06: viewer can GET /api/creative/print-profiles (200) and receives 403 on live prices POST', async ({
    page,
  }) => {
    await signIn(page, 'viewer@cilqe.local', 'cilqe-viewer-dev');
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByTestId('header-user-roles')).toContainText('viewer');

    const getRes = await page.request.get('/api/creative/print-profiles');
    expect(getRes.status()).toBe(200);

    const postRes = await page.request.post('/api/catalog/providers/gelato/prices', {
      data: {
        productUids: ['sku-1'],
        country: 'DE',
        currency: 'EUR',
      },
    });
    expect(postRes.status()).toBe(403);
  });

  test('AC-03, AC-07, AC-08: admin provisions user, links slackUserId, and revokes active session immediately', async ({
    page,
    browser,
  }) => {
    const suffix = Date.now();
    const newEmail = `e2e-op-${suffix}@cilqe.local`;
    const newPassword = 'e2e-password-123';
    const slackId = `U_E2E_${suffix}`;

    await signIn(page, 'admin@cilqe.local', 'cilqe-admin-dev');
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole('link', { name: 'Admin Users' })).toBeVisible();

    await page.getByRole('link', { name: 'Admin Users' }).click();
    await expect(page).toHaveURL(/\/admin\/users/);
    await expect(page.getByRole('heading', { name: 'Operator Management' })).toBeVisible();

    await page.getByLabel('Email').fill(newEmail);
    await page.getByLabel('Display Name').fill('E2E Provisioned Op');
    await page.getByLabel('Password (min 8)').fill(newPassword);
    await page.getByLabel('Role', { exact: true }).selectOption('operator');
    await page.getByRole('button', { name: 'Create User' }).click();

    const row = page.getByTestId(`user-row-${newEmail}`);
    await expect(row).toBeVisible();

    await row.getByLabel(`Slack ID for ${newEmail}`).fill(slackId);
    await row.getByRole('button', { name: 'Save Slack' }).click();
    await expect(page.getByText('Slack user ID updated.')).toBeVisible();

    const userContext = await browser.newContext();
    const userPage = await userContext.newPage();
    await signIn(userPage, newEmail, newPassword);
    await expect(userPage).toHaveURL(/\/$/);
    await expect(userPage.getByTestId('header-user-email')).toHaveText(newEmail);

    await row.getByRole('button', { name: 'Revoke Sessions' }).click();
    await expect(page.getByText(/Revoked \d+ active session/)).toBeVisible();

    await userPage.goto('/');
    await expect(userPage).toHaveURL(/\/login\?next=%2F/);
    await userContext.close();
  });
});
