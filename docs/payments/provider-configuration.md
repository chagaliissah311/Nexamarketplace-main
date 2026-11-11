# Checkout payment providers

The checkout lists only providers with the required server-side credentials. Payment provider secrets must never use a `NEXT_PUBLIC_` variable.

## PayHero

Configure either `PAYHERO_BASIC_AUTH_TOKEN`, or both `PAYHERO_API_USERNAME` and `PAYHERO_API_PASSWORD`, plus `PAYHERO_CHANNEL_ID`. Existing deployments using `BASIC_AUTH_TOKEN`, `API_USERNAME`, `API_PASSWORD`, or `PAYMENT_CHANNEL_ID` remain supported. Set `PAYHERO_CALLBACK_URL` to `https://<your-domain>/api/payhero/callback`; when omitted, the application builds the callback URL from the request origin.

PayHero callbacks are reconciled against PayHero's transaction-status API before an order is marked paid. Keep the server-side PayHero authentication credentials available so callbacks and payment-status reconciliation can verify transactions.

## Nexus Pay

Configure `NEXA_PAY_SECRET_KEY` and `NEXA_PAY_WEBHOOK_SECRET`. Both are required before Nexus Pay is advertised at checkout. Register `https://<your-domain>/api/nexapay/webhook` with Nexus Pay and configure it to send the payment completion and failure events. The application verifies the signed webhook and checks the checkout reference and amount before settlement.

`NEXA_PAY_API_URL` and `NEXA_PAY_STATUS_API_URL` are optional endpoint overrides. Their defaults and expected request/response shapes are documented in [nexapay.md](./nexapay.md).

## Database deployment

The `Order` model stores the selected payment method and provider references alongside the order, matching the existing payment model. Apply the checked-in migrations before deploying code that uses Nexus Pay:

```sh
npm run db:deploy
```

Then regenerate Prisma Client as part of the normal build/install flow:

```sh
npx prisma generate --schema=prisma/schema.prisma
```
