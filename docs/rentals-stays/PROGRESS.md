# Rentals and Stays Progress

**Last updated:** 2026-10-20
**Current status:** Fix G and Fix H have been applied only to the allow-listed test branch through `scripts/run-stay-integration.mjs`; Prisma reports 80 migrations and an up-to-date schema. The complete 15-case PostgreSQL stay integration suite passes, including the capacity races, room-quantity reduction refusal, 90-night boundary, and two-year horizon guards. The latest unique-fixture cleanup count is zero. A production-impossible mock payment mode and a safe local Playwright runner are implemented. The browser journey was attempted but did not pass: the local app's first test-branch query timed out; a retry reached the unauthorized-store screen after `/api/store/create` returned a Prisma `ETIMEDOUT`. The runner now uses a test-only 30-second database connect window, but that update could not be retested because disposable Clerk guest provisioning returned a development API error. No payment provider was called.

## Phase checklist

### Phase 0 — Requirements and planning

- [x] Inspect current rental schema and identify existing behaviors to preserve.
- [x] Draft `SPEC.md` with UI, schema, booking, money, safety, performance, and test requirements.
- [x] Record unresolved product decisions instead of assuming them.
- [x] User approved proceeding with the documented scope by requesting Phase 1 repair and Phase 2 implementation.

### Phase 1 — Additive schema for long-term units available

- [x] Re-read `SPEC.md`, `PROGRESS.md`, `prisma/schema.prisma`, and each planned file before coding.
- [x] Decide the long-term inventory count strategy (stored counter) and document it in `SPEC.md`.
- [x] Add nullable `Product.totalUnits`, `Product.availableUnits`, and `Product.availabilityUpdatedAt`, plus safe-default `Product.availabilityPaused`.
- [x] Add an additive migration with a database check constraint and public lookup index; existing listing counts are left `NULL`.
- [x] Add tests for new-listing initialization, untouched legacy counts, invalid bounds, atomic compare-and-swap conflict, and owner scoping.
- [x] Review additive migration SQL and tests.
- [x] Apply the migration to the configured Neon database; verify Prisma reports the schema up to date.

### Phase 2 — Long-term landlord unit management

- [x] Add landlord UI for unit availability with loading/error states, optimistic rollback, accessible mobile controls, stale-count prompt, and confirmation before setting zero.
- [x] Add server-side Clerk/store ownership validation and conditional atomic count updates through `updateAvailability`.
- [x] Show configured remaining unit counts on public long-term rental cards; hide paused listings from discovery.
- [x] Keep the existing request-a-viewing endpoint/flow and `Product.isAvailable` status path unchanged.
- [x] Add Playwright cases for the landlord happy path and another-landlord rejection; both are guarded to use explicit non-production storage states and a configured rental ID.
- [ ] Execute those Playwright cases against a non-production database with the required owner and other-landlord storage states.
- [x] Add dedicated service regression coverage that rejects only full/paused listings and still calls the existing viewing flow for an available listing.

### Phase 3 — Public availability, notify-me, and landlord reminders

- [x] Show derived AVAILABLE/LIMITED/FULLY_BOOKED/PAUSED badges and “Only N left” on public rental list and detail pages; retain fully booked listings in browse results.
- [x] Disable viewing requests at zero/paused and enforce that state again in the server viewing service without changing the normal viewing/order/payment flow.
- [x] Add unique per-user/per-listing `RentalAvailabilityWatch` records and an authenticated, rate-limited notify-me endpoint.
- [x] Queue watcher notifications only for zero-to-positive availability or a listing becoming available again; atomically claim each watch with its in-app notification.
- [x] Queue Algolia reindex events on listing creation and actual count/status changes, never on page views; register the Inngest worker.
- [x] Add a daily indexed/bounded Inngest job for 14-day landlord reminders and 30-day `availabilityUnconfirmed` marking (50 records per batch).
- [x] Add tests for derived availability state, date cutoffs, bounded jobs, notifications, and available/full/paused viewing behavior.
- [x] Apply and review the additive migration in the database configured by `.env.local`; `prisma migrate status` reports 72 migrations found and schema up to date.
- [ ] Exercise Inngest/Algolia with test credentials and confirm the configured database is the intended deployment environment.

### Phase 4 — Accommodation and stay inventory schema

- [ ] Decide stay approval mode, hotel inventory granularity, and existing-listing onboarding; these are deferred to booking/host setup.
- [x] Fix this increment's money scope to KES and nightly pricing plus a flat cleaning fee; implement accommodation, unit, rate plan, availability block, and stay booking models additively.
- [x] Add indexed half-open date availability checks and a PostgreSQL GiST exclusion constraint for overlapping PENDING/CONFIRMED bookings on a unit.
- [x] Add `getAvailableUnits` and `quoteStay`; quote uses persisted rates and guest/min/max-night validation and returns snapshot-ready price fields.
- [x] Add Vitest coverage for overlapping booking, same-day turnover, minimum nights, guest limit, and price snapshot values.
- [x] Validate Prisma schema and regenerate Prisma Client locally; run focused tests, ESLint, and diff checks.
- [x] Review and apply the additive Phase 4 migration to the Neon database configured by `.env.local`; Prisma reports the schema up to date.
- [x] The production database target was explicitly authorized for deployment by the user on 2026-10-20; the stay migrations were subsequently applied.
- [x] Add transactionally safe booking/hold creation and block mutation in the later reservation phase; quote/availability functions do not reserve inventory.

### Phase 5 — Host setup and guest discovery UI

- [x] Add the listing-type step and retain the existing long-term form; short-stay setup is available and hotel/lodging is disabled pending room inventory support.
- [x] Add stay search with dates, guests, location, and indexed filters/pagination.
- [x] Add stay detail/calendar/price breakdown UI while preserving existing rental pages and links.
- [x] Add host and guest booking management views.
- [x] Add focused UI/service coverage and a guarded host-create → guest-search → guest-booking Playwright journey.

### Phase 5 task — Guest booking flow (requested 2026-10-20)

- [x] Add a Stays tab on `/rentals` with location, date, guest count, and accommodation-kind search using bounded relational queries.
- [x] Add a stay detail route with a 60-day availability calendar, server quote breakdown, check-in/out details, and cancellation terms.
- [x] Add authenticated server-side booking creation with quote snapshots and exclusion-constraint-protected 10-minute pending holds.
- [x] Start the existing M-Pesa STK and Pesapal payment flows without changing rental viewing/payment code paths.
- [x] Verify M-Pesa STK status and Pesapal status/amount before confirming; guard status transitions for repeated callbacks and expire failed payments.
- [x] Add a bounded per-minute Inngest expiry job and confirmation email event handler using the existing Resend helper.
- [x] Add guest and host booking lists, cancellation policy snapshots, ownership checks, and policy timing checks.
- [x] Add focused tests for overlap conflicts, own-listing booking rejection, payment verification/failure/replay, and hold expiry.
- [x] Add a transactional REQUIRED refund record for paid cancellations and manual admin processing with provider reference and note.
- [x] Apply the Phase 4 migration to the authorized Neon database; run provider sandbox callbacks and Playwright booking journey in non-production remain pending.
- [x] Add hotel room-type quantity and multi-room booking in Fix E.

### Phase 6 — Reservation, payment, and operations

- [x] Implement server-calculated quotes and immutable booking price snapshots.
- [x] Implement exclusion-protected expiring holds and confirmed booking state transitions.
- [x] Integrate through existing M-Pesa/Pesapal provider paths without changing existing viewing payments.
- [x] Make callbacks repeat-safe; handle payment failure and hold expiration with conditional state updates.
- [x] Add manual stay cancellation refund records and admin processing; no provider API is called.
- [ ] Complete full operational monitoring.
- [x] Add bounded stale M-Pesa attempt reconciliation and manual-review state for ambiguous or mismatched payments.
- [ ] Perform launch/readiness review before production rollout.

### Audit Fix A — Atomic blocks and payment recovery (requested 2026-10-20)

