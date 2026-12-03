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
- Locally commit the migration, schema, and physical-ticket documentation. Nothing is pushed.

## Remaining phases

- Phase B — Feature-flagged ticket generation: not started.
- Phase C — PayHero payment flow: not started.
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
