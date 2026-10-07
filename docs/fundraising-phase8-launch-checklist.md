# Fundraising Phase 8 Launch Checklist

## Before launch

- [ ] Apply migrations and confirm `npx prisma migrate status --schema=prisma/schema.prisma` reports the database up to date.
- [ ] Run `npm run build`, `npm run test:ci`, and the fundraising Playwright project against staging.
- [ ] Configure a staging Clerk user with donor access, campaign-owner access, and finance/super-admin access. Never point write-enabled Playwright tests at production.
- [ ] Set `PLAYWRIGHT_ALLOW_DB_WRITES=1` only for the isolated staging E2E run; create dedicated storage-state files and an active campaign/category fixture.
- [ ] Confirm all fundraising staff roles are assigned explicitly and that marketplace admins resolve as fundraising super-admins.
- [ ] Configure the campaign cover-image upload/source to use `ik.imagekit.io`; untrusted external cover hosts are rejected/omitted.

## Environment variables

**Application and data**

- `DATABASE_URL` and `DIRECT_URL` for Prisma/Neon.
- `NEXT_PUBLIC_BASE_URL` set to the canonical HTTPS site URL; used in links, receipts, callbacks, and notifications.
- Clerk: `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY` and the required sign-in/up URLs.
- Upstash: `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`. Fundraising limits fail closed when Redis is unavailable.
- `NEXT_PUBLIC_CDN_URL` only if the CDN origin is configured and tested.

**M-Pesa collection**

- `MPESA_ENVIRONMENT=production` (use `sandbox` in staging).
- `MPESA_CONSUMER_KEY`, `MPESA_CONSUMER_SECRET`, `MPESA_SHORTCODE`, `MPESA_PASSKEY`.
- `FUNDRAISING_MPESA_CALLBACK_URL` set to the public HTTPS `/api/fundraising/donations/mpesa-callback` URL.
- `MPESA_CALLBACK_SECRET` and `MPESA_IP_ALLOWLIST` are required in production; configure the actual Safaricom callback source ranges and ensure the ingress proxy supplies a trusted client IP.

**M-Pesa payouts and refunds (B2C)**

- `MPESA_B2C_INITIATOR`, `MPESA_B2C_SECURITY_CREDENTIAL`, `MPESA_B2C_SHORTCODE`.
- `FUNDRAISING_TRANSFER_CALLBACK_ORIGIN` set to the canonical HTTPS origin.
- `FUNDRAISING_TRANSFER_CALLBACK_SECRET` must be at least 32 characters and kept stable.

**Pesapal**

- `PESAPAL_ENVIRONMENT=production` (use the sandbox value in staging).
- `PESAPAL_CONSUMER_KEY`, `PESAPAL_CONSUMER_SECRET`, `PESAPAL_IPN_ID`.
- `PESAPAL_CANCEL_URL` may be set to the production cancellation destination.

**Email and SMS**

- `RESEND_API_KEY`, `DONATION_RECEIPT_EMAIL_FROM` (or the existing `TICKET_EMAIL_FROM` fallback).
- Choose `SMS_PROVIDER=africas-talking` with `AT_USERNAME` and `AT_API_KEY`, or `SMS_PROVIDER=twilio` with `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, and `TWILIO_FROM`.
- Keep `FUNDRAISING_PHONE_ENCRYPTION_KEY`, `FUNDRAISING_KYC_ENCRYPTION_KEY`, and `KYC_OTP_SECRET` separate, high entropy, and backed up in the secret manager. Do not rotate encryption keys without an explicit re-encryption plan.
- Configure `KYC_R2_BUCKET_NAME=nexa-pdfs` and the existing R2 credentials (`R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, `R2_ENDPOINT`) for private KYC storage. Keep the bucket private; KYC documents use the `fundraising-kyc/` prefix.

**Fees and telemetry**

