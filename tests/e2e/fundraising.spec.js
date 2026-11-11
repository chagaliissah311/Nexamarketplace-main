import { expect, test } from '@playwright/test';
import fs from 'node:fs';

const baseURL = process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:3000';
const campaignSlug = process.env.PLAYWRIGHT_FUNDRAISING_CAMPAIGN_SLUG;
const donorState = process.env.PLAYWRIGHT_FUNDRAISING_DONOR_STATE;
const ownerState = process.env.PLAYWRIGHT_FUNDRAISING_OWNER_STATE;
const adminState = process.env.PLAYWRIGHT_FUNDRAISING_ADMIN_STATE;
const allowDbWrites = process.env.PLAYWRIGHT_ALLOW_DB_WRITES === '1';

function hasState(path) {
  return Boolean(path && fs.existsSync(path));
}

async function contextFor(browser, storageState) {
  return browser.newContext({ baseURL, storageState, viewport: { width: 1365, height: 900 } });
}

test('browse fundraising discovery and its empty state or campaigns', async ({ page }) => {
  await page.goto('/fundraising');
  await expect(page.getByRole('heading', { name: 'Find a cause worth showing up for.' })).toBeVisible();
  const swButton = page.getByRole('button', { name: 'SW', exact: true });
  await swButton.focus();
  await page.keyboard.press('Space');
  await expect(page.getByRole('heading', { name: 'Gundua sababu inayostahili msaada wako.' })).toBeVisible();
  const darkButton = page.getByRole('button', { name: 'Hali ya giza' });
  await darkButton.focus();
  await page.keyboard.press('Space');
  await expect(page.locator('.fundraising-theme')).toHaveAttribute('data-theme', 'dark');
  const lightButton = page.getByRole('button', { name: 'Hali ya mwanga' });
  await lightButton.focus();
  await page.keyboard.press('Space');
  const enButton = page.getByRole('button', { name: 'EN', exact: true });
  await enButton.focus();
  await page.keyboard.press('Space');
  await expect(page.getByRole('heading', { name: 'Find a cause worth showing up for.' })).toBeVisible();
  const cards = page.locator('article a[href^="/fundraising/"]');
  if (await cards.count()) await expect(cards.first()).toBeVisible();
  else await expect(page.getByText('No fundraisers found', { exact: true })).toBeVisible();
});

test('browse an active campaign and switch its language', async ({ browser }) => {
  test.skip(!campaignSlug, 'Set PLAYWRIGHT_FUNDRAISING_CAMPAIGN_SLUG to an existing active campaign.');
  const context = await contextFor(browser);
  const page = await context.newPage();
  try {
    await page.goto(`/fundraising/${encodeURIComponent(campaignSlug)}`);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Share on WhatsApp' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Campaign updates' })).toBeVisible();
    await page.getByRole('button', { name: 'SW' }).click();
    await expect(page.getByRole('heading', { name: 'Taarifa za kampeni' })).toBeVisible();
    await page.getByRole('button', { name: 'EN' }).click();
    await expect(page.getByRole('heading', { name: 'Campaign updates' })).toBeVisible();
  } finally {
    await context.close();
  }
});

test('complete a donor checkout with payment API and status mocked', async ({ browser }) => {
  test.skip(!campaignSlug || !hasState(donorState), 'Set an active campaign slug and PLAYWRIGHT_FUNDRAISING_DONOR_STATE.');
  const context = await contextFor(browser, donorState);
  const page = await context.newPage();
  await context.route('**/api/payment-providers', async (route) => {
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ providers: ['NEXAPAY', 'PAYHERO'] }) });
  });
  await context.route('**/api/fundraising/donations', async (route) => {
    if (route.request().method() !== 'POST') return route.continue();
    await route.fulfill({ status: 202, contentType: 'application/json', body: JSON.stringify({ donationId: 'e2e-donation-confirmed', status: 'pending' }) });
  });
  await context.route('**/api/fundraising/donations/e2e-donation-confirmed', async (route) => {
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ donationId: 'e2e-donation-confirmed', status: 'confirmed', paymentProvider: 'mpesa' }) });
  });
  try {
    await page.goto(`/fundraising/${encodeURIComponent(campaignSlug)}#donate`);
    const form = page.getByTestId('campaign-donation-form');
    await form.getByLabel('Custom amount').fill('100');
    await form.getByLabel(/Kenyan phone number/).fill('0712345678');
    await form.getByRole('button', { name: 'Send Nexus Pay (M-Pesa) prompt' }).click();
    await expect(form.getByRole('heading', { name: 'Your donation is confirmed' })).toBeVisible();
  } finally {
    await context.close();
  }
});

test('owner creates a campaign and admin approves it', async ({ browser }) => {
  test.skip(!allowDbWrites || !hasState(ownerState) || !hasState(adminState), 'Set PLAYWRIGHT_ALLOW_DB_WRITES=1 and owner/admin storage-state files to run database-backed approval.');
  test.setTimeout(120_000);
  const ownerContext = await contextFor(browser, ownerState);
  const ownerPage = await ownerContext.newPage();
  const title = `Browser test cause ${Date.now()}`;
  let slug = '';
  try {
    await ownerPage.goto('/fundraising/create');
    const category = ownerPage.locator('#campaign-category');
    if (await category.locator('option').count() < 2) test.skip(true, 'At least one fundraising category is required.');
    await ownerPage.getByLabel('Campaign title').fill(title);
    await ownerPage.getByLabel('Short summary').fill('A browser-test summary for a temporary community campaign.');
    await category.selectOption({ index: 1 });
    await ownerPage.getByLabel('Goal amount (KES)').fill('1000');
    await ownerPage.getByLabel('Campaign deadline').fill('2030-01-01T12:00');
    await ownerPage.getByRole('button', { name: 'Continue' }).click();
    await ownerPage.getByLabel('Story', { exact: true }).fill('This temporary fundraiser exists only to verify owner submission and admin campaign approval in the browser test.');
    await ownerPage.getByRole('button', { name: 'Continue' }).click();
    await ownerPage.getByRole('button', { name: 'Create draft campaign' }).click();
    await expect(ownerPage.getByRole('heading', { name: title })).toBeVisible();

    await ownerPage.goto('/fundraising/manage');
    const ownerCard = ownerPage.locator('article').filter({ hasText: title });
    const campaignHref = await ownerCard.getByRole('link', { name: 'View public campaign' }).getAttribute('href');
    slug = campaignHref?.split('/').pop() || '';
    expect(slug).toBeTruthy();
    await ownerCard.getByRole('button', { name: 'Submit campaign' }).click();
    await expect(ownerCard.getByText('pending review')).toBeVisible();

    const adminContext = await contextFor(browser, adminState);
    const adminPage = await adminContext.newPage();
    try {
      await adminPage.goto('/fundraising-admin');
      const pendingCard = adminPage.locator('article').filter({ hasText: title });
      await expect(pendingCard).toBeVisible();
      await pendingCard.getByRole('button', { name: 'Approve' }).click();
      await expect(pendingCard).toHaveCount(0);
    } finally {
      await adminContext.close();
    }
  } finally {
    if (slug) await ownerContext.request.patch('/api/fundraising/creator', { data: { slug, status: 'cancelled', reason: 'Temporary Playwright test campaign cleanup.' } }).catch(() => {});
    await ownerContext.close();
  }
});