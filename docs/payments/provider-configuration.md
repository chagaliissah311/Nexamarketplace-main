# Checkout payment providers

The checkout lists only providers with the required server-side credentials. Payment provider secrets must never use a `NEXT_PUBLIC_` variable.

## PayHero

Configure either `PAYHERO_BASIC_AUTH_TOKEN`, or both `PAYHERO_API_USERNAME` and `PAYHERO_API_PASSWORD`, plus `PAYHERO_CHANNEL_ID`. Existing deployments using `BASIC_AUTH_TOKEN`, `API_USERNAME`, `API_PASSWORD`, or `PAYMENT_CHANNEL_ID` remain supported. Set `PAYHERO_CALLBACK_URL` to `https://<your-domain>/api/payhero/callback`; when omitted, the application builds the callback URL from the request origin.

PayHero callbacks are reconciled against PayHero's transaction-status API before an order is marked paid. Keep the server-side PayHero authentication credentials available so callbacks and payment-status reconciliation can verify transactions.

## Database deployment

Apply the checked-in migrations before deploying schema changes:

```sh
npm run db:deploy
```

Then regenerate Prisma Client as part of the normal build/install flow:

```sh
npx prisma generate --schema=prisma/schema.prisma
```
