import http from 'k6/http';
import { check, group, sleep } from 'k6';

export const options = {
  scenarios: {
    steady: {
      executor: 'constant-vus',
      vus: 400,
      duration: '5m',
    },
  },
  thresholds: {
    http_req_duration: ['p(95)<800'],
    http_req_failed: ['rate<0.03'],
    checks: ['rate>0.98'],
  },
};

const BASE = __ENV.BASE_URL || 'http://app:3000';

export default function dockerLoad() {
  group('health-check', function () {
    const res = http.get(`${BASE}/api/status`);
    check(res, {
      'status is 200': (r) => r.status === 200,
      'returns ok': (r) => r.json().status === 'ok',
    });
  });

  group('admin-health', function () {
    const res = http.get(`${BASE}/api/admin-health`);
    check(res, {
      'status is 200': (r) => r.status === 200,
      'admin-health contains db': (r) => r.json().db != null,
    });
  });

  sleep(1);
}
