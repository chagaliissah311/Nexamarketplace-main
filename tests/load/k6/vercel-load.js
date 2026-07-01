import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  scenarios: {
    rampupload: {
      executor: 'ramping-arrival-rate',
      startRate: 50,
      timeUnit: '1s',
      preAllocatedVUs: 100,
      maxVUs: 300,
      stages: [
        { duration: '30s', target: 150 },
        { duration: '1m', target: 150 },
        { duration: '30s', target: 50 },
      ],
    },
  },
  thresholds: {
    http_req_duration: ['p(95)<1500'],
    http_req_failed: ['rate<0.05'],
    checks: ['rate>0.90'],
  },
};

const BASE = __ENV.BASE_URL || 'https://nexamarketplace-main.vercel.app';

export default function vercelLoad() {
  const statusRes = http.get(`${BASE}/api/status`);
  check(statusRes, {
    'status 200': (r) => r.status === 200,
    'returns ok': (r) => r.json().status === 'ok',
  });

  const homepageRes = http.get(`${BASE}`);
  check(homepageRes, {
    'homepage 200': (r) => r.status === 200,
  });

  sleep(1);
}
