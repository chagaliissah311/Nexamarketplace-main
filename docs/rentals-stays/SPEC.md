# Rentals and Stays Specification

**Status (2026-10-20):** On the explicitly allow-listed test branch, Fix G and Fix H are applied through the guarded runner; `prisma migrate status` reports 80 migrations and an up-to-date schema. All 15 PostgreSQL stay integration tests pass, including capacity races, transaction query-count verification, quantity-reduction refusal, 90-night limits, and the two-year horizon. The latest tagged-fixture cleanup check reports zero. The production-impossible mock payment path and safe Playwright runner are implemented. The browser journey was attempted but did not pass: the local app's initial test-branch query timed out, and later disposable Clerk guest provisioning returned a development API error. The runner now gives test-only database connections a longer connect window; that updated configuration remains unverified because guest provisioning is blocked. The failure screenshot is retained under `~/.cache/nexafriqa-stay-e2e/test-results/`; the trace was removed to avoid retaining authenticated session data. Manual Daraja/Pesapal sandbox checks remain outstanding. No real payment API was called and no production database URL was loaded.

## Goal

Extend the Rentals area to support three offer types:

1. **Long-term homes:** landlords manage how many comparable units are available; prospective tenants can still request a viewing using the current flow.
2. **Short stays:** Airbnb-style whole homes or private rooms, booked for a date range and guest count.
3. **Hotels and lodgings:** room types with a finite quantity of rooms bookable by date range.

Keep all existing rental `Product` records, current viewing requests, and existing payment behavior working. Add the new capability alongside them and migrate existing data only with a safe, reversible, additive approach.

## Current application model (verified)

- `Product` is the current rental listing record and uses `category: MainCategory`, including `KENYAN_RENTAL_HOUSES`.
- Rental related existing `Product` fields include `name`, `description`, `mrp`, `price`, `images`, `isAvailable`, `location`, `bedrooms`, `bathrooms`, and `viewingFee`.
- Long-term rental inventory uses nullable `Product.totalUnits`, `Product.availableUnits`, and `Product.availabilityUpdatedAt`, plus `Product.availabilityPaused` (default `false`). Existing `isAvailable` retains its prior meaning and behavior.
- `Order` and `OrderItem` are existing commerce/payment records; preserve their current behavior.
- `BookingSlot` has `productId`, optional `orderId`, `startDate`, `endDate`, `status`, optional `buyerId` and `note`. It is currently part of the viewing/booking area and must not be repurposed in a way that changes existing viewing behavior.
- Current public rentals UI is `app/(public)/rentals/page.jsx`, with detail page `app/(public)/rentals/[id]/page.jsx`. Existing viewing requests are handled by the current rental booking flow.

## Product and UX requirements

### Browse and discovery

- Keep `/rentals` as the entry point, with clear choices for **Long-term homes** and **Stays**. Stays can filter or segment into **Short stays** and **Hotels & lodgings**.
- Long-term results show monthly price, location, bedrooms, and remaining units where the landlord chooses to disclose them. Keep “Request a viewing” and its current flow intact.
- Stay search accepts check-in, check-out, guest count, location, accommodation kind, a nightly price range, and amenities. Price filtering uses an indexed `RatePlan.nightlyPrice`; amenity matching uses a GIN-indexed array. Results stay paginated and bounded.
- Result cards clearly identify monthly versus nightly pricing and show availability-relevant information.
- The stay detail page presents images, amenities, occupancy, house rules, check-in/out times, cancellation terms, date availability, and a server-calculated price breakdown before a guest confirms.
- The booking UI shows explicit booking state and payment state. Prevent accidental duplicate submissions and explain unavailable dates or expired holds.

### Host and landlord management

- Listing setup asks what is offered: long-term rental, whole place (short stay), or hotel/lodging room type. Hotel room types have a managed room quantity.
- Long-term landlords can set and update a non-negative units-available count. Existing viewing requests remain available regardless of whether this inventory control is enabled for a legacy listing.
- Short-stay hosts create and edit an entire-place listing with title, location, photos, bedrooms, beds, bathrooms, max guests, nightly price, cleaning fee, min/max nights, check-in/out, cancellation policy, amenities, and house rules. Photos use the existing ImageKit upload authorization flow.
- Hosts manage blocked dates and quantities; block creation locks the unit and checks active bookings and existing blocks in the same transaction. Overlapping bookings and blocks are allowed only when their per-night combined allocation does not exceed unit quantity. Owners can remove their own unit's blocks.
- Hotel/lodging operators manage room types, capacity, room count, and rate rules.
- Hosts can see reservations, their dates, guest count, payment state, and cancellation state. Guests can see and manage their own bookings under the allowed policies.

