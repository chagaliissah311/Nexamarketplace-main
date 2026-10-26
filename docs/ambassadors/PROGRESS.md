# Ambassador referral implementation progress

## Phase 1 — schema and migration

- Added Ambassador and event assignment models, status/source enums, nullable
  order attribution snapshots, and a per-event discount setting defaulting to
  0%.
- Added Commission with a unique order constraint and indexed reporting fields.
- Added adjustment, click, and audit models for reversal/clawback history,
  privacy-conscious click counts, and administrative auditability.
- Added additive migration `20261026070000_brand_ambassadors`.
- Documented approved commission, attribution, discount, payment, hold, payout,
  and multi-event-order policies in `SPEC.md`.
- Validation: Prisma schema validation passed; Prisma formatting completed;
  Prisma Client generation passed; `git diff --check` passed.
- Risks/open items at phase completion: migration deployment was pending at
  that point. Checkout splits attributed ticket orders without changing
  non-event order grouping.

## Phase 2 — referral capture and checkout

- Added signed, event-scoped 30-day referral tokens, secure HttpOnly cookies,
  localStorage fallback, and last-valid-click replacement behavior.
- Added server-side revalidation of ambassador status/event assignment and
  self-referral checks; promo codes override links and are Upstash-rate-limited.
- Referral capture serializes valid-link requests so a slower earlier response
  cannot overwrite a later click; attribution capture fails open on a degraded
  Upstash limiter, while promo validation remains fail-closed.
- Added event promo discount handling, explicit no-stacking validation, and
  checkout-time attribution snapshots. Invalid/refused codes do not interrupt
  checkout.
- Split ticket order records by tier/event as needed while preserving the
  current non-ticket order grouping. All split orders share one checkout
  payment request; M-Pesa invoice code/number allocation now remains unique per
  resulting order.
- Added focused tests for attribution policy, self-referral, cookie/fallback
  input, serialized last-click capture, and multiple ticket tiers in one
  checkout.
- Validation: Prisma schema validation and Client generation passed; focused
  Vitest passed (9 tests); targeted ESLint passes with one existing event-page
  `<img>` performance warning; `git diff --check` passed. The architecture
  check still reports pre-existing violations in rentals/stays/search, with no
  ambassador-related violations.
- Risks/open items: migration is additive and has not been applied; payment
  settlement, refunds, and cancellation were completed in phase 3.

## Phase 3 — commission ledger and settlement/cancellation hooks

- Added integer-minor-unit commission calculation, half-up rounding, per-order
  idempotency, and event-end release to APPROVED through an Inngest schedule.
- M-Pesa, Pesapal, PayHero, and admin reconciliation settlement paths create
  commission records in their existing payment transactions. The current
  ambassador and event-assignment statuses are checked again at settlement;
  late payments after an event/order cancellation are not fulfilled or
  commissionable.
- Added proportional refund adjustments, immutable reversal/clawback records,
  and audit entries. Event cancellation now disables sales, cancels unpaid
  orders/tickets, creates or tops up pending full refunds, reverses event
  commissions, and records an event audit entry.
- Serialized ticket settlement and fulfillment against event cancellation.
  Fulfillment rechecks order and event status under event-then-order locks to
  avoid issuing tickets after a concurrent cancellation.
- Added organizer-authorized `cancel-event` handling and tests for rounding,
  commission calculation, suspended ambassadors, partial-refund top-ups,
  clawbacks, event reversals, uncredited late-payment refunds, and repeated
  PayHero callbacks.
- Validation: Prisma validate/generate passed; focused Vitest passed
  (7 files/22 tests); focused ESLint, JavaScript syntax checks, and the
  production build passed; `git diff --check` passed. The architecture checker
  still reports only the repository's pre-existing stays/rentals/search
  boundary violations.
- Risks/open items: pending refund failures have no compensating restoration
  workflow; partial refunds remain supported only by the ledger adjustment
  service, not a first-class product flow. The production migration was
  deployed and verified after credential rotation; see the final audit below.
  Local build logs warn that Upstash Redis variables are not configured, so the
  production environment must supply them for code-validation rate limits.

## Phase 4 — ambassador dashboard

- Added a Clerk-scoped application and dashboard with active event links,
  WhatsApp sharing, click and ticket totals, per-event earnings, paginated
  commission history, and payout references.
- Dashboard responses omit buyer contact and attendee data. Signed-in
  ambassadors can request additional event approvals without changing global
  status.
