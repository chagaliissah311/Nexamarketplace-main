import { test, expect } from '@playwright/test';

test('order payments remain unavailable', async ({ request }) => {
  const response = await request.post('/api/orders/old-order/pay', { data: {} });
  expect(response.status()).toBe(503);
  await expect(response.json()).resolves.toMatchObject({ code: 'PAYMENT_PROVIDER_DISABLED' });
});