- Set the approved fee policy: `FUNDRAISING_PLATFORM_FEE_BPS`, `FUNDRAISING_MPESA_FEE_BPS`, `FUNDRAISING_MPESA_FIXED_FEE_CENTS`, `FUNDRAISING_PESAPAL_FEE_BPS`, `FUNDRAISING_PESAPAL_FIXED_FEE_CENTS`.
- Confirm production Sentry project/DSN ownership. `sendDefaultPii` is disabled; client replay masks all text and inputs. Set `SENTRY_TRACES_SAMPLE_RATE` to an approved rate (default 0.1 for server/edge).

## Sandbox to production

1. Keep payment providers in sandbox until checkout, callbacks, reconciliation, refunds, and B2C payouts have passed staging tests with provider test accounts.
2. Configure production credentials, callback URLs, IP allowlists, Pesapal IPN registration, and B2C callback origin/secret in the secret manager.
3. Deploy the app and migrations before enabling live donation traffic. Verify `/api/status`, the Inngest endpoint, Redis, and private R2 access.
4. Make one controlled low-value production donation, verify the provider callback and receipt, then test one consented SMS confirmation.
5. Reconcile the test donation; validate fee allocation, receipt PDF, campaign totals, provider receipt, and the admin export.
6. Enable creator payouts/refunds only after the B2C initiator and verified callback endpoints are confirmed with finance.

## Sentry and alerting

- [ ] Confirm Sentry receives a canary server exception and a client exception, with no donor phone, email, OTP, ID number, callback body, or provider credential attached.
- [ ] Alert on elevated 5xx/503 rates for `/api/fundraising/donations*`, `/api/fundraising/transfers/*`, KYC routes, and `/api/admin/fundraising/*`.
- [ ] Alert on repeated callback verification/amount/reference mismatch codes and stale pending-donation reconciliation failures.
- [ ] Alert on Inngest function failures/retries for receipts, SMS confirmations, milestone notifications, campaign-update emails, recurring donation reminders, and recurring charges.
- [ ] Alert on transfer outcomes left `processing`, payout/refund failures, failed admin rate-limit checks, KYC storage errors, and Redis availability.
- [ ] Confirm Sentry environment/release tags distinguish staging from production.

## Rollback

- Prefer rolling back to the last known-good application artifact while leaving additive fundraising migrations in place; the prior code can ignore the new columns/tables.
- Disable new donations by pausing campaigns or rolling back the app. Do not delete or manually reverse fundraising tables during an incident.
- For provider uncertainty, keep the transfer reserved and reconcile with the provider before retrying; never resend an ambiguous payout/refund automatically.
- Restore a database backup only after finance and incident leads agree on the recovery point and reconcile donations/transfers created after it.
- Keep encryption keys and provider credentials unchanged during rollback. Rotate credentials only if compromise is suspected, then document callback/transfer reconciliation impact.

## First-week monitoring

- Compare donation attempts, provider-confirmed donations, failure/timeout rate, and callback delay by provider.
- Review pending donations and recurring-plan failures daily; ensure reconciliations finish and failed plans pause as expected.
- Track donation-to-receipt, donation-to-SMS, campaign-update email, and milestone email delivery rates and Inngest retries.
- Review payout/refund transfers, unknown outcomes, open disputes, campaign cancellations, and reserved balances with finance daily.
- Review KYC upload/verification queue volume, OTP failures, R2 errors, and access-audit events.
- Check public campaign p95 response time, image delivery/cache behavior, Redis availability, rate-limit 503s, and Sentry error volume.

## Remaining launch checks

- Authenticated donation, campaign-create/admin-approval E2E tests are present but require dedicated donor/owner/admin storage states, a seeded active campaign/category, and explicit staging write permission. They were skipped in the current environment rather than run against the configured shared database.
- No Lighthouse CLI or axe WCAG audit was available in this environment. A Playwright browser smoke was run for discovery, language/theme switching, and campaign/empty-state rendering; a full Lighthouse/axe pass remains a launch task.
- Translation is complete for the main public discovery, campaign, checkout, management, donor dashboard, and protection flows. Some KYC and admin queue prose still uses English; review these screens with native Swahili QA before advertising full-module localization.
- The architecture check now passes. The donation form uses the browser-safe `lib/fundraisingDonationFees.shared.js` helper; service unit tests import their isolated subjects through relative paths, matching the existing internal-test convention.