## Data model

Keep `Product` as the existing marketplace/listing identity and add an optional accommodation relation, rather than changing the meaning of all products.

### `Accommodation` (Phase 4 schema, extended for host listings)

One optional accommodation profile for a `Product`.

- `productId` (unique relation to the existing `Product`)
- `type`: `LONG_TERM`, `SHORT_STAY`, or `HOTEL`; newly created profiles default to `SHORT_STAY`.
- `timezone` defaults to `Africa/Nairobi`; `checkInTime` and `checkOutTime` are optional strings.
- `cancellationPolicy`: `FLEXIBLE`, `MODERATE`, or `STRICT` (default `FLEXIBLE`).
- `maxGuests` defaults to one and is database constrained to a positive value.
- `beds` defaults to one and is constrained to a positive value. `amenities` is a PostgreSQL string array defaulting to empty; `houseRules` is nullable text. A GIN index supports amenity filtering.

### `AccommodationUnit` (Phase 4 schema)

The reservable inventory class. A whole short-stay home can be one unit with inventory one; a hotel room type can represent several equivalent rooms; a long-term listing can represent comparable available homes.

- Relation to `Accommodation`, unit name (default `Entire place`), and active flag.
- A whole-place stay is represented by one reservable unit with quantity one. A hotel room type is one reservable unit with a managed `quantity >= 1`; existing rows retain quantity one.
- Indexed by accommodation and active status.

The exact count strategy (stored available count versus derived total minus active reservations) must be selected and documented before implementation. Whichever strategy is selected must support a conditional atomic update or transaction to prevent negative counts and overselling.

### `RatePlan` (Phase 4 schema)

One rate plan per unit stores `nightlyPrice`, `cleaningFee`, `minNights`, optional `maxNights`, and KES currency. The database constrains non-negative prices, valid night bounds, and KES. `minNights` and `maxNights` cannot exceed the shared `MAX_STAY_NIGHTS` limit of 90; a rate plan may impose a lower maximum. Seasonal/weekday overrides remain deferred. Do not accept the final price from browser input.

### `StayBooking` (Phase 4 schema)

A distinct model separate from `BookingSlot`, with guest/unit, date-only check-in and check-out, guests, reserved room count (`rooms`, default one), status, `holdExpiresAt`, payment reference, KES price snapshot fields and night count. `cancellationPolicySnapshot` copies the accommodation terms at hold creation, defaulting existing rows to `FLEXIBLE`. `checkOut` is exclusive. Per-night aggregate capacity guards replace the Phase 4 one-booking exclusion rule and serialize through the locked unit row. Expired payment holds remain blocking until status changes to `EXPIRED`.

`paymentReviewRequired` keeps a pending booking hold active when payment amount or timing needs operator review. `StayPaymentAttempt` stores a unique local reference before provider initiation, the provider reference once returned, the provider-verified amount, the nullable payment destination used for M-Pesa, and reconciliation state. `UnmatchedPayment` records callbacks that arrive before a provider reference can be matched; callback amounts are retained only as untrusted callback metadata.

`RefundRecord` is a one-to-one relation to `StayBooking` with a positive KES amount, `REQUIRED`/`PENDING`/`COMPLETED`/`FAILED`/`MANUAL` status, optional external provider reference, reason, created/processed timestamps, and optional admin note and processor ID. A unique booking relation allows at most one refund record per cancelled paid stay.

### `AvailabilityBlock` (Phase 4 schema)

Date-only ranges that hosts block for maintenance or personal use, associated with an accommodation unit and optionally carrying a reason. Each block has a positive quantity defaulting to one. Availability checks subtract overlapping block quantities and pending/confirmed booking room counts, per night, using exclusive checkout semantics. Booking creation locks the unit row, then checks capacity inside the same transaction before insertion. Database triggers on booking, block, and quantity-reduction writes enforce aggregate capacity for writes that bypass the service.

