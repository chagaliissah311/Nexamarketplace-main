import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  vus: 50,
  duration: '1m',
  thresholds: {
    http_req_duration: ['p(95)<500'],
  },
};

function baseline() {
  const res = http.get(__ENV.BASE_URL || 'http://localhost:3000/');
  check(res, { 'status was 200': (r) => r.status === 200 });
  sleep(1);
}

export default baseline;
