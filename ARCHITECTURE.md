# Nexa Marketplace Modular Monolith

## Architecture decision

Nexa is one deployable Next.js application and one PostgreSQL database. It is a
modular monolith: business capabilities are isolated in `modules/`, but they run
in the same process and are released together. Do not extract microservices
without a measured scaling, security, or independent-release requirement.

## Module map

| Module | Owns |
| --- | --- |
| `catalog` | Marketplace listing publication, querying, and listing classification |
| `stores` | Store identity, approval, ownership, and public storefront access |
| `rentals` | Rental-only inventory and public rental discovery |
| `bookings` | Viewing and custom-service booking workflows |
| `orders` | Order lifecycle and allowed status transitions |
| `payments` | Provider status normalization, amount verification, and idempotent settlement |
| `reviews` | Review ownership, verified-purchase checks, and review statistics |
| `identity` | Application user lookup and identity-facing operations |
| `notifications` | Notification types, creation, and inbox queries |
| `education` | Institutions, courses, units, documents, and education catalogue reads |
| `entertainment` | Events, sessions, product-backed experiences, and entitlements |
| `ticketing` | Ticket authorization, consumption, and check-in safety |
| `voting` | Polls, nominees, votes, payment reconciliation, fraud checks, and reporting |
| `contributions` | Contributor onboarding, educational uploads, purchases, versions, and payouts |
| `messaging` | Buyer/vendor conversations and message access |
| `disputes` | Dispute creation, evidence, resolution, and lifecycle rules |
| `payouts` | Vendor withdrawal requests and balance checks |
| `creators` | Creator applications and public creator profiles |
| `cart` | Cart persistence and item quantities |
| `content` | Homepage configuration, featured content, and guides |
| `administration` | Cross-capability administrative dashboard read models |

Each module exposes its supported interface from `modules/<name>/index.js`.
Other modules and route handlers must use that file. Repository files are
private database adapters and service files contain business rules. Route
handlers remain transport adapters: authentication, rate limiting, request
parsing, service invocation, and HTTP response mapping.

```text
app/api/* -> modules/<capability>/index.js -> service -> repository -> Prisma
                         |
                         +-> another module's index.js
```

The legacy `services/` and payment files in `lib/` remain temporary compatibility
adapters while routes are migrated. New business logic must not be added there.

## Domain separation without unsafe schema duplication

The existing `Product` table remains the shared persistence record during this
incremental refactor. `catalog/domain/listing-kind.js` gives it explicit domain
meaning: `PRODUCT`, `EVENT`, `CUSTOM_SERVICE`, or `RENTAL`. Catalog repositories
always exclude rentals; rental repositories always require the rental category;
publication validates the store type. This prevents cross-listing while avoiding
a high-risk production data migration. Separate tables can be considered later
only if their fields and lifecycles genuinely diverge.

## Boundary enforcement

ESLint prevents modules from importing another module's repositories/domain
internals or depending back on API routes and legacy services. Direct Prisma use
in API routes is currently a warning so existing migration debt remains visible;
once all routes are migrated it should become an error.

## Payment invariant

Only the `payments` module converts provider responses into paid orders. It
verifies the provider status and exact expected amount, performs settlement in a
database transaction, handles repeat callbacks idempotently, applies event
capacity, credits the vendor balance, and maps order state through the centralized
orders policy. Browser redirects never mark an order paid.

## Purpose
This document captures the current platform shape, reliability gaps, and the practical path from a polished Next.js app to a more resilient production platform.

The goal is not to make Nexa "look like Safaricom/Apple" — it is to make the system maintainable, observable, and predictable at real scale.

---

## Current shape

This repository currently contains:
- Next.js App Router app + server/client components
- API routes inside `app/api/*`
- Prisma + PostgreSQL data access via `lib/prisma.js`
- Redis-backed rate limiting and caching support via `lib/redisClient.js`
- Sentry instrumentation support via `@sentry/nextjs`
- Business logic in `services/*` and route handlers
- A Vercel-style frontend delivery model