- Fixed the application route to expose POST and PATCH as separate Next.js
  route handlers after syntax validation caught an incorrectly nested export.
- Paid clawback balances are formatted and reported as negative amounts rather
  than being clamped to zero.
- Validation: focused ambassador/payment Vitest passed (8 files/27 tests);
  focused ESLint passed; API syntax checks, Prisma validation, `git diff
  --check`, and production build passed.

## Phase 5 — organizer/admin management

- Added organizer-scoped event assignment approval/suspension, per-event rate
  changes, commission summaries, date/status filters, and aggregate CSV
  export.
- Added admin application review, ambassador account/rate management,
  commission filtering by event/status/date, aggregate CSV export, and manual
  payout-reference recording. Mutations are audited and payout status changes
  are row-locked with an outstanding-balance check.
- Added organizer and admin dashboard entry points and preserved buyer-data
  privacy in all report payloads and exports.
- Validation: covered organizer ownership rejection, payout locking,
  application flow, dashboard privacy, and negative clawback display in the
  focused unit suite. Production build completed successfully.

## Phase 6 — Playwright and final audit

- Added a Chromium-only Playwright journey that visits an approved event
  referral link, creates a ticket order, simulates provider checkout, confirms
  payment through the admin reconciliation endpoint, verifies order
  attribution/commission in Prisma, and checks the ambassador dashboard.
- The journey is gated on an exact allowed database hostname, explicit
  non-production and DB-write confirmations, mock checkout mode, a future
  published event with inventory, and distinct buyer/ambassador/admin Clerk
  states. It leaves test payment/commission ledger rows in the disposable test
  database; reset that database after the run.
- Validation: the new Playwright file parses, is discoverable, and passes
  focused ESLint. The purchase journey has not been executed: the current
  workspace lacks the allow-listed non-production database and test Clerk
  states.
- Final focused checks after adding the Playwright journey: 8 Vitest files / 27
  tests passed, focused ESLint passed, production build passed, Prisma schema
  validation passed, the guarded Playwright test skipped as expected without
  explicit test settings, and `git diff --check` passed.

## Refund lifecycle hardening

- Added an admin event-refund queue and ticket-specific partial refund flow.
  Refund amounts are allocated proportionally to snapshotted ticket prices
  from the actual paid order total using integer minor units; remainder units
  are assigned by largest fractional remainder and ticket ID. Selected tickets
  are voided and inventory
  decremented atomically with the refund and commission adjustment.
- Added manual refund processing/reference fields and status transitions.
  Failed refunds create a compensating negative seller-ledger entry and an
  append-only commission RESTORATION adjustment. Selected tickets and
  inventory are restored on failure only when the event remains upcoming and
  published and product/tier capacity allows; failed full refunds get a new
  retry record.
- Failed full-order cancellation refunds can be retried by issuing a new
  pending refund record after checking the outstanding refundable balance.
- Both additive migrations, `20261026070000_brand_ambassadors` and
  `20261026082000_ticket_refund_lifecycle`, were applied to the configured
  database. Prisma's follow-up status reported the schema up to date.
- Ambassador payouts remain manual M-Pesa reference records, as previously
  approved; the app does not initiate commission transfers.
- Production Upstash Redis credentials are deployment settings and cannot be
  configured from this repository. The deployment owner confirmed both
  `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` are configured in
  Vercel. Promo-code validation and refund actions fail closed if the rate
  limiter is unavailable.

## Final audit and operational boundary

- Reviewed server-side attribution validation, self-referral blocking,
  order-time snapshots, payment settlement idempotency, refund adjustments,
  event cancellation, payout locking, organizer ownership checks, admin
  authorization, dashboard privacy, export limits, and additive migration
  shape. No destructive operations are present in the ambassador migration.
- Prisma validation and production builds passed, and focused unit suites
  passed. The real purchase journey remains a release blocker: a preflight
  verified that the current workspace does not have the mock mode, disposable
  DB allowlist, event fixture, or three Clerk storage-state files. The
  production database must not be used for this test because it writes
  simulated paid orders and commissions.
- The real browser purchase journey remains unexecuted: the guarded test's
  required environment flags, exact non-production DB allowlist, event fixture,
  and separate buyer/ambassador/admin Clerk states were not present in the
  active local environment. Do not run it against the main database; it
  intentionally creates simulated paid order and commission rows.