- [x] Read the full rentals/stays specification, progress, Prisma schema, affected payment/booking/callback/Inngest files, and the Next.js 16 Route Handler guide before editing.
- [x] Lock the accommodation unit row before hold availability checks; check blocks and active bookings in the same transaction.
- [x] Add database triggers that reject block/active-booking conflicts in both write directions and serialize through the unit lock.
- [x] Add unique payment attempts before provider initiation and unmatched callback storage/recovery for M-Pesa and Pesapal.
- [x] Compare M-Pesa booking snapshots against provider STK-query amount; persist verified amount, flag/log mismatch or late payment for manual review, and preserve holds during review.
- [x] Fail closed in production when callback IP allowlist/secret/signature is missing; allow unset configuration only outside production.
- [x] Keep ambiguous provider initiation outcomes from expiring holds; query known references before deciding settlement, and reconcile stale M-Pesa attempts through a bounded Inngest job.
- [x] Add focused blocked-date, callback-before-reference, repeated-callback, provider-amount, production-config, and late-payment unit coverage.
- [x] Add an opt-in real PostgreSQL concurrency/trigger integration test guarded by `STAY_CONCURRENCY_TEST_DATABASE_URL` and a test-database-name check.
- [x] Prisma validation, focused unit tests, lint, and `git diff --check` pass locally.
- [ ] Run the real concurrent/trigger integration tests against an isolated migrated test database; they were skipped because no `STAY_CONCURRENCY_TEST_DATABASE_URL` was configured.
- [x] Apply the additive migration to the authorized Neon database; confirm the M-Pesa sandbox STK query response supplies an amount field and callbacks carry the configured signature/IP remains pending.

### Audit Fix B — Unused legacy rental action removal (resolved 2026-10-20)

- [x] Search the application and repository for imports/invocations of the legacy action exports; no callers were found.
- [x] Verify the legacy Prisma delegates were used only by that action module and that `prisma/schema.prisma` has no `Property`, `Unit`, or `ViewingBooking` models.
- [x] Remove the stale architecture debt entry and clarify similarly named standalone examples in the production-readiness document.
- [x] Delete the unused action module with user approval; the supported Product-based rental viewing flow remains in place.
- [x] Re-audit on 2026-10-20 after a repeated FIX B request: the action file remains absent, no module/export references or legacy Prisma delegate usages remain, and no additional code change was needed.
- [x] Run the requested checks and record outcomes: `npx tsc --noEmit` failed on `tsconfig.json` TS5103 (`ignoreDeprecations` value); `npm run lint` failed on the existing restricted Prisma import in `app/api/search/route.js` (13 warnings); `npm test` had 25 failures, 622 passes, and 2 skipped tests across unrelated fundraising, Pesapal routing, service booking, provider configuration, and browser-storage suites; `npm run build` failed while Turbopack attempted to spawn a parser process and bind a port for `instrumentation-client.ts` and `instrumentation.ts`, including on an approved outside-sandbox retry. No reported failure references the removed action.

### Audit Fix C — Manual stay cancellation refunds (requested 2026-10-20)

- [x] Add additive `StayRefundStatus` and one-to-one `RefundRecord` schema with amount, reason, provider reference, admin note, processor, timestamps, and REQUIRED default.
- [x] Calculate cancellation cutoff from the booking's stored policy snapshot, accommodation timezone, and local check-in time; eligible guest and host cancellations refund the stored total snapshot.
- [x] Cancel confirmed bookings and create the REQUIRED refund record under the same booking-row lock and transaction; keep pending unpaid cancellations refund-free and prevent release during unresolved payment attempts.
- [x] Add an authenticated, rate-limited admin queue and mark-completed action that records a manual provider reference and note without calling a provider API.
- [x] Show refund status in guest/host booking view and replace the previous message that refunds were not recorded.
- [x] Add policy boundary, timezone/DST, half-open date, unpaid cancellation, repeated cancellation, admin authorization, and manual completion tests.
- [x] Validation passed: `npx prisma validate`, `npx prisma generate`, focused Vitest (37 tests across 3 files), touched-file ESLint, and `git diff --check`.
- [x] Apply the additive refund migration to the authorized Neon database; confirm admin processing and provider reconciliation procedures before production rollout remains pending.

### Audit Fix D — Short-stay host listing and search (requested 2026-10-20)

