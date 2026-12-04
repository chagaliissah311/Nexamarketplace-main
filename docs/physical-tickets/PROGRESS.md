# Physical Ticket Implementation Progress

Branch: `feature/physical-tickets-pay`

## Phase A — Verification and baseline

Status: complete

- Read-only Prisma migration status: database schema is up to date; 92 migrations found.
- Confirmed `prisma/schema.prisma` contains the fields, relations, indexes, tables, and enums represented in `20261203120000_add_physical_ticket_payments/migration.sql`. The migration SQL was not modified.
- Read-only aggregate checks: 33 tickets, 6 ticket batches, and 3 events. All 33 tickets and all 6 batches are associated with the existing Campus Got Talent event. No existing ticket or batch has any non-NULL value in the new columns; payment-attempt and physical-audit tables each contain zero rows.
- Rollback SQL covers the migration's new tables, enums, columns, indexes, and constraints, including `Ticket.usedBy`. It was not run.
- Existing organizer batch generation creates order-less tickets with `eventId`, `tierId`, `physicalBatchId`, `price`, `status`, and `ticketCode`; the batch is created in a transaction. Physical-ticket QR payloads use only `NEXT_PUBLIC_BASE_URL`, the repository's canonical base URL, and reject empty, non-HTTPS, localhost, and preview hosts. Event dates are formatted with `Africa/Nairobi` in the existing ticket PDF.
- Validation: `npx tsc --noEmit` passed; `npm run build` passed.
- Lint: failed on the same 8 pre-existing lint errors recorded in `BASELINE.md`, all within `.production-nexapay/`.
- Root unit tests (excluding integration/E2E): 169 files passed, 7 failed; 797 tests passed, 20 failed. The seven failing files are already listed in `BASELINE.md`; no new failing root test file was observed. Database credentials were removed from the test process.
- Locally committed the migration, schema, and physical-ticket documentation as `41a169d`. Nothing was pushed.

## Phase B — Ticket generation

Status: complete

- Added cryptographically random `CGT-XXXX-XXXX` short-code generation using the required alphabet, batch-local uniqueness, persisted-code collision checks, and transaction retry for a unique-key race.
- With the flag ON, issuance requires an active tier with a valid saved price, snapshots that price, assigns the next per-event/per-tier batch number, and optionally stores label and seller ID. All ticket creation, inventory adjustment, batch creation, and audit creation occur in one transaction.
- New pay-first tickets receive `paymentStatus = UNPAID`; a `BATCH_CREATED` audit stores the batch number and short codes. Existing event audit behavior remains in place.
- The legacy server-side PDF route remains unchanged. Pay-first batch creation and metadata use a separate organizer route; with the feature flag OFF, that route redirects to the existing legacy PDF endpoint.
- Pay-first issuance rejects prices below KES 10 and fractional prices because the existing PayHero client sends whole KES amounts.
- Validation: focused ticket tests passed (13/13); changed-file ESLint passed; `npx tsc --noEmit` passed; `npm run build` passed.
- Repository lint still reports only the 8 pre-existing errors and 28 warnings from the ignored `.production-nexapay/` snapshot.
- Root unit tests (excluding integration/E2E) report 172 passing files and 7 failing files; 807 tests pass and 20 fail. The same seven pre-existing failing root files are listed in `BASELINE.md`; the three new test files pass.
- Newly added source and tests contain no prohibited venue string.

## Phase C — PayHero payment flow

Status: complete

- Payment initiation uses the saved batch price (tier-price fallback), the existing PayHero client, normalized Kenyan phone numbers, an attempt row created before the provider call, a 90-second active-attempt guard, and per-ticket/per-IP rate limits.
- The callback endpoint stores bounded callback payloads, acknowledges unknown references, and queues verification. Settlement requires success from PayHero's transaction-status endpoint queried using the saved initiate reference. A status amount, when present, must match the server-computed price. Callback status and amount are not proof; the status receipt is preferred and callback receipt is only a fallback. Duplicate receipts leave the ticket unpaid and raise a Sentry alert without personal data. Settlement is transactional and receipt-unique. Repeated callbacks and paid tickets are idempotent.
- Bounded reconciliation checks at most 10 queued attempts per run; the admin recheck endpoint is feature-gated and authorized.
- No live PayHero request was made. Service and route tests use mocks only.
- The legacy ticket PDF route is restored to the pre-Phase-B contents. Pay-first batch metadata uses a separate organizer endpoint.
- Validation: focused payment, batch, code-generation, and legacy-PDF tests passed (41/41); changed-file ESLint and `npx tsc --noEmit` passed; `npm run build` passed.
- Repository lint has the same 8 baseline errors and 28 warnings, all in `.production-nexapay/`; no changed file is reported.
- Full Vitest run has 37 failing files / 89 failing tests, matching `BASELINE.md`, and 352 passing files / 1,680 passing tests. The stay-concurrency integration test refused to start because its isolated test database variable was unset; it made no database connection.
- `PHYSICAL_TICKETS_ENABLED` remains disabled. No live PayHero request or production database write was made.

## Phase D — Public pay page

Status: complete