Stay inventory service contract: `getAvailableUnits(unitId, checkIn, checkOut)` validates date-only inputs and returns the minimum rooms left on any night in `[checkIn, checkOut)`. `quoteStay(unitId, checkIn, checkOut, guests, db, rooms)` reads the persisted rate plan and accommodation limit, validates min/max nights and guests per room, and calculates KES totals in integer cents. A single shared `MAX_STAY_NIGHTS = 90` limit applies to quotes, search, availability reads, holds, and host blocks; check-in and check-out dates also cannot be more than two years ahead. Nightly subtotal is rate × nights × rooms; the flat cleaning fee is charged once per booking. The function quotes only; it does not reserve inventory or create a booking.

### Long-term count inventory

Phase 1 adds nullable `Product.totalUnits`, `Product.availableUnits`, and `Product.availabilityUpdatedAt`, plus `Product.availabilityPaused` with a safe `false` default. The migration does not backfill unit counts for old records. Existing listings remain unconfigured until the landlord explicitly enters both the total and currently available counts. New rental creation asks the landlord for `totalUnits` (1–10000) and initializes `availableUnits` to that declared total.

The count strategy is a stored counter: `totalUnits` is the landlord-declared maximum, and `availableUnits` is the landlord-maintained current count. PostgreSQL enforces `totalUnits > 0` and `0 <= availableUnits <= totalUnits` whenever counts are configured. `updateAvailability` scopes writes to the authenticated landlord's store and uses conditional `updateMany` writes with the expected current values for count changes, so concurrent edits cannot cross bounds or silently overwrite a stale increment/decrement. Conflicts return an error for refresh/retry. This is a manual long-term availability count, not an automatic lease reservation counter.

`availabilityPaused` hides the listing from public rental discovery without changing the existing `Product.isAvailable` status. It does not alter the existing viewing request, `BookingSlot`, `Order`/`OrderItem`, `Product.price`, or payment flows. The public browse UI displays the remaining count only when a listing has configured inventory.

### Public availability, reminders, and notify-me requests

- Public rental cards and details keep fully booked listings visible and show **Fully booked** when configured `availableUnits` is zero.
- **LIMITED** is derived when configured `availableUnits` is greater than zero and less than `totalUnits`; the UI says **Only N left**. A count equal to `totalUnits` is **AVAILABLE**. `availabilityPaused` or the existing `isAvailable: false` status is **PAUSED**.
- Viewing requests are disabled in the UI and rejected by the existing server flow when a listing is paused, existing `isAvailable` is false, or configured `availableUnits` is zero. The existing request, order, and payment flow is otherwise unchanged. Fully booked listings are not filtered from public discovery.
- `RentalAvailabilityWatch` stores one row per `userId` and `productId` (database unique constraint). Re-requesting after a prior notice resets `notifiedAt`. The user ID comes from Clerk on the server. Availability notifications are in-app `Notification` records.
- A zero-to-positive count transition queues a watcher-notification event. Returning a listing from paused/unavailable to available with a positive count also queues pending watchers. Notifications are processed in batches of 50 and claimed atomically with notification creation.
- Listing creation and actual availability count/status changes enqueue an Inngest Algolia reindex event; page views never trigger indexing. `ALGOLIA_APP_ID`, `ALGOLIA_ADMIN_API_KEY`, and `ALGOLIA_RENTALS_INDEX` are server-only configuration.
- A daily 07:00 UTC Inngest job handles at most 50 stale configured listings per batch. At 14–30 days since `availabilityUpdatedAt`, it queues an in-app landlord reminder once per availability cycle. At 30 days it marks `availabilityUnconfirmed`; a landlord count edit or confirmation clears that flag and reminder marker. Null legacy counts/dates are not inferred or processed.

## Booking, money, and safety rules