- [x] Re-read this specification, progress, the Prisma schema, touched rental/stay files, upload helper, and the Next.js 16 Route Handler/forms/Playwright guides before implementation.
- [x] Add safe-default `Accommodation.beds`, `Accommodation.amenities`, and nullable `Accommodation.houseRules`, plus positive-bed constraint and GIN amenities / nightly-price indexes in additive migration `20261020210000_add_stay_listing_details`.
- [x] Add the long-term / whole-place listing choice; keep the existing long-term form and hide hotel creation behind a disabled option.
- [x] Add mobile-first short-stay create/edit using existing ImageKit auth/upload, with server validation for details, occupancy, time zone/times, rates, policy, amenities, and stay bounds.
- [x] Derive host identity from Clerk and scope listing reads/edits/calendar mutations to that user's Store.
- [x] Lock the unit before checking active booking overlaps and creating blocks in the same transaction; scope unblock operations to the owned unit and rely on Fix A database triggers as a second guard.
- [x] Add indexed database filters and UI controls for nightly-price range and selected amenities; keep public results paginated.
- [x] Keep date-based stays out of long-term public discovery, the long-term dashboard, and the viewing lookup path.
- [x] Add focused service/search/legacy-separation tests and an opt-in non-production host-create → guest-search → payment-hold Playwright journey.
- [x] Validation: Prisma validation/generation passed, touched-file ESLint passed, 33 focused tests passed, Playwright spec loaded and skipped all 3 browser projects without explicit non-production/sandbox settings, and `git diff --check` passed.
- [ ] Run the Playwright journey with owner/guest Clerk states and M-Pesa sandbox credentials against a verified non-production database.
- [x] Apply migration `20261020210000_add_stay_listing_details` to the authorized Neon database; non-production Playwright/provider verification remains pending.
- [ ] Production build remains blocked by Turbopack failing to spawn/bind while parsing the pre-existing `instrumentation-client.ts` and `instrumentation.ts`, including on an outside-sandbox retry.

### Audit Fix E — Hotel room-type quantities (approved 2026-10-20)

- [x] Obtain approval for count-based reservations on each room-type unit, serialized by unit-row locks and checked for every night in the half-open date interval.
- [x] Add safe-default `AccommodationUnit.quantity`, `StayBooking.rooms`, and `AvailabilityBlock.quantity` fields; add database checks requiring values >= 1.
- [x] Add additive migration `20261020220000_add_stay_room_quantities`; replace the one-booking exclusion constraint and reject-any-overlap triggers with capacity-aware guards for booking, block, and quantity reduction writes.
- [x] Keep booking hold creation and block creation inside transactions that lock the unit row before checking per-night capacity.
- [x] Calculate multi-room totals from persisted rate × nights × rooms; charge the existing flat cleaning fee once per booking.
- [x] Enable hotel room-type listing with a room quantity; show bounded per-night remaining inventory in the host dashboard and allow quantity-sized blocks.
- [x] Add room-type selection, per-night calendar availability, room-count checkout, and room-count display in the guest booking list.
- [x] Add unit tests for server quoted multi-room totals, stored `rooms`, and capacity checks; add real PostgreSQL integration cases for last-room concurrency, multi-room reservation, and blocks reducing inventory.
- [x] Validation: Prisma schema validation/generation and focused unit tests passed (30 passed); the opt-in PostgreSQL integration suite skipped because `STAY_CONCURRENCY_TEST_DATABASE_URL` is not configured.
- [x] Apply migration `20261020220000_add_stay_room_quantities` to the user-authorized Neon database; run the real concurrency/trigger tests against isolated PostgreSQL remains pending.
- [ ] Run the hotel create → guest room selection → sandbox payment journey against a verified non-production environment.

## Decisions made

- The current `Product` rental representation, `Order`/`OrderItem`, `BookingSlot`, and request-a-viewing flow are existing production behavior to preserve.
- Short stays and hotel reservations should have a separate date-based booking domain rather than repurposing viewing requests.
- Phase 4 starts with one physical whole-place `AccommodationUnit` per short-stay home; Fix E extends the same model to quantity-backed hotel room types. Availability is checked per night over `[checkIn, checkOut)`. Active means `PENDING` or `CONFIRMED`; pending holds block until changed to `EXPIRED`.
- `Product` can remain the marketplace-facing listing identity; accommodation-specific data is proposed as optional related models.
- Short-stay host setup uses one whole-place unit, with `beds` default 1, amenities default empty, and nullable house rules; hotel setup remains disabled until multi-room inventory is implemented.
- No dependencies are approved for addition.
- LIMITED means a positive configured count below the declared total; FULLY_BOOKED is zero. Stale reminders and notices are in-app notifications. Inngest batch size is 50; the daily reminder schedule is 07:00 UTC.
- Phase 3 Algolia indexing uses the existing Algolia dependency and requires server-only `ALGOLIA_APP_ID`, `ALGOLIA_ADMIN_API_KEY`, and `ALGOLIA_RENTALS_INDEX` configuration.
- The app handles real payments; booking availability and payment state must be enforced server-side and atomically.
- Stay bookings are instant-book after verified provider payment, require Clerk sign-in, and create 10-minute holds. Failed payments expire the hold; callback status updates are conditional and repeat-safe.
- `StayBooking.cancellationPolicySnapshot` freezes the property policy at hold creation. FLEXIBLE permits cancellation strictly before local check-in, MODERATE through the local five-day cutoff, and STRICT through the local fourteen-day cutoff. Eligible guest and host cancellations create full-snapshot refund records for manual processing.

