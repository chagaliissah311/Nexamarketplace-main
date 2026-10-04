# Phase 6 implementation and verification

## Implemented workflows

- KYC: encrypted identity data, private documents, admin review, and a verified phone required before payout. Browser uploads now use the same-origin API; the server writes to the private R2 bucket. This removes dependence on browser-to-R2 CSP/CORS. New uploads are limited to 4 MB and checked for MIME type, file signature, ownership metadata and size. Existing 10 MB documents remain readable.
- Reports and fraud review: authenticated reports, one unresolved report per reporter/campaign, normalized matching titles or identical stories, recent donation velocity and failure signals. The moderation page shows risk scores and reasons, report decisions, and pause/resume/cancel controls.
- Donor velocity: at most ten new donations per donor per ten minutes, across providers and recurring jobs. A database row lock prevents concurrent requests bypassing the limit; idempotent replays do not consume extra quota.
- Payouts: creator request, finance approval/rejection, separate execution to the creator's KYC-verified phone, then authenticated provider settlement. Campaign row locks and durable reservations prevent concurrent over-withdrawal and duplicate approval/execution. Staff cannot approve their own requests.
- Disputes: donors and finance can open disputes; donors can withdraw open cases; finance can reject or authorize refunds. Disputed proceeds are held out of payout availability. Cancellation stops monthly plans and unsent payouts and queues confirmed donations for refund review; late confirmations also enter that queue.
- Refunds: M-Pesa B2C refunds require finance to verify the destination against the original receipt. Pesapal refunds are processed in the provider portal and recorded by finance with a reconciliation reference. These are administrative workflows, not an automatic chargeback system. Unknown B2C outcomes remain reserved and cannot be resent. Provider status queries are available from finance screens. A status response missing the original reference, matching amount, recipient or receipt cannot mark a transfer successful.
- Beneficiary photos: upload a JPG/PNG/WebP up to 5 MB in campaign creation, or add/replace a photo on a draft in `/fundraising/manage`. ImageKit ownership metadata is verified server-side. The public campaign page displays the photo separately from private KYC documents.

## Risk rules

Scores are computed when the queue is read, not treated as a finding of fraud: matching title/story +40; each unresolved report +20 (maximum +40); at least 30 attempts in ten minutes +20; at least five failures comprising half of recent attempts +20. At least ten attempts including five by the same donor add 25 points. Scores cap at 100 and 40 flags a campaign for review. Popularity alone never automatically pauses a campaign. The operational queue is bounded to recent campaigns; this is basic screening, not a comprehensive fraud engine.

## Required configuration

Existing M-Pesa consumer credentials are reused. Add these deployment settings before executing payouts:

- `MPESA_B2C_INITIATOR`, `MPESA_B2C_SECURITY_CREDENTIAL`, `MPESA_B2C_SHORTCODE` from the enabled Daraja B2C account.
- `FUNDRAISING_TRANSFER_CALLBACK_ORIGIN`: public HTTPS origin for callbacks.
- `FUNDRAISING_TRANSFER_CALLBACK_SECRET`: a stable random secret of at least 32 characters. Callback tokens bind the transfer and callback purpose. Do not log callback query strings or rotate this while callbacks remain pending.
- `FUNDRAISING_KYC_ENCRYPTION_KEY` and a private `KYC_R2_BUCKET_NAME`, with existing R2 server credentials. Do not expose this bucket through a public R2 domain. The relayed upload path does not require bucket CORS.

The refund policy has **no default**. The owner has confirmed creator-phone payouts, but the refund-fee decision is still pending:

- Set `FUNDRAISING_REFUND_POLICY=full_charge` to return the full provider charge, or `donation_only` to return the gift amount.
- If that amount exceeds the campaign's net beneficiary proceeds, refunds additionally require `FUNDRAISING_REFUND_FEE_SOURCE=platform`. This explicitly assigns the fee shortfall to separately funded platform/provider accounts, never another campaign. Do not set it without approval and funding.
- M-Pesa B2C amounts must be whole shillings. A fractional refund is blocked rather than silently rounded. Finance must use a supported provider refund path in that case.

