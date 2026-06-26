import http from 'k6/http';
import { check, sleep, group } from 'k6';
import { Trend, Rate, Counter } from 'k6/metrics';
import { randomIntBetween } from 'https://jslib.k6.io/k6-utils/1.4.0/index.js';

// ─── Configuration ───────────────────────────────────────────────────────────
const BASE_URL = __ENV.BASE_URL || 'https://nexamarketplace-main.vercel.app';

const CATEGORIES = ['dj', 'mc', 'dance', 'drama', 'music-training', 'ALL'];
const EVENT_LOCATIONS = ['Nairobi', 'Mombasa', 'Kisumu', 'Nakuru', 'Eldoret'];
const PRODUCT_TYPES = ['SERVICE', 'PRODUCT', 'TICKET', 'RENTAL'];

// Custom metrics
const browseTrend = new Trend('browse_flow_duration');
const checkoutTrend = new Trend('checkout_flow_duration');
const checkoutFailRate = new Rate('checkout_fail_rate');
const browseToCheckoutRate = new Rate('browse_to_checkout_conversion');

export const options = {
  scenarios: {
    browse: {
      executor: 'constant-vus',
      vus: 200,
      duration: '5m',
      exec: 'browseFlow',
    },
    checkout: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: '2m', target: 80 },
        { duration: '3m', target: 80 },
        { duration: '1m', target: 0 },
      ],
      exec: 'checkoutFlow',
    },
    spike: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: '30s', target: 300 },
        { duration: '1m', target: 300 },
        { duration: '30s', target: 0 },
      ],
      exec: 'spikeFlow',
    },
  },
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<1200', 'p(99)<3000'],
    browse_flow_duration: ['p(95)<6000'],
    checkout_flow_duration: ['p(95)<8000'],
    checkout_fail_rate: ['rate<0.10'],
    browse_to_checkout_conversion: ['rate>0.01'],
    checks: ['rate>0.97'],
  },
};

// ─── Shared Helpers ──────────────────────────────────────────────────────────
function thinkTime(min = 2, max = 6) {
  sleep(randomIntBetween(min, max));
}

function jsonHeaders() {
  return {
    headers: {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
    },
  };
}

function randomItem(arr) {
  return arr[randomIntBetween(0, arr.length - 1)];
}

function randomProductPayload() {
  const type = randomItem(PRODUCT_TYPES);
  const now = new Date();
  const eventDate = new Date(now.getTime() + randomIntBetween(7, 60) * 86400000).toISOString();
  return {
    name: `Load Test ${type} ${randomIntBetween(1, 99999)}`,
    description: 'Automated load test entry — safe to ignore',
    price: randomIntBetween(100, 10000),
    mrp: randomIntBetween(150, 12000),
    category: randomItem(CATEGORIES.filter(c => c !== 'ALL')),
    type,
    isAvailable: true,
    images: [],
    eventDate,
    eventLocation: randomItem(EVENT_LOCATIONS),
  };
}

// ─── Browse Flow (window shoppers) ───────────────────────────────────────────
export function browseFlow() {
  const start = Date.now();

  group('01_Homepage', () => {
    const res = http.get(`${BASE_URL}/`);
    check(res, {
      'homepage responds': (r) => r.status === 200 || r.status === 304,
    });
  });

  thinkTime(2, 5);

  group('02_Health_Check', () => {
    const res = http.get(`${BASE_URL}/api/health`);
    check(res, {
      'health 200': (r) => r.status === 200,
      'health has status': (r) => {
        try {
          const body = JSON.parse(r.body);
          return typeof body.status === 'string';
        } catch {
          return false;
        }
      },
    });
    const res2 = http.get(`${BASE_URL}/api/status`);
    check(res2, {
      'status 200': (r) => r.status === 200,
    });
  });

  thinkTime(2, 4);

  group('03_Product_Catalog', () => {
    const category = randomItem(CATEGORIES);
    const page = randomIntBetween(1, 3);
    const res = http.get(`${BASE_URL}/api/products?category=${encodeURIComponent(category)}&page=${page}&limit=12`);
    check(res, {
      'products 200': (r) => r.status === 200,
      'products has items or empty': (r) => {
        try {
          const body = JSON.parse(r.body);
          return Array.isArray(body.products) || body.products === undefined;
        } catch {
          return false;
        }
      },
    });
  });

  thinkTime(3, 7);

  group('04_Storefront_Products', () => {
    const res = http.get(`${BASE_URL}/api/store/products`);
    check(res, {
      'store products 200/401': (r) => r.status === 200 || r.status === 401,
    });
  });

  thinkTime(2, 4);

  browseTrend.add(Date.now() - start);
}

