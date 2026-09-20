import { createHash, timingSafeEqual } from 'node:crypto';

// TEMPORARY JMeter support. Disabled by default; never trust a body userId alone.
export function getPaymentTestUser(request, requestedUserId, env = process.env, now = Date.now()) {
  if (env.PAYMENT_TEST_AUTH_ENABLED !== 'true') return null;
  const expiresAt = Date.parse(env.PAYMENT_TEST_AUTH_EXPIRES_AT || '');
  if (!Number.isFinite(expiresAt) || expiresAt <= now || expiresAt > now + 24 * 60 * 60 * 1000) return null;

  const path = new URL(request.url).pathname;
  const mpesaPaths = ['/api/stkpush', '/api/contributor/mpesa/checkout', '/api/order'];
  const pesapalPaths = ['/api/pesapal/checkout', '/api/pesapal/vote/checkout', '/api/pesapal/contribution/checkout'];
  const environment = mpesaPaths.includes(path)
    ? env.MPESA_ENVIRONMENT
    : pesapalPaths.includes(path) || /^\/api\/orders\/[^/]+\/pay$/.test(path)
      ? env.PESAPAL_ENVIRONMENT
      : null;
  // PayHero has no verified sandbox switch here, so its Clerk checks remain required.
  if (environment?.trim().toLowerCase() !== 'sandbox') return null;
  if (!env.PAYMENT_TEST_USER_ID || requestedUserId !== env.PAYMENT_TEST_USER_ID) return null;

  const expected = env.PAYMENT_TEST_AUTH_TOKEN;
  const supplied = request.headers.get('x-payment-test-token');
  if (!expected || expected.length < 32 || !supplied) return null;
  const digest = (value) => createHash('sha256').update(value).digest();
  if (!timingSafeEqual(digest(expected), digest(supplied))) return null;
  return env.PAYMENT_TEST_USER_ID;
}