- Treat all browser-submitted prices, totals, availability, owner IDs, and payment status as untrusted.
- Authenticate with Clerk on the server. Resolve the acting user from Clerk and verify they own the listing before changing listing inventory, rates, availability, or booking state.
- Calculate prices and fees on the server from persisted rate rules. Persist a booking price snapshot for auditability.
- Check and reserve availability atomically. Concurrent requests must not overbook dates/units; unit counts must never become negative.
- Use expiring holds while payment is pending; release inventory atomically on expiration/failure. Confirm only on verified provider callbacks. Callback handling must be idempotent and preserve current M-Pesa/Pesapal/PayHero behavior for existing flows.
- Stay checkout is instant-book after verified payment and requires Clerk sign-in. Holds last 10 minutes. M-Pesa settlement compares the server snapshot with the amount returned by the provider STK query, never callback metadata. Missing/mismatched provider amount or late success is held for manual review and logged. Pesapal uses its existing transaction status query and amount. Conditional status updates make callback retries idempotent.
- `RefundRecord` is one-to-one with `StayBooking`. Cancelling a confirmed (paid) booking changes status and creates a REQUIRED refund record in the same locked transaction; the unique booking relation prevents duplicate records. Pending cancellations create no refund only when no payment attempt is unresolved. A pending booking with a provider attempt that is initiated, pending, successful, or under review cannot release its dates.
- Cancellation deadlines use the stored `cancellationPolicySnapshot`, the accommodation timezone, and local check-in wall time. FLEXIBLE allows a guest cancellation strictly before check-in; MODERATE allows it through the exact local five-calendar-day cutoff; STRICT through the exact local fourteen-calendar-day cutoff. Check-in is the inclusive start of the half-open stay interval and check-out remains exclusive. A cancellation allowed by policy refunds the entire stored `totalPriceSnapshot`; host-initiated cancellations also refund that snapshot. Policies currently define eligibility cutoffs, not partial-refund percentages.
- Stay refunds are manual in this phase. Admins process the refund with the original payment provider, then mark the REQUIRED record COMPLETED with the provider refund reference and an audit note. The admin queue shows the stored M-Pesa payment destination or Pesapal card/transaction reference. No provider refund API is called. The record retains `processedAt`, `processedById`, and `adminNote`.
- Create a unique local payment attempt and save its reference on the booking before calling a provider. Persist unmatched callbacks for later reconciliation. When initiation may have succeeded but the provider reference is unavailable, retain the hold and mark the attempt for review; do not release dates on an ambiguous result.
- In production, the M-Pesa callback endpoint requires a non-empty `MPESA_IP_ALLOWLIST` and `MPESA_CALLBACK_SECRET`, and rejects missing or invalid callback signatures. Empty settings are allowed only outside production.
- A bounded Inngest job rechecks stale M-Pesa attempts by provider reference. Holds flagged for manual review remain blocking until an operator resolves them.
- Enforce valid date ranges, positive guest counts, occupancy limits, stays of at most 90 nights, a two-year future-date horizon, and supported currencies on the server.
- Use explicit booking and payment states. Cancellation/refund rules must be checked server-side and preserve payment audit data.
- Do not store sensitive payment credentials.

## Database and migration rules

- All migrations are additive and safe for existing production rows. New optional relations and fields must be nullable or have safe defaults until a reviewed backfill is planned.
- Do not rename/drop/repurpose existing fields or enums as part of this work.
- Add indexes for actual availability and owner/guest booking queries. Avoid unbounded in-memory scans.
- Database constraints and transactional/conditional writes, not UI checks, enforce inventory invariants.
- Database triggers serialize booking writes against availability-block writes by locking the accommodation unit row before overlap checks.
- Database date-range guards reject allocations longer than 90 nights before capacity triggers enter per-night loops; rate-plan limits are likewise capped at 90.
- Review migration SQL and rollback/forward recovery plan before applying it to production.

## Performance and operations

- Keep Vercel Hobby CPU use low: paginate and filter in indexed database queries; do not loop over all listings in JavaScript.
- Cache suitable public listing/search reads in Redis only when invalidation can be tied to listing/rate/availability changes. Never let a stale cache authorize a booking; recheck availability at reservation time.
- Stay search caps page numbers at 1,000 and page size at 24, uses a PostgreSQL `pg_trgm` GIN index for substring location matching, and caches results for 20 seconds in Redis. Versioned cache entries are invalidated after booking/hold state, availability block, or rate/inventory changes. Search-date availability remains informational; checkout always rechecks capacity under the locked-unit transaction.
- Avoid background polling that scans every listing. If expiration work needs scheduling, use bounded indexed queries and the existing Inngest infrastructure.
- Add observability for booking creation, failed reservations, payment callbacks, expirations, and inventory conflicts without logging secrets or unnecessary personal data.