Those are good startup foundations, but they are not yet a layered system with clear operational separation.

---

## What is missing for reliable production

### 1. Clear system boundaries
- Presentation should be separate from business logic.
- API routes should be treated like a backend boundary, not just internal page helpers.
- Data access should be isolated behind service modules, not duplicated across route handlers.

### 2. Observability as a first-class requirement
- Structured logs must be captured consistently.
- Errors must flow to a central monitoring system.
- Performance traces and uptime checks must exist before incidents.

### 3. Data layer hardening
- Query caching needs to be consistent and reliable.
- Rate limiting must cover abusive traffic and be fail-safe.
- Database indexes and connection pool behavior need operational visibility.

### 4. Deployment and release discipline
- CI must run on every PR and push.
- There must be a staging mirror before production.
- There must be a rollback or safe recovery path.

### 5. Failure containment
- All state-changing operations must be validated and guarded.
- The system must fail predictable under load, not silently.
- There must be clear audit and retry behavior for critical flows.

---

## Correct architecture path for Nexa

### Layer 1 — Frontend (Presentation)
Keep Next.js, but treat it as the UI layer only.
- Use `app/` for page layout and static rendering.
- Avoid business logic directly in page components.
- Use API calls to a backend boundary for all mutable data.

### Layer 2 — Backend boundary
This can start as a dedicated API module within the repo, and later can evolve into a separate service.
- All business logic should live in service functions.
- API routes should orchestrate auth, validation, rate limiting, and service calls.
- Backend boundaries should expose clear, reusable contract endpoints.

### Layer 3 — Data layer
- PostgreSQL remains the right choice.
- Add explicit indexing strategy and backup/restore policy.
- Use a robust connection pool and monitor its health.
- Use Redis for caching and request throttling.

### Layer 4 — Infrastructure safety net
- Continue using CDN delivery for static assets.
- Add health endpoints and runtime status endpoints.
- Add Sentry / structured logging / uptime checks.
- Use managed Redis and managed PostgreSQL for production.

### Layer 5 — DevOps discipline
- Add CI.
- Add staging and production environment separation.
- Add environment variable governance.
- Add rollback strategy and deploy checks.

---

## Immediate recommended execution plan

### Phase 1 — Ground work (this repo)
1. Document the architecture and deployment plan.
2. Add CI to ensure builds, lint, and tests run on every push.
3. Create a `health` or `status` route for backend readiness.
4. Harden existing API routes with consistent logging and rate limiting.
5. Add a small staging-like environment strategy in docs.

### Phase 2 — Modular reliability
1. Move API route orchestration into dedicated service modules.
2. Separate data contract from presentation.
3. Add cache-first patterns for read-heavy endpoints.
4. Add retry-safe workflows for critical user flows (orders, payments, payouts).
5. Build a simple incident dashboard or status page.

### Phase 3 — Production-grade reliability
1. Keep strengthening module contracts; extract a service only when operational evidence requires it.
2. Add managed DB backups and failover strategy.
3. Add alerting and uptime monitoring.
4. Add load/stress testing for key flows.
5. Document release and rollback procedures.

---

## Practical short-term wins for this repo

- Add CI pipeline
- Add `ARCHITECTURE.md`
- Add health / status endpoint
- Add Sentry / structured logging to critical API routes
- Add rate limiting and cache behavior documentation
- Add deployment checklist and staging guidance

---

## Next concrete steps I can implement now

1. Create a staging-first CI workflow.
2. Add a root-level `ARCHITECTURE.md` for reliability planning.
3. Add a stable health endpoint in `app/api/health/route.js`.
4. Add a recovery and monitoring section to `README.md`.
5. Harden one or two top API routes with better logging and caching.

---

## How to use this document

- Developers should read this before changing the platform.
- It is the source of truth for operational improvements.
- It should be expanded with real deployment details and production runbooks as the platform matures.