## Known issues / risks

- Long-term inventory is a manual landlord-maintained counter. Future automatic lease/reservation transitions must be designed to update it atomically before they are connected to this count.
- The migrations were applied to the configured Neon database `neondb` through `.env.local`. The user explicitly authorized production deployment on 2026-10-20. Do not run database-writing integration tests against this production target.
- The Playwright tests skip unless `PLAYWRIGHT_ALLOW_DB_WRITES=1`, `PLAYWRIGHT_RENTAL_ID`, `PLAYWRIGHT_RENTAL_OWNER_STATE`, and `PLAYWRIGHT_RENTAL_OTHER_STATE` are set for a non-production environment.
- The local Playwright browser executable is missing, so the guarded spec was run with all six project cases skipped; install/configure the browser in the test environment to execute them.
- Stay refunds are now recorded atomically and processed manually from the admin queue. No automated provider refund API is configured.
- At that stage, Fix E's capacity triggers still needed isolated PostgreSQL verification; the latest Fix H verification below records the completed test-branch run.
- `RESEND_API_KEY` enables stay confirmation emails. Without it, confirmation succeeds but email delivery is skipped.
- M-Pesa checkout requires a whole-KES total; fractional totals require Pesapal.
- Active pending stay rows remain date-blocking even after `holdExpiresAt` passes until a later expiry job changes their status to `EXPIRED`.
- Stay holds and host blocks lock the unit row and use per-night capacity checks; the Fix E migration replaces the old exclusion rule with database capacity guards. Expired pending rows release only after the bounded expiry job updates their status.
- Existing rental products do not necessarily have enough data to classify them automatically as long-term, short-stay, or lodging listings.
- Instant booking versus host approval, fee/tax handling, and currency support remain product decisions; cancellation cutoffs and manual refund handling are documented in `SPEC.md`.
- Vercel Hobby resource limits favor indexed bounded queries and avoiding per-listing background work.
- Availability events are sent after the database change; if Inngest enqueueing fails, the persisted count/status remains correct and the failure is logged, but there is no transactional outbox to guarantee automatic re-enqueue. Configure `INNGEST_EVENT_KEY` and monitor Inngest delivery.
- The new daily job emits in-app reminders. Email/SMS delivery for availability reminders was not requested or added.
- The block/payment capacity triggers are exercised by the completed isolated PostgreSQL suite recorded below.
- The STK-query amount response shape must be confirmed in the Safaricom sandbox. If the provider response omits the amount, successful payments intentionally remain pending for manual review instead of being confirmed.
- Production M-Pesa callbacks now fail closed unless `MPESA_IP_ALLOWLIST` and `MPESA_CALLBACK_SECRET` are set and a valid signature is supplied. Confirm the production callback delivery path can provide that signature before enabling the new requirement.
- If an M-Pesa initiation times out before returning a checkout reference, the booking and hold are flagged for manual review because the payment cannot be safely queried by reference. The callback is retained as unmatched if it later arrives.
- The prior short-stay Playwright flow required an M-Pesa sandbox phone. The current mock-only journey uses a guarded test-database runner and the existing settlement path; provider sandbox testing remains a separate pending task.

## Current task record

