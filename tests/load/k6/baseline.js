import http from 'k6/http';
import { check, sleep } from 'k6';
import { Rate } from 'k6/metrics';

const statusFailures = new Rate('status_failures');
const productFailures = new Rate('product_failures');
const RATE = Number(__ENV.RATE || 2);
const DURATION = __ENV.DURATION || '30s';

// Identify this traffic explicitly and avoid hosting-provider bot challenges
// that target k6's default user agent before requests reach the application.
const requestHeaders = {
  'User-Agent': __ENV.USER_AGENT || 'NexaAfriqa-Authorized-Load-Test/1.0',
  Accept: 'application/json',
};
if (__ENV.VERCEL_AUTOMATION_BYPASS_SECRET) {
  requestHeaders['x-vercel-protection-bypass'] = __ENV.VERCEL_AUTOMATION_BYPASS_SECRET;
}

export const options = {
  scenarios: {
    baseline: {
      executor: 'constant-arrival-rate',
      rate: RATE,
      timeUnit: '1s',
      duration: DURATION,
      preAllocatedVUs: 10,
      maxVUs: 10,
    },
  },
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<500'],
    status_failures: ['rate<0.01'],
    product_failures: ['rate<0.01'],
  },
};

const BASE = __ENV.BASE_URL || 'http://localhost:3000';

export default function baseline() {
  try {
    const res = http.get(`${BASE}/api/status`, {
      headers: requestHeaders,
      tags: { endpoint: 'status' },
    });
    const isJson = (res.headers['Content-Type'] || '').toLowerCase().includes('application/json');
    let body = null;
    if (isJson) {
      try { body = res.json(); } catch (error) { body = null; }
    }
    const statusOk = check(res, {
      'status endpoint is 200': (r) => r.status === 200,
      'status response is JSON': () => isJson,
      'status response has ok': () => body && body.status === 'ok',
    });
    statusFailures.add(!statusOk);

    // Read-only database-backed endpoint; this does not create marketplace data.
    const products = http.get(`${BASE}/api/products`, {
      headers: requestHeaders,
      tags: { endpoint: 'products' },
    });
    const productsOk = check(products, {
      'products endpoint is successful': (r) => r.status === 200 || r.status === 304,
      'products response is JSON': (r) => (r.headers['Content-Type'] || '').toLowerCase().includes('application/json'),
    });
    productFailures.add(!productsOk);
  } finally {
    // Preserve pacing even if a response is malformed or an assertion throws.
    sleep(1);
  }
}