Provider references: [Safaricom B2C](https://developer.safaricom.co.ke/apis/BusinessToCustomer), [transaction status](https://developer.safaricom.co.ke/apis/TransactionStatus), [Pesapal refund processing](https://developer.pesapal.com/how-to-integrate/e-commerce/api-30-json/refund-request).

## Database changes prepared, not applied

- `prisma/migrations/20261001090000_fundraising_finance_workflows/migration.sql` creates transfer and dispute tables, uniqueness constraints and indexes.
- `prisma/migrations/20261001120000_fundraising_beneficiary_photo/migration.sql` adds the nullable public photo URL to Campaign.

Historical migration `20260929113000_fundraising_audit_append_only` contains a row-level TRUNCATE trigger, which PostgreSQL does not support. It was not edited, per repository instructions. `docs/fundraising-audit-trigger-repair.sql` contains the replacement SQL for review. A database operator must inspect migration status, apply/verify the correction and resolve the historical failed migration before deploying later migrations. Do not blindly mark it applied. No database migration or provider transfer was executed during this task.

## Files changed by this task

- `modules/fundraising/`: trust service/repository; finance service/repository; transfer callback service; dispute service; donation repository; campaign state; refund policy; HTTP helpers; public exports; campaign service/repository/public reads for photos.
- `app/api/fundraising/`: reports, creator controls, payout requests, disputes, private KYC upload, transfer callbacks.
- `app/api/admin/fundraising/`: report review, campaign status, payout approval/execution, transfer reconciliation, moderation serialization.
- `app/(public)/fundraising/`: campaign page, dashboard, manage and disputes pages; campaign wizard/photo components.
- `app/fundraising-admin/` and `components/admin/`: finance/risk/dispute controls and navigation.
- `lib/`: transfer adapter, beneficiary photo validation, private KYC relay/shared limits, fundraising cache invalidation.
- Prisma schema, two new migrations, fundraising tests and this documentation. Pre-existing work was preserved.

## How to test

1. Run `npm test -- fundraising --maxWorkers=2`, `prisma validate`, and `npm run build`.
2. In a migrated sandbox, sign in and upload each KYC document (under 4 MB). Confirm requests go only to `/api/fundraising/kyc/upload`, uploads show completion, and another account cannot read the documents. Non-admin document downloads must fail.
3. Create a campaign with a beneficiary photo; verify preview, draft persistence and public display after approval. Try a different owner's ImageKit file ID and confirm rejection.
4. Report a campaign twice from the same account; confirm one open report. Submit a matching title/story and confirm a risk signal. Verify moderators can pause/report-review but cannot execute payouts.
5. Confirm sandbox donations, request more than available funds (must fail), then submit simultaneous valid requests whose combined value is too high (only one may reserve funds). Approve twice and execute twice (one provider send).
6. Test duplicate callbacks, wrong amount, wrong recipient, and timeout. Timeout must retain the hold; use Check provider status instead of resending.
7. Open a dispute as the actual donor, attempt access as another donor, reject/withdraw a case, and cancel a campaign. Verify audit entries and payout holds. Refund tests require the explicit policy and funded provider account first.

Automated tests mock providers and model transaction serialization; they do not replace real PostgreSQL concurrency and small-value sandbox payment checks. Build success is not proof migrations were applied or the live deployment updated.

## Verification results

- Fundraising Vitest suite: 41 files, 232 tests passed, no unhandled errors on the final run.
- Prisma schema validation passed; production build and TypeScript checks passed.
- Targeted ESLint checks passed for the new finance, trust, upload and photo code.
- Read-only R2 HeadBucket check succeeded from the server environment. No identity document was uploaded during verification.
- The build used the application's existing empty-store fallback when its database read was unavailable. Database migrations and live provider flows were not validated against production.
- The repository architecture checker now passes after moving the browser fee calculator to a shared library and aligning isolated fundraising unit-test imports with the existing relative-path convention.

## Follow-up repair (2026-10-04)

- Restored the missing fundraising Prisma models, enums, and User relations from the committed schema. Unrelated schema removals were preserved. Prisma validation passes; no database migration was applied.
- The server fee module re-exports the same browser-safe calculator used by the donation form, preserving fee calculations without pulling server dependencies into the client.
- Added payout regression cases for complete and incomplete manual phone verification. A manual verification requires both the timestamp and reviewer identity.
- Verification: all 236 fundraising tests passed across the main run and a targeted retry. The main run passed 232 tests but two worker startups timed out; the retry passed the four remaining fundraising tests and all four proxy tests with no unhandled errors. Targeted ESLint and the architecture check passed.
- The production build exposed an existing TypeScript error in `tests/proxy-cpu.test.ts`. Response guards now narrow the middleware return type before reading status or headers; all four proxy tests pass.
- After approval, restored `Product.archivedAt` locally, matching the committed schema. The production build passed with database access enabled, including TypeScript and page generation. It logged slow database queries and used the existing empty-store fallback for one timed-out store read. A final targeted run passed 26 KYC, R2, and payout tests. No database migration or deployment was performed.