- Replaced the Phase 1 blocker with an additive `Product` inventory schema/migration, server-side `updateAvailability`, and a mobile-first landlord controls page.
- New rentals ask for a total-unit count and initialize all declared units as available. Existing listings remain unconfigured until the landlord enters explicit totals and current availability.
- Added a database invariant, owner-scoped conditional updates, paused-listing filtering, and a versioned public rental cache key for bounded invalidation.
- Added Vitest count/owner/concurrency coverage and Playwright landlord happy-path/unauthorized cases.
- Playwright targets the listing by ID, and the integration tests restore the original count after the happy-path increment.
- Phase 3 adds public availability signals, watcher registration, Algolia event indexing, and scheduled landlord reminder/unconfirmed processing; no stay booking model or payment behavior was added.
- Validation for this task: Prisma schema validation passed; targeted Vitest passed (14 tests); targeted ESLint passed; `git diff --check` passed. Prisma Client was regenerated locally. Tests produced expected Inngest event-key errors from exercised writes because this local environment has no `INNGEST_EVENT_KEY`; those writes remain successful and log queue failure.
- Migration task: reviewed both migration SQL files, found only the two rentals migrations pending, applied them to the configured Neon database using `prisma migrate deploy`, and verified `prisma migrate status` reports the schema up to date.
- Remaining Phase 2/3 verification: provision the landlord storage states and rental ID on a non-production environment, then exercise Playwright, Inngest, and Algolia.
- Phase 4: added separate Accommodation/AccommodationUnit/RatePlan/StayBooking/AvailabilityBlock schema and migration; `BookingSlot` is untouched. Quote and indexed date availability helpers plus five focused tests are in `modules/stays` and `tests/unit/stay-inventory.service.test.js`.
- Phase 4 validation: Prisma validation passed, 5 focused tests passed, and ESLint passed. Architecture check reported four pre-existing violations in `app/api/search/route.js` and Phase 1–3 unit tests; this task did not edit those files. Prisma Client has been regenerated locally; the stay migration was subsequently applied to the configured Neon database.
- Phase 5 guest booking: added stays search/detail/calendar/quote UI, authenticated hold and checkout endpoints, existing M-Pesa/Pesapal provider integration, verified repeat-safe callbacks, bounded Inngest hold expiry, guest/host booking lists, policy snapshots, and confirmation email event handling.
- Phase 5 validation: focused inventory and booking unit tests passed (14 tests); ESLint and JavaScript syntax checks passed for the touched files; Prisma schema validation passed. The Next.js 16 Route Handler guide was read before adding route handlers. Vitest prints the repository's existing native-config `__dirname` warning.
- Phase 5 rollout: no provider request was made and no dependency was added. Non-production provider/e2e verification remains pending. The block/payment and refund migrations were subsequently deployed with user authorization; see the Fix E record for deployment verification.
- Migration follow-up: applied `20261020150000_add_short_stay_models`; Prisma reported all 73 migrations applied and schema up to date. Regenerated Prisma Client. The user later explicitly authorized production deployment of pending stay migrations.
- Fix E: hotel inventory uses one `AccommodationUnit` per room type and a `rooms` count on each booking, preserving one payment/refund record per reservation. Stay holds check per-night remaining capacity inside a transaction after locking the unit row; database capacity guards serialize booking and block writes and replace the quantity-one exclusion constraint. Checkout accepts multiple rooms, and host/guest calendars calculate rooms remaining per night after active bookings and blocks. The additive migration adds `quantity` (default 1) with a `quantity >= 1` check, plus positive booking/block count checks. Targeted validation: 31 Vitest tests passed, 4 opt-in PostgreSQL tests skipped because `STAY_CONCURRENCY_TEST_DATABASE_URL` is not configured; Prisma schema validation and targeted ESLint passed. The Fix E migration and three preceding stay migrations were applied to the production-configured database with user authorization; `prisma migrate status` confirmed the schema is up to date. The skipped last-room concurrency, multi-room, and block-capacity cases still need execution against an isolated PostgreSQL test database.
- Fix F: confirmed the hold-expiry index `StayBooking_status_holdExpiresAt_idx` already exists in Prisma schema and deployed migration `20261020170000_stay_payment_reconciliation_and_block_guards`. Added 20-second Redis stay-search caching with versioned invalidation after successful booking/hold creation and status changes, host block create/delete, and host listing/rate/inventory changes. Search bounds page to 1,000 and page size to 24, uses the deployed `pg_trgm` GIN index migration `20261020230000_fix_f_stay_search_indexes` for indexed location substring search, and returns only room types with availability for requested dates. Added API pagination/cache tests, cache TTL/version tests, date-only timezone coverage, and PostgreSQL concurrency cases for block-versus-hold and the hotel's last room. Validation: 55 targeted Vitest tests passed; 6 PostgreSQL integration cases skipped because no isolated `STAY_CONCURRENCY_TEST_DATABASE_URL` is configured; Prisma schema validation, ESLint, and `git diff --check` passed. The Playwright stay journey was run across three projects; all 3 were safely skipped because its non-production credentials and explicit database-write/sandbox confirmations were not configured. The user authorized deployment and Prisma confirmed the migration was applied.