- Added the feature-gated `/t/[code]` page. Public lookup returns only the short code, payment status, saved tier/batch price, event title, stored venue, and event start time; legacy tickets and not-ready batches are not exposed.
- The page renders `Event.venue` without modifying it and formats the saved event start in `Africa/Nairobi`. It accepts a phone only for the payment request, clears it after submission, and shows a manual refresh while payment is pending.
- Focused payment-page and lookup tests passed, including an exact venue-string assertion.
- Validation: 45 focused physical-ticket tests passed; typecheck, changed-file lint, and production build passed. Full Vitest run remains at the baseline 37 failing files / 89 failing tests, with 353 passing files / 1,684 passing tests. Full lint remains at the 8 baseline errors / 28 warnings.

## Phase E — Organizer and admin operations

Status: complete

- The organizer manager shows saved batch price and payment method/status for pay-first tickets. It offers cash-paid marking only for an active UNPAID ticket with no payment attempt, ticket voiding for active pay-first tickets, and batch voiding with a required reason.
- Cash, ticket-void, and batch-void operations are disabled behind `PHYSICAL_TICKETS_ENABLED`, restricted to an administrator or the event owner, and run in database transactions with row locks. Batch void cancels active attempts and audits each affected ticket.
- The existing physical-ticket deletion path now refuses PENDING, PAID, VOID, or any ticket with a payment attempt. An eligible pay-first UNPAID deletion records traceable ticket and batch identifiers in physical audit metadata before deletion. Legacy `paymentStatus = NULL` deletion behavior is retained.
- Organizer dashboard revenue and ticket counts exclude new unpaid pay-first tickets while retaining legacy NULL-status tickets. Admin ticket records display pay-first code, snapshot price, status/method, and batch number only when the feature flag is enabled.
- Admission still uses the existing `EventCheckIn` relation; application code does not read or write `Ticket.usedBy`.
- Focused operation and regression tests passed (56/56). Typecheck and changed-file ESLint passed. Full test baseline remained exactly 37 failing files / 89 failing tests: all names match `BASELINE.md`, and all newly added tests passed. The integration test refused to start because its isolated database variable was unset. Full lint remained at the 8 baseline errors / 28 warnings. Production build passed.
- No production database operation, live payment request, or remote Git operation was performed.

## Phase F — Client-side physical ticket PDFs

Status: complete

- The organizer download control creates/finalizes a pay-first batch, fetches only authorized saved short codes, dynamically imports `pdf-lib` and `qrcode`, and renders A4 5-by-2 ticket pages entirely in the browser. It shows the normalized `NEXT_PUBLIC_BASE_URL` used by the QR and refuses PDF generation if the URL is empty, non-HTTPS, localhost, or a preview host.
- PDF pages use the existing gold arts artwork, the stored Event venue/date, tier name, batch snapshot price, and the public `/t/<shortCode>` QR payload. Batches larger than 500 tickets are split into separate PDF downloads of at most 500 tickets.
- The legacy `/api/tickets/download` server PDF route remains unchanged and is still used while the feature flag is OFF.
- Public `/t/[code]`, public pay/status/callback routes are narrowly handled by the proxy. Ticket pages are noindex.
- Focused PDF, QR, batch-code, status, public-page, and proxy tests pass. Full baseline comparison found no new failing test file. Full lint remains at the 8 baseline errors / 28 warnings. Typecheck and build pass.

## Phase G — Payment-aware gate

Status: complete

- The existing gate preserves its legacy ticket path when `paymentStatus = NULL` and with the feature flag OFF.
- Pay-first scans accept the `/t/<code>` URL, raw short codes with or without dashes, and the legacy check-in payload. UNPAID/PENDING tickets are rejected and VOID tickets are marked VOIDED; PAID tickets use the existing atomic check-in with payment-status and void guards.
- Repeated paid-ticket scans report ALREADY USED with the existing check-in timestamp. Gate pages show admitted, already-used, unpaid, and voided result states and provide an unpaid-ticket staff payment prompt.
- Scan audits record admitted, unpaid, already-used, invalid, and voided outcomes.
- Focused gate tests passed (27/27). Full suite remains at the exact baseline 37 failing files / 89 failing tests, with no new failing file. Full lint remains at the baseline 8 errors / 28 warnings. Typecheck and production build pass.

## Phase H — Hardening and final audit

Status: complete

- Added names-only environment examples and a guarded test-database Playwright runner.
- Added operations and go-live documentation, plus rollback instructions.
- Added the test seed guard and disposable test fixture seed; test migration status is clean and Playwright passes against the distinct test database.
- Final migration status: 92 migrations found and the application schema is up to date.
- Final focused validation: 76 physical-ticket unit tests pass and 2 Playwright tests pass.
- Full Vitest remains at the exact baseline: 37 failing files and 89 failing tests; no new failing test file was added.
- Production Next.js build passed.

## Remaining phases

- None.

## Guardrails

- `PHYSICAL_TICKETS_ENABLED` must remain OFF unless the user explicitly enables it.
- Never edit the applied migration SQL or the restored WhatsApp migration.
- Never use production database writes, tests, or seeds.
- Never push, merge, or deploy.
