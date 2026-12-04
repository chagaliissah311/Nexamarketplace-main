# Pay-by-QR Physical Ticket System

## Purpose

Add a pay-by-QR flow for newly issued physical event tickets while preserving the existing online-ticket and legacy physical-ticket behavior.

## Compatibility and rollout

- All new routes, UI, issuance behavior, payment-aware gate rules, and background processing are disabled by default behind `PHYSICAL_TICKETS_ENABLED`.
- Existing tickets with `paymentStatus = NULL` are legacy tickets and continue through the existing check-in flow.
- `Ticket.status` retains its existing meaning.
- Existing `EventCheckIn.checkedInBy` and `checkedInAt` remain the source of truth for admission. `Ticket.usedBy` exists for schema compatibility but is unused.
- The legacy server-side ticket PDF route remains unchanged; new-batch PDFs are generated in the browser. The separate pay-first batch endpoint redirects to the legacy route while the feature flag is OFF.
- Event venue, event date/time, ticket tier, and batch price are read from saved database records, not hard-coded.

## Applied data model

Migration `20261203120000_add_physical_ticket_payments` adds payment and short-code fields to `Ticket`, snapshot and management fields to `TicketBatch`, payment-attempt and audit tables, and the associated enums and indexes. Its SQL is applied and immutable.

## Functional phases

- **A — Verify and baseline:** confirm migration/schema consistency, preserve baseline results, and document operational rollback.
- **B — Issuance (complete):** generate collision-safe short codes and pay-first batches transactionally, snapshot active tier prices, assign per-event/per-tier batch numbers, and audit creation. A separate organizer endpoint returns batch metadata; the unchanged legacy endpoint retains its PDF path.
- **C — Payments (implementation complete):** initiate with the saved ticket price and a persisted attempt reference. Callback payloads are bounded and stored; callback amount/reference are checked after an independent PayHero status lookup before transactional settlement. Reconciliation is bounded and feature-gated.
- **D — Public payment page (complete):** expose a minimal ticket lookup and payment experience without revealing personal or check-in data. The event venue is rendered directly from the saved Event record.
- **E — Organizer operations (complete):** provide owner/admin-authorized cash payment and void actions, payment-aware organizer/admin reporting, and deletion safeguards for attempted or paid tickets. Every pay-first deletion and void audit stores traceable ticket and batch identifiers in metadata.
- **F — Printing (complete):** render new pay-first tickets entirely client-side using authorized saved short codes and event data. PDF generation uses 5-by-2 A4 ticket pages, the existing artwork, stored venue/date/tier/price, and public `/t/<shortCode>` QR payloads. Legacy server PDF remains unchanged.
- **G — Gate (complete):** admit paid tickets atomically, reject unpaid or void tickets, and retain legacy behavior. URL, raw short-code, and legacy payload forms are normalized; scan results and audit metadata are feature-gated.
- **H — Hardening (complete):** reviewed authorization and privacy surfaces, documented operations/go-live/rollback, added test-database guards and a guarded Playwright flow, and ran final baseline/build comparisons.

## Source of truth and privacy

- Payment status and receipt belong to the ticket and its payment attempts.
- PayHero callback payloads are not sufficient proof of payment; the transaction must be independently verified.
- Audit metadata contains ticket identifiers needed for traceability, but no phone numbers or other personal data.
- Public lookup responses never disclose phone numbers, receipts, scan history, or whether a ticket was used.
