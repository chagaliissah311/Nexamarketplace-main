import http from 'k6/http';
import { check, group, sleep } from 'k6';

export const options = {
  scenarios: {
    steady: {
      executor: 'constant-vus',
      vus: 1000,
      duration: '3m',
    },
  },
  thresholds: {
    http_req_duration: ['p(95)<800'],
    http_req_failed: ['rate<0.03'],
    checks: ['rate>0.98'],
  },
};

const BASE = __ENV.BASE_URL || 'http://app:3000';

export default function vercelLoad() {
  group('health-check', function () {
    const res = http.get(`${BASE}/api/health`);
    check(res, {
      'status is 200': (r) => r.status === 200,
      'returns ok': (r) => {
        try {
          const body = r.json();
          return body.status === 'healthy' || body.status === 'degraded' || body.status === 'Database connected successfully';
        } catch (e) {
          return false;
        }
      },
    });
  });

  group('products', function () {
    const res = http.get(`${BASE}/api/products`);
    check(res, {
      'products 200 or 304': (r) => r.status === 200 || r.status === 304,
    });
  });

  sleep(1);
}