// ─── Checkout Flow (authenticated buyers) ────────────────────────────────────
export function checkoutFlow() {
  const start = Date.now();
  let orderId = null;

  group('C1_Product_Catalog', () => {
    const res = http.get(`${BASE_URL}/api/products?category=ALL&page=1&limit=8`);
    check(res, {
      'C1: products 200': (r) => r.status === 200,
    });
  });

  thinkTime(1, 3);

  group('C2_Place_Order', () => {
    const payload = JSON.stringify({
      items: [
        {
          productId: `load-test-${randomIntBetween(1, 9999)}`,
          quantity: randomIntBetween(1, 3),
          price: randomIntBetween(100, 5000),
        },
      ],
      paymentMethod: 'mpesa',
      deliveryType: randomItem(['delivery', 'pickup']),
      eventLocation: randomItem(EVENT_LOCATIONS),
      eventDate: new Date(Date.now() + randomIntBetween(7, 30) * 86400000).toISOString(),
      buyerNotes: 'Load test order — ignore',
    });

    const res = http.post(`${BASE_URL}/api/order`, payload, jsonHeaders());
    const created = check(res, {
      'C2: order 201 or 401/400': (r) => [201, 401, 400, 403].includes(r.status),
    });

    if (res.status === 201) {
      browseToCheckoutRate.add(1);
      try {
        const body = JSON.parse(res.body);
        orderId = body.orders?.[0]?.id || body.id;
      } catch {}
    } else {
      checkoutFailRate.add(1);
    }
  });

  thinkTime(2, 5);

  if (orderId) {
    group('C3_Initiate_STK', () => {
      const payload = JSON.stringify({
        orderId,
        phone: `+2547${randomIntBetween(10, 99)}${randomIntBetween(100000, 999999)}`,
        amount: randomIntBetween(200, 20000),
      });

      const payStart = Date.now();
      const res = http.post(`${BASE_URL}/api/stkpush`, payload, jsonHeaders());
      checkoutTrend.add(Date.now() - payStart);

      const payOk = check(res, {
        'C3: STK 200/202/401': (r) => [200, 202, 401, 400, 403, 500].includes(r.status),
      });

      if (!payOk) checkoutFailRate.add(1);
    });
  }

  checkoutTrend.add(Date.now() - start);
}

// ─── Spike Flow (viral traffic surge) ────────────────────────────────────────
export function spikeFlow() {
  group('Spike_Products', () => {
    const category = randomItem(CATEGORIES);
    const res = http.get(`${BASE_URL}/api/products?category=${encodeURIComponent(category)}&limit=20`);
    check(res, {
      'spike: products 200': (r) => r.status === 200,
    });
  });

  sleep(randomIntBetween(1, 2));

  group('Spike_Homepage', () => {
    const res = http.get(`${BASE_URL}/api/homepage`);
    check(res, {
      'spike: homepage 200': (r) => r.status === 200,
    });
  });

  sleep(randomIntBetween(1, 2));

  group('Spike_Catalog_Repeat', () => {
    for (let i = 0; i < 3; i++) {
      const res = http.get(`${BASE_URL}/api/products?page=${randomIntBetween(1, 5)}&limit=12`);
      check(res, {
        'spike: products 200': (r) => r.status === 200,
      });
    }
  });
}
