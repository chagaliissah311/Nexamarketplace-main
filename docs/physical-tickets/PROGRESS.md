# Physical Ticket Implementation Progress

Branch: `feature/physical-tickets-pay`

## Phase A — Verification and baseline

Status: complete

- Read-only Prisma migration status: database schema is up to date; 92 migrations found.
- Confirmed `prisma/schema.prisma` contains the fields, relations, indexes, tables, and enums represented in `20261203120000_add_physical_ticket_payments/migration.sql`. The migration SQL was not modified.
- Read-only aggregate checks: 33 tickets, 6 ticket batches, and 3 events. All 33 tickets and all 6 batches are associated with the existing Campus Got Talent event. No existing ticket or batch has any non-NULL value in the new columns; payment-attempt and physical-audit tables each contain zero rows.
- Rollback SQL covers the migration's new tables, enums, columns, indexes, and constraints, including `Ticket.usedBy`. It was not run.
- Existing organizer batch generation creates order-less tickets with `eventId`, `tierId`, `physicalBatchId`, `price`, `status`, and `ticketCode`; the batch is created in a transaction. The site URL already uses `NEXT_PUBLIC_BASE_URL` with `NEXT_PUBLIC_SITE_URL` as a fallback in relevant routes. Event dates are formatted with `Africa/Nairobi` in the existing ticket PDF.
- Validation: `npx tsc --noEmit` passed; `npm run build` passed.
- Lint: failed on the same 8 pre-existing lint errors recorded in `BASELINE.md`, all within `.production-nexapay/`.
- Root unit tests (excluding integration/E2E): 169 files passed, 7 failed; 797 tests passed, 20 failed. The seven failing files are already listed in `BASELINE.md`; no new failing root test file was observed. Database credentials were removed from the test process.
- Locally committed the migration, schema, and physical-ticket documentation as `41a169d`. Nothing was pushed.

## Phase B — Ticket generation

Status: complete

- Added cryptographically random `CGT-XXXX-XXXX` short-code generation using the required alphabet, batch-local uniqueness, persisted-code collision checks, and transaction retry for a unique-key race.
- With the flag ON, issuance requires an active tier with a valid saved price, snapshots that price, assigns the next per-event/per-tier batch number, and optionally stores label and seller ID. All ticket creation, inventory adjustment, batch creation, and audit creation occur in one transaction.
- New pay-first tickets receive `paymentStatus = UNPAID`; a `BATCH_CREATED` audit stores the batch number and short codes. Existing event audit behavior remains in place.
- The legacy path remains unchanged while the flag is OFF. The organizer issuance endpoint returns metadata instead of generating a server PDF for pay-first batches; server-side legacy PDF output remains for legacy batches only.
- Validation: focused ticket tests passed (13/13); changed-file ESLint passed; `npx tsc --noEmit` passed; `npm run build` passed.
- Repository lint still reports only the 8 pre-existing errors and 28 warnings from the ignored `.production-nexapay/` snapshot.
- Root unit tests (excluding integration/E2E) report 172 passing files and 7 failing files; 807 tests pass and 20 fail. The same seven pre-existing failing root files are listed in `BASELINE.md`; the three new test files pass.
- Newly added source and tests contain no prohibited venue string.

## Phase C — PayHero payment flow

Status: blocked before implementation

- The existing PayHero client and official docs agree on the initiation request (`amount`, `phone_number`, `channel_id`, `provider`, `external_reference`, `callback_url`) and the queued response (`success`, `status`, `reference`, `CheckoutRequestID`).
- The official transaction-status example documents `status`, `reference`, `provider_reference`, `third_party_reference`, and `CheckoutRequestID`, but does not show an amount or merchant external reference.
- Existing callback parsing and mocked tests use status fields including `Amount` and `ExternalReference`. The docs and in-repo expectations therefore do not establish that the status response provides the amount and correlation needed to safely verify payment.
- A client-supplied callback amount cannot be trusted to settle a ticket. No payment initiation, callback settlement, or other Phase C code has been added; the PayHero API was not called.
- Resume only after the authoritative PayHero status/callback contract confirms how to independently verify transaction amount and merchant reference.

## Remaining phases

- Phase D — Public pay page: not started.
- Phase E — Organizer and admin operations: not started.
- Phase F — Client-side ticket PDFs: not started.
- Phase G — Payment-aware gate: not started.
- Phase H — Hardening, operations documentation, and final audit: not started.

## Guardrails

- `PHYSICAL_TICKETS_ENABLED` must remain OFF unless the user explicitly enables it.
- Never edit the applied migration SQL or the restored WhatsApp migration.
- Never use production database writes, tests, or seeds.
- Never push, merge, or deploy.
