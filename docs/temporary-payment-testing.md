# Temporary JMeter payment authentication

Normal Clerk authentication remains enabled. A body `userId` alone never authorizes
a request. This fallback is disabled unless all server settings below are present:

```text
PAYMENT_TEST_AUTH_ENABLED=true
PAYMENT_TEST_USER_ID=<dedicated test account Clerk user ID>
PAYMENT_TEST_AUTH_TOKEN=<random secret of at least 32 characters>
PAYMENT_TEST_AUTH_EXPIRES_AT=<absolute ISO timestamp with timezone, within 24 hours>
MPESA_ENVIRONMENT=sandbox
```

Keep these server-only settings out of Git. Do not use NEXT_PUBLIC prefixes.
Configure the actual deployed environment and redeploy for changes to take effect.
The expiry is checked on every request and stops test authorization automatically;
it does not require a redeploy at the expiry time.

In JMeter, send `x-payment-test-token` with the configured test secret and `userId`
in the JSON body matching PAYMENT_TEST_USER_ID. Do not send stale Clerk cookies.
Use Content-Type application/json. For `/api/stkpush`, include fresh owned unpaid
order IDs, the exact order total, and a sandbox phone number as usual.

This applies to `/api/stkpush`, `/api/contributor/mpesa/checkout`, and `/api/order`
only when MPESA_ENVIRONMENT explicitly equals sandbox. Pesapal checkout routes
and `/api/orders/:orderId/pay` require PESAPAL_ENVIRONMENT explicitly set to
sandbox. PayHero does not allow the test fallback. Other endpoints, downloads,
and provider callback authentication are unaffected.

Order ownership, amount validation and rate limits still apply. Use a dedicated
test account and test inventory: provider sandbox mode does not isolate the site's
database, fulfillment jobs, email delivery, or seller balances. A signed-in user
always retains their own identity even if a different userId is supplied.

## Disable after testing

Set PAYMENT_TEST_AUTH_ENABLED=false (or remove the setting) and redeploy.
Remove the test token, user ID and expiry settings as well. Verify that a request
without normal authentication returns 401. Expiry also denies test authorization
automatically even if the flag is left enabled. Already-started payments/jobs are
not cancelled by disabling the fallback.

For complete code removal, remove getPaymentTestUser fallbacks/imports from the
nine modified order/payment routes, then remove lib/paymentTestAuth.js. Keep
the normal Clerk and existing trusted internal authentication branches.
