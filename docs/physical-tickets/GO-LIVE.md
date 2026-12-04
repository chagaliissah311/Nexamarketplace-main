# Physical Ticket Go-Live Checklist

## Before deployment

- Confirm the live Campus Got Talent Event venue is exactly `Forestry Grounds, University of Eldoret Main Campus` and the stored start time is correct in Africa/Nairobi.
- Confirm migration `20261203120000_add_physical_ticket_payments` is applied and `prisma migrate status` reports up to date.
- Confirm the 33 existing physical tickets and 6 batches remain legacy, with `paymentStatus = NULL`.
- Confirm only ACTIVE tiers with saved prices are used.
- Configure Vercel environment variables by name: `PHYSICAL_TICKETS_ENABLED`, existing PayHero variables, `NEXT_PUBLIC_BASE_URL`, Clerk, Redis, and Sentry variables.
- Keep `PHYSICAL_TICKETS_ENABLED=false` for the initial deployment.
- Confirm callback URL is the public physical-ticket callback route and no secrets are in client code.

## Preview test

1. Deploy the branch to preview without enabling the feature flag.
2. Verify legacy batches and tickets still use the old server PDF and gate behavior.
3. Set `PHYSICAL_TICKETS_ENABLED=true` only in the preview environment.
4. Create the smallest possible pay-first batch.
5. Open `/t/<shortCode>` and verify the event name, venue, date, tier, and saved price.
6. Make one real small M-Pesa payment.
7. Confirm callback verification, Paid status, and no duplicate receipt settlement.
8. Scan the ticket once to admit it, then scan again to confirm Already Used.
9. Test an unpaid ticket: the gate must refuse it without consuming it.

## Production rollout

1. Deploy with `PHYSICAL_TICKETS_ENABLED=false`.
2. Run smoke checks against legacy, online, and physical legacy flows.
3. Flip the preview flag only after real preview payment passes.
4. Flip `PHYSICAL_TICKETS_ENABLED=true` in production.
5. Monitor Sentry and PayHero attempts without exposing PII.
6. Start with one small batch and reconcile the report immediately.

## Rollback

1. Set `PHYSICAL_TICKETS_ENABLED=false`.
2. Legacy and online flows return to their existing behavior.
3. Use a Neon restore branch before any data rollback SQL.
4. Follow `ROLLBACK.md` only after backup and verification.
