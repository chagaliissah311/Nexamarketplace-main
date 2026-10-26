# Event Brand Ambassador Referrals

## Scope

This feature applies only to event-ticket orders. It attributes a paid ticket
buyer to an active ambassador who is approved for the purchased event, then
records the earned commission in an append-preserving ledger. It does not
attribute marketplace products, services, stays, fundraising, or voting.

## Approved policy

- Attribution is **last valid click wins** for 30 days. A valid ambassador promo
  code entered at checkout overrides the referral cookie.
- Existing generic coupon discounts and ambassador promo discounts do not
  stack. Checkout rejects the combination when the ambassador code would also
  provide a discount; a 0% ambassador code can still be used for attribution.
- Referral codes are valid only when the ambassador is active and their
  assignment to that event is active. Invalid, suspended, or unassigned codes
  are ignored without interrupting checkout.
- A buyer cannot earn commission for their own order. The server will compare
  the ambassador's user ID and normalized account email/phone against the
  buyer's identity and checkout phone.
- Commission is 10% by default, with an optional per-event override, snapshotted
  onto the order when attribution is resolved. Commission is based on actual
  ticket proceeds after buyer discounts and excludes platform and processing
  fees. Amounts are calculated in integer minor units with consistent
  half-up rounding. Free tickets do not earn commission.
- Ambassador discounts are configurable per event and default to 0%.
- Commission remains pending until the event ends, or `startsAt` when the
  event has no `endsAt`. An admin records M-Pesa payouts with a reference.
- Commission creation is idempotent and occurs in the same database transaction
  as verified payment settlement. The supported completion paths are verified
  M-Pesa, Pesapal, PayHero, and admin-confirmed payment reconciliation.
- Ambassador and event-assignment status are rechecked when payment settles.
  A suspension before payment blocks a new commission; existing commissions
  remain in the ledger.
- Ticket orders are split by event/tier when necessary, consistent with the
  existing one-product-per-order-item key and the one-commission-per-order
  ledger constraint. Multiple order records from one checkout share the same
  payment request and must settle together. Non-event orders retain their
  existing grouping behavior.
- Referral clicks are optional analytics only, not a commission trigger. IP and
  user-agent values will be stored only as keyed hashes, never as raw values.
- Partial and full refunds reduce/reverse commission through immutable
  adjustment records. An already-paid commission remains historically paid and
  creates a clawback adjustment rather than deletion.
- Event cancellation disables ticket sales, cancels unpaid orders, creates or
  tops up pending refunds for paid orders, cancels existing tickets, reverses
  all event commissions, and flags payments that arrive afterward for manual
  review and refund. Late payments are not credited to sellers or ambassadors.
- Pending commissions are approved by a 15-minute Inngest schedule once the
  event end time (or start time when no end exists) has passed.

## Data model

- `Ambassador` identifies a Clerk-linked local user and stores its unique
  referral/promo codes, account status, display name, and default rate.
- `EventAmbassador` is the unique per-event approval/suspension and optional
  commission-rate override.
- `Order` attribution fields are nullable, so existing orders remain valid.
- `Commission` has one row per order, records event/ticket totals and amounts as
  `BigInt` minor units, and is indexed for event/ambassador/status reporting.
- `CommissionAdjustment` records refund reductions, reversals, and clawbacks.
- `ReferralClick` contains hashed request identifiers for click counts.
- `AmbassadorAuditLog` records approvals, rate changes, payout actions, and
  reversals without exposing buyer identity to ambassadors.

## Management dashboards

- Ambassadors use `/ambassador/dashboard` to apply, request event approvals,
  copy/share active event links, and view clicks, ticket totals, commission
  balances, and payout references. The API scopes every dashboard request to
  the signed-in Clerk user and excludes buyer contact and attendee fields.
- Organizers use `/organizer/ambassadors` to review event-specific requests,
  set event rates, suspend assignments, inspect event-level commission
  summaries, filter reports by date/status, and export aggregate CSV reports.
  Event ownership is checked on every read and mutation.
- Admins use `/admin/ambassadors` to approve/suspend accounts, change default
  rates, filter and export the commission ledger, and record manual M-Pesa
  payout references. Mutations are role-protected and audited.
- Paid clawback balances remain visible as negative amounts; they are not
  hidden or treated as additional payable commission.

## Ticket refunds

- Admins use `/admin/event-refunds` to select tickets from a paid order for a
  manual partial refund. Selected tickets are voided immediately and ticket
  tier/product inventory is released in the same database transaction as the
  refund, seller-ledger debit, and commission adjustment.
- The amount actually paid on the order is allocated proportionally to each
  ticket's snapshotted price in integer minor units. Remainder units are
  assigned by largest fractional remainder with ticket ID as a stable
  tie-breaker, so allocations sum exactly to the order total.
- Full refunds created by existing cancellation flows remain in the admin
  queue. An admin moves each refund through PENDING → PROCESSING → PROCESSED
  only after completing the external M-Pesa transfer and recording its
  reference.
- If a refund fails, its seller-ledger debit is offset by an append-only
  negative REFUND entry and any commission reduction is offset by an
  append-only RESTORATION adjustment. Selected tickets are reactivated and
  inventory restored only when the event is upcoming, published, ticket sales
  remain enabled, and both product and tier capacity permit it; otherwise the
  tickets stay void and the admin can retry the refund. Failed full-order
  refunds can be retried with a new record.
- The additive `20261026082000_ticket_refund_lifecycle` migration has been
  applied to the configured database and Prisma reported the schema up to date.

## Implementation phases

1. Schema and additive migration.
2. Referral capture, server-side attribution, and event checkout.
3. Payment ledger and refund/event-cancellation hooks.
4. Clerk-protected ambassador dashboard.
5. Organizer/admin management and payout tools.
6. Unit and Playwright coverage, then end-to-end feature audit.

## Current limitations

- The existing generic coupon remains separate from the ambassador promo field
  to avoid code collisions and ambiguous discount stacking.
- Refund transfers remain manual. Admins must verify and record the external
  M-Pesa reference; this workflow does not initiate a transfer.
- The guarded Playwright purchase-to-dashboard journey is implemented but
  remains unexecuted. It requires a disposable, non-production database with
  pre-approved event/ambassador fixtures, plus the explicit allowlist and
  separate Clerk test states. It intentionally leaves its simulated paid
  order and commission for database reset after the run.

## Security and operational notes

- All attribution is resolved on the server; browser cookie/localStorage data is
  only a candidate and must be revalidated at order creation.
- Every mutation must validate inputs with Zod and authorize the Clerk user as
  the ambassador, approved event organizer, or admin appropriate to the action.
- Dashboard queries must be scoped to the signed-in ambassador and must not
  return buyer email, phone, or attendee details.
- Referral-code validation must be rate-limited with Upstash.
- Link capture preserves attribution if the rate limiter is degraded (and logs
  the degradation); promo-code validation fails closed when Upstash is
  unavailable, while checkout itself remains available without the promo.
- Migrations must remain additive; existing order columns are nullable and the
  event discount setting defaults to zero.