### Audit Fix G — Stay duration/future caps and legacy slot authorization (requested 2026-10-20)

- [x] Re-read `SPEC.md` and `PROGRESS.md`; use shared `MAX_STAY_NIGHTS = 90` and a two-year future-date horizon.
- [x] Validate stay ranges before database work in quote, search, availability reads, hold creation, and host block creation; cap host rate-plan minimum and maximum nights at 90.
- [x] Add database triggers that reject stay bookings and blocks over 90 nights before capacity loops, protect quantity-reduction scans from oversized historical allocations, normalize existing rate-plan limits above 90, and prevent future rate-plan bounds above 90.
- [x] Share the rental visibility/availability and owner check between the paid viewing request and legacy slot request without changing the paid viewing order/payment behavior.
- [x] Add tests for ten-year requests across stay range entry points, exactly 90 versus 91 nights, the future horizon, paused/full listings, owner self-booking on legacy slots, and direct database guard writes.
- [ ] Validate migration `20261020233000_fix_g_stay_length_limits` against an isolated PostgreSQL database; do not apply it to the production-configured database without explicit authorization.
- Validation: 54 focused Vitest tests passed; 7 opt-in PostgreSQL integration cases skipped because no isolated `STAY_CONCURRENCY_TEST_DATABASE_URL` is configured. Prisma validation, touched-file ESLint, and `git diff --check` passed. The Fix G migration has not been applied; database-trigger integration remains pending.

### Audit Fix H — Isolated stay integration safety and verification (requested 2026-10-20)

- [x] Make the dedicated integration runner load only the ignored `.env.test`, verify its explicit endpoint allow-list, compare it with application database URLs already present in the process environment, strip application/PG connection settings from its child, and redact database URLs/hosts from child output.
- [x] Add a test-database-only Prisma migration-status command; it forces Prisma to use the allow-listed test URL and prevents Prisma dotenv loading from reading application env files.
- [x] Make the PostgreSQL integration suite fail loudly when its test URL or allow-list is missing/invalid or collides with an application database endpoint; remove silent skip behavior.
- [x] Give every database integration case its own uniquely tagged users, store, listing, accommodation, and room type. Cleanup is scoped to those fixture IDs in `finally`, including partial fixture setup.
- [x] Add integration coverage for simultaneous last-room guests, host-block-versus-hold races, quantity-reduction refusal, 90 versus 91 nights, ten-year allocations, the two-year database horizon, multi-room holds, and block capacity.
- [x] Add a new migration, `20261020241000_fix_h_database_stay_horizon`, to enforce the two-year horizon at the database allocation trigger without changing an earlier migration. It follows the pending Fix G directories.
- [x] Add [SANDBOX-CHECKLIST.md](./SANDBOX-CHECKLIST.md) with manual Daraja/Pesapal sandbox steps and expected booking, payment-attempt, unmatched-payment, and refund states.
- [x] Verify all six Fix E/F capacity/locking scenarios and the new date-guard scenarios in the full integration suite.
- [x] Approve and remove the empty duplicate Fix G directory `20261020240000_fix_g_stay_length_limits`; the remaining Fix G/H migration order is `20261020233000` then `20261020241000`.
- [x] Deploy Fix G and Fix H through the allow-listed test-only runner after explicit approval; no production URL was loaded by the test commands.
- [x] Re-run `npm run db:stay-test-status`: 80 migrations found and the test schema is up to date.
- [x] Re-run `npm run test:stay-integration`: all 15 cases passed; `npm run db:stay-test-cleanup-check` reported `leftoverFixtureRowCount=0`.
- [x] Diagnose the two payment settlement unit failures as leaked mock implementations: `vi.clearAllMocks()` retained prior mock implementations. `vi.resetAllMocks()` now resets them, and the successful-settlement fixture uses a relative unexpired hold. Focused stay booking/inventory/mock-mode tests pass (37 tests).
- [x] Reduce hold-creation work from six to four application SQL round trips by reusing the quote's ownership read and removing a redundant ORM unit lookup before availability SQL. Reduce block creation from five to four round trips by removing the redundant availability ORM lookup.
- [x] Add a test-only mock payment path that creates an M-Pesa-typed payment attempt and uses `settleMpesaStayPayment` with a deterministic verifier. The route refuses mock mode in production or unless app/test URLs match the explicit host allow-list; mock mode rejects real-provider selection.
- [x] Add an isolated Playwright runner that reads only `.env.test` and the exact two-key `.env.stay-playwright` Clerk configuration, excludes all root `.env*` files from its temporary project mirror, and passes only the test database URL to the app/test processes.
- [ ] Complete the browser journey. The ignored Clerk-only `.env.stay-playwright` and host state are present. Headless disposable guest capture succeeded, but the journey stopped at the first host page after a test-branch Prisma connection timeout; the follow-up run was blocked by a Clerk development API error while provisioning a replacement guest. The runner deletes its disposable guest and state on failure. The failure screenshot is retained under `~/.cache/nexafriqa-stay-e2e/test-results/stay-host-to-booking-host--a01cc-cellation-requires-a-refund-desktop-chrome/`; the trace was removed to avoid retaining authenticated session data. No production database file was loaded.
- [ ] Complete manual Daraja and Pesapal sandbox runs. See `SANDBOX-CHECKLIST.md`; no provider sandbox credentials or real/sandbox payments were used here.

