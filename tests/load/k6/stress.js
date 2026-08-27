import http from 'k6/http';
import { check, group, sleep } from 'k6';

export const options = {
  scenarios: {
    stress: {
      executor: 'ramping-vus',
      startVUs: 5,
      stages: [
        { duration: '2m', target: 250 },
        { duration: '3m', target: 500 },
        { duration: '3m', target: 750 },
        { duration: '5m', target: 1000 },
        { duration: '2m', target: 0 },
      ],
      gracefulRampDown: '30s',
    },
  },
  thresholds: {
    http_req_duration: ['p(95)<700', 'p(99)<1500'],
    http_req_failed: ['rate<0.01'],
    checks: ['rate>0.99'],
  },
};

const BASE = __ENV.BASE_URL || 'http://localhost:3000';

export default function stressTest() {
  group('health-check', function () {
    const res = http.get(`${BASE}/api/status`);
    check(res, {
      'status is 200': (r) => r.status === 200,
      'returns ok': (r) => r.json().status === 'ok',
    });
  });

  group('product-feed', function () {
    const res = http.get(`${BASE}/api/products?page=1`);
    check(res, {
      'status is 200 or 304': (r) => r.status === 200 || r.status === 304,
      'has products payload': (r) => r.body && r.body.length > 0,
    });
  });

  group('homepage-hero', function () {
    const res = http.get(`${BASE}/api/hero`);
    check(res, {
      'status is 200': (r) => r.status === 200,
      'hero payload present': (r) => r.body && r.body.length > 0,
    });
  });

  sleep(1);
}
