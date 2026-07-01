const BASE_URL = process.env.BASE_URL || 'http://localhost:3000';
const routes = [
  '/api/status',
  '/api/health',
  '/api/hero',
  '/api/homepage',
  '/api/products',
  '/api/product/bulk',
  '/api/product/retrieve',
  '/api/notifications',
  '/api/notifications/list',
  '/api/notifications/stream',
  '/api/order',
  '/api/order/1/invoice',
  '/api/rating',
  '/api/rentals',
  '/api/rentals/bookings',
  '/api/reviews',
  '/api/newsletter',
  '/api/metrics',
  '/api/admin-health',
  '/api/admin',
  '/api/admin/disputes',
  '/api/admin/newsletter',
  '/api/admin/orders',
  '/api/admin/payouts',
  '/api/admin/products',
  '/api/admin/setup',
  '/api/admin/store',
  '/api/admin/store/dashboard',
  '/api/admin/stores',
  '/api/disputes',
  '/api/favorites',
  '/api/messages',
  '/api/messages/123',
  '/api/mpesa-callback',
  '/api/order',
  '/api/rating',
  '/api/reviews',
  '/api/sentry-example-api',
  '/api/stkpush',
  '/api/store',
  '/api/store/availability',
  '/api/store/create',
  '/api/store/orders',
  '/api/store/product',
  '/api/store/products',
  '/api/store/profile',
  '/api/store/rentals',
  '/api/store/rentals/book',
  '/api/user/orders',
  '/api/user/purchase',
  '/api/user/saved-searches',
  '/api/webhooks',
  '/api/webhooks/clerk',
  '/api/withdrawals',
  '/api/test-admin',
];

const expectedStatuses = {
  '/api/sentry-example-api': [500, 501, 502, 503, 504],
  '/api/test-admin': [200, 401, 403],
};

async function testRoute(path) {
  const url = `${BASE_URL}${path}`;
  try {
    const res = await fetch(url, { method: 'GET' });
    return { path, status: res.status, ok: res.ok, url };
  } catch (error) {
    return { path, status: null, ok: false, error: String(error), url };
  }
}

function isSuccessfulResponse(result) {
  if (result.status === null) return false;
  if (result.status === 404) return false;
  if (result.status >= 500) {
    const allowed = expectedStatuses[result.path] || [];
    return allowed.includes(result.status);
  }
  return result.status < 500 && result.status !== 404;
}

(async () => {
  console.log(`Testing ${routes.length} API routes against ${BASE_URL}`);
  const results = [];
  for (const route of routes) {
    const result = await testRoute(route);
    console.log(`${result.status || 'ERR'} ${route}${result.error ? ` - ${result.error}` : ''}`);
    results.push(result);
    await new Promise((resolve) => setTimeout(resolve, 200));
  }

  const failed = results.filter((r) => !isSuccessfulResponse(r));
  console.log(`\nSummary:`);
  console.log(`  Total tested: ${results.length}`);
  console.log(`  Passed: ${results.length - failed.length}`);
  console.log(`  Failed: ${failed.length}`);
  if (failed.length > 0) {
    failed.forEach((r) => {
      console.log(`  - ${r.path}: ${r.status || 'ERROR'}${r.error ? ` (${r.error})` : ''}`);
    });
    process.exitCode = 1;
  }
})();