### Latest Fix H Part 2 verification (2026-10-20)

- The test-only runner reported 80 applied migrations and no pending migrations.
- PostgreSQL integration: 15/15 passed. The suite covers simultaneous last-room guests; block-vs-hold race; both directions of block/booking trigger protection; multi-room capacity; blocked-room quantity; refusing quantity reduction below active bookings; exactly 90 nights accepted; 91 nights rejected for bookings/blocks; ten-year booking/block rejection; rate-plan 90-night maximum; two-year horizon for bookings/blocks; and an instrumented statement-count check.
- Cleanup check: `leftoverFixtureRowCount=0`.
- Focused unit tests: 38 passed across booking settlement, inventory, and mock-mode guard tests.
- The 90-night and date-horizon checks are enforced by database triggers; date guard triggers run before per-night capacity triggers, preventing overlong input from entering their loops.
- Instrumented counts show four application SQL statements per hold or block transaction (six `pg` client query calls including transaction control). Before query consolidation, the hold produced 12 Prisma SQL events and the block six. The per-night capacity trigger also executes internal SQL on the server, but those are not separate client round trips. No slow single SQL statement or missing index was measured; the existing booking and block indexes cover the unit/status/date filters. The earlier 5-second failures were cumulative remote-branch latency; transaction timeout remains 15 seconds after reducing the repeated relation-loading queries.
- The mock E2E journey is implemented but not executed. Copy only `CLERK_SECRET_KEY` and `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` from the development configuration into `.env.stay-playwright`; never load `.env.local` or copy database values. Then run `npm run test:stay-e2e -- auth host`, `npm run test:stay-e2e -- auth guest`, and `npm run test:stay-e2e -- test --confirm-test-database-writes`. Log in manually in each opened browser with separate test users. Auth state and traces are stored outside the repository under `~/.cache/nexafriqa-stay-e2e/`.
- This task did not connect to, query, or modify production. The runner loads only `.env.test` and `.env.stay-playwright`; it does not read `.env.local`, `.env.production`, or any other env file. The Clerk file is strictly limited to those two keys.
- Browser follow-up: the disposable guest ticket flow was changed to headless Playwright so it can save an isolated guest state without exposing a Clerk callback URL. Its capture passed, but the full journey did not: the first app-side `Store.findUnique` failed with `ETIMEDOUT`, leaving the host page unauthorized. A subsequent Clerk disposable-user creation returned `unexpected_error`; the runner cleaned up the disposable user/state. The test child now sets a 30-second database connection timeout and the E2E test prewarms its own test-only Prisma pool, but these latest changes remain unverified because Clerk provisioning is blocked. The failed screenshot remains in the private E2E cache; its trace was removed because it could contain authenticated session data. Latest post-run integration fixture check returned `leftoverFixtureRowCount=0`.
