import http from 'k6/http';
import { check, sleep } from 'k6';

export let options = {
  vus: 10,
  duration: '30s',
};

const BASE = __ENV.BASE_URL || 'http://localhost:3000';
const ADMIN_HEALTH = __ENV.ADMIN_HEALTH_PATH || '/api/admin-health';
const ADMIN_AUTH_HEADER = __ENV.ADMIN_AUTH_HEADER || '';

export default function statusMetrics() {
  const statusRes = http.get(`${BASE}/api/status`);
  check(statusRes, { 'status 200': (r) => r.status === 200 });

  const metricsRes = http.get(`${BASE}/api/metrics`);
  check(metricsRes, { 'metrics 200': (r) => r.status === 200 });

  if (ADMIN_AUTH_HEADER) {
    const params = { headers: { Authorization: ADMIN_AUTH_HEADER } };
    const adminRes = http.get(`${BASE}${ADMIN_HEALTH}`, params);
    check(adminRes, { 'admin-health 200/503': (r) => r.status === 200 || r.status === 503 });
  }

  sleep(1);
}
