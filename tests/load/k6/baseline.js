import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  vus: 10,
  duration: '30s',
  thresholds: {
    http_req_duration: ['p(95)<500'],
  },
};

const BASE = __ENV.BASE_URL || 'http://localhost:3000';

export default function baseline() {
  const res = http.get(`${BASE}/api/status`);
  check(res, {
    'status is 200': (r) => r.status === 200,
    'response has ok': (r) => r.json().status === 'ok',
  });

  // sample heavier endpoint to exercise product listing
  const products = http.get(`${BASE}/api/products`);
  check(products, {
    'products 200 or 304': (r) => r.status === 200 || r.status === 304,
  });

  sleep(1);
}
