# Nexus Pay

The app initiates Nexus Pay M-Pesa STK Push requests from the server using `NEXA_PAY_SECRET_KEY`. The key is never sent to the browser.

Configure these server environment variables:

- `NEXA_PAY_SECRET_KEY`: API secret from the Nexus Pay dashboard.
- `NEXA_PAY_WEBHOOK_SECRET`: webhook secret returned when registering the webhook.
- `NEXA_PAY_API_URL` (optional): override the default STK Push endpoint for an approved environment.
- `NEXA_PAY_STATUS_API_URL` (optional): override the base status endpoint; the checkout request ID is appended to this URL.

Register a Nexus Pay webhook pointing to `https://<your-domain>/api/nexapay/webhook` and subscribe to `payment.completed` and `payment.failed`. Store the returned webhook secret in `NEXA_PAY_WEBHOOK_SECRET`. The app verifies the `X-Webhook-Signature` HMAC-SHA256 header before processing webhook events; do not disable signature verification or expose either secret in client-side environment variables.

Authenticated users (and guest ticket buyers with their checkout-access cookie) can also query `/api/nexapay/status?checkoutRequestId=<id>`. The server verifies ownership, calls Nexus Pay's `/api/payments/status/:checkoutRequestId` endpoint using `NEXA_PAY_SECRET_KEY`, and settles completed, failed, or cancelled attempts. Status checks are rate-limited; pending and unknown states do not change local payment records. This is a fallback/reconciliation path alongside signed webhooks.

Nexus Pay is available for store orders, event tickets, stays, service-booking installments, contributions, votes, and supported one-time fundraising donations when its server-side credentials are configured. Both webhook and status settlement validate the local payment reference and amount before crediting an order. See [provider-configuration.md](./provider-configuration.md) for checkout availability and PayHero setup.
