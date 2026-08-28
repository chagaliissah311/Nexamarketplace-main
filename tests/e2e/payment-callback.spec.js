import { test, expect } from '@playwright/test';

test('Pesapal callback rejects a request without a tracking ID', async ({ request }) => {
  const response = await request.post('/api/pesapal/callback', { data: {} });
  expect(response.status()).toBe(400);
  await expect(response.json()).resolves.toMatchObject({ error: 'OrderTrackingId is required' });
});