## Tests required

Add or update tests for all money, date, and count behavior, including:

- Safe defaults and preservation of existing rental records/viewing behavior.
- Listing-owner authorization and rejection of spoofed owner IDs/prices.
- Long-term inventory increments/decrements, zero inventory, invalid counts, and concurrent reservation attempts.
- Stay date boundaries, overlap conflicts, guest capacity, minimum/maximum stay, and timezone handling.
- 90-night acceptance, 91-night rejection, ten-year range rejection at every stay range entry point, and the future-date horizon.
- Server-side quote calculation, immutable price snapshot, and fee rounding.
- Payment success/failure/duplicate callback, hold expiry, cancellation, and atomic inventory release.
- Hotel inventory greater than one, multi-room booking, blocks reducing inventory, and last-room race conditions.
- Concurrent block-versus-hold and hotel last-room races must be tested against an isolated PostgreSQL database; never point database-writing integration tests at production.

Use Vitest for focused domain/service/database behavior and Playwright for critical browse-to-book flows when those flows are implemented. Do not add dependencies without prior approval.

## Decisions still required before the relevant implementation

- Whether long-term inventory uses an available-count counter or derives availability from unit leases/reservations.
- Whether hotel inventory is tracked as room-type counts or individual physical rooms.
- Tax/fee presentation and deposit rules. Current checkout supports KES nightly price plus a flat cleaning fee.
- Whether unregistered guests can book; the current flow requires Clerk sign-in.
- Whether and how existing rental products receive accommodation profiles; no automatic classification/backfill without review.
- Whether nightly rates need seasonal/day-of-week overrides in the first release.
- Whether to disclose remaining long-term unit counts publicly by default (current implementation displays counts for configured listings).

Current stay decisions: instant-book after verified payment; 10-minute payment holds; one `AccommodationUnit` per room type with quantity-based reservations and partial blocks; guest sign-in required; cancellation policy copied to `StayBooking.cancellationPolicySnapshot` and applied as FLEXIBLE strictly before local check-in, MODERATE through the local five-day cutoff, STRICT through the local fourteen-day cutoff. Eligible guest cancellations and host cancellations refund the full stored total snapshot; an admin manually processes and records the provider refund. No automated refund calls are enabled. M-Pesa requires whole-KES totals; Pesapal accepts the persisted KES amount.

Current host setup decision: the listing-type step offers long-term rental, whole-place short stay, and hotel/lodging room type. A short stay is one active whole-place unit; hotel inventory is represented by one unit per room type. Listing owner identity comes only from Clerk; the store, Product, Accommodation, unit, and RatePlan are created together. Editing scopes the Product to the authenticated user's Store. The listing timezone is validated by the server and defaults in the form to `Africa/Nairobi`.

## Fix H verification checklist

- [x] Test database URL is mandatory, host-allow-listed, compared against any application database URL supplied to the runner (normalizing `-pooler`), and never substituted for another configured application URL.
- [x] Unique fixture tags and `finally` teardown are used by the PostgreSQL suite; post-run cleanup count is zero.
- [x] Test-only Fix G/H migrations are applied in timestamp order; no previously applied migration was edited.
- [x] PostgreSQL concurrency/capacity suite passes all 15 cases, including measured transaction query counts, 90-night acceptance, 91-night rejection, date-horizon rejection, and room-quantity reduction protection.
- [x] Mock payment mode is rejected under `NODE_ENV=production`, requires the configured allow-listed test host, and settles through the existing verified M-Pesa settlement service without invoking a provider API.
- [ ] Execute the browser journey with manually created non-production host/guest Clerk states.
- [ ] Complete manual sandbox verification for Daraja and Pesapal.

## Out of scope until separately agreed

- Replacing the existing product catalog, rental viewing flow, or current payment integrations.
- Automatically migrating every existing rental listing into a new short-stay/hotel category.
- Adding external channel synchronization (for example Airbnb/Booking.com calendars), new payment providers, or new dependencies.
- Legal/tax policy decisions without product and jurisdiction review.
