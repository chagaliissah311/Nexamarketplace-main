import { test, expect } from '@playwright/test';

test('customer can browse a store and open one of its products', async ({ page, request }) => {
  test.setTimeout(120_000);

  const storesResponse = await request.get('/api/stores');
  expect(storesResponse.ok()).toBeTruthy();
  const { stores = [] } = await storesResponse.json();
  let selectedStore = null;

  for (const store of stores) {
    const productsResponse = await request.get(`/api/stores/${encodeURIComponent(store.id)}/products?limit=1`);
    if (!productsResponse.ok()) continue;
    const { products = [] } = await productsResponse.json();
    if (products.length) {
      selectedStore = store;
      break;
    }
  }

  expect(selectedStore, 'At least one approved store should contain an available product').toBeTruthy();
  await page.goto('/stores', { waitUntil: 'domcontentloaded' });
  const storeCard = page.locator(`[data-testid="store-card"][href="/stores/${selectedStore.id}#products"]`);
  await expect(storeCard).toBeVisible();
  await Promise.all([
    page.waitForURL(new RegExp(`/stores/${selectedStore.id}(?:#products)?$`), { waitUntil: 'commit', timeout: 60_000 }),
    storeCard.click({ noWaitAfter: true }),
  ]);
  await expect(page.getByRole('heading', { name: /products from this store/i })).toBeVisible();
  const productCard = page.getByTestId('product-card').first();
  await expect(productCard).toBeVisible();
  await productCard.click({ noWaitAfter: true });
  await expect(page.getByTestId('add-to-cart')).toBeVisible();
});

test('rental properties stay out of general search', async ({ page }) => {
  await page.goto('/search', { waitUntil: 'domcontentloaded' });

  await expect(page.getByText('KENYAN RENTAL HOUSES', { exact: true })).toHaveCount(0);
  await page.goto('/rentals', { waitUntil: 'domcontentloaded' });
  await expect(page).toHaveURL(/\/rentals(?:[/?#]|$)/);

  const response = await page.request.get('/api/products?category=KENYAN_RENTAL_HOUSES');
  expect(response.ok()).toBeTruthy();
  const data = await response.json();
  expect(data.products || []).toEqual([]);
});

test('public catalog products expose their public reviews', async ({ request }) => {
  const productsResponse = await request.get('/api/products?available=true');
  expect(productsResponse.ok()).toBeTruthy();
  const { products = [] } = await productsResponse.json();
  expect(products.length, 'The public catalog needs at least one product').toBeGreaterThan(0);

  const reviewsResponse = await request.get(`/api/reviews?productId=${encodeURIComponent(products[0].id)}`);
  expect(reviewsResponse.ok()).toBeTruthy();
  const payload = await reviewsResponse.json();
  expect(Array.isArray(payload.reviews)).toBe(true);
  expect(payload.stats).toEqual(expect.objectContaining({
    average: expect.any(Number),
    count: expect.any(Number),
  }));
});
