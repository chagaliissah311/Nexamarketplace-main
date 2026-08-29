# Modular monolith boundaries

NexaAfriqa is deployed as one application and uses one PostgreSQL database, while business capabilities are owned by modules under `modules/`.

## Enforced dependency direction

`app/API or UI -> module index -> service -> repository -> Prisma`

- Every module exposes its contract through `modules/<name>/index.js`.
- Callers may not import another module's repository, service, or domain internals.
- Modules may collaborate only through the other module's public index.
- Modules may not depend on `app/api` or legacy `services`.
- Repository files may not depend on service or transport layers.
- Route handlers may not access Prisma directly.
- Existing legacy dependencies are registered in `architecture/boundaries.json`; additions fail CI.

## Data and transaction ownership

The module whose repository performs a write owns that transaction and its invariants. A coordinating service may call another module's public command, but may not share Prisma clients or reach into the other module's repository. Multi-module workflows belong in an orchestration service and must use idempotent public commands.

Prisma models remain in one schema because this is a monolith. Ownership is represented by the repository that writes each model; read-only projections may combine models inside administration and operations modules. Database migrations must preserve those owning module contracts.

## Events and contracts

Public exports from `index.js` are the module contract. Cross-module side effects should be expressed as public commands with business-oriented names. Event delivery must be idempotent and must not expose Prisma records as mutable shared state.

## Enforcement and debt removal

Run `npm run test:architecture`. The same check runs before the Vitest suite in `npm run test:ci`. When a compatibility dependency is migrated, remove its entry from `architecture/boundaries.json`; do not replace it with a new exception.
