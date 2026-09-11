# Production readiness review — 2026-09-10

Verdict: not ready for production sign-off based on the current workspace. This is a repository and local-check review, not verification of the deployed hosting environment or a complete security audit.

## Confirmed findings

1. `npm run test:ci` exits before Vitest: `tests/services/event-discovery.repository.test.js:12` imports a private entertainment repository, violating the architecture checker. Correct the test's architecture placement/import boundary and rerun the CI command.
2. `npm run lint` fails with four errors in generated JMeter report copies of jQuery under `test-results/jmeter/`. These reports are untracked/ignored by Git, so this is a local lint-scope failure, not evidence of four application defects. Exclude generated reports from ESLint.
3. `npm run validate:production-env` fails locally: `SIGNING_SECRET`, `INTERNAL_SERVICE_SECRET`, and `SENTRY_DSN` are missing; `MPESA_ENVIRONMENT` is not `production`. Verify deployment settings separately. The validator requires SIGNING_SECRET even though Clerk webhook handlers accept CLERK_WEBHOOK_SECRET as an alternative, so reconcile validation with actual requirements rather than blindly adding duplicate secrets.
4. The scheduled health monitor cannot authenticate: `scripts/ops/check-production-health.mjs:11` calls `/api/health` without credentials, while `app/api/health/route.js:13` requires an admin session. Implement an appropriate authenticated machine health check and verify it from the scheduler.
5. The Docker build context excludes required inputs. `.dockerignore` excludes `scripts/` and `tests/`, but `npm run build` invokes `scripts/build.js`, and Dockerfile runtime COPY instructions require both directories. It also excludes `proxy.ts`, which contains authentication, rate limiting and request security behavior. Correct and validate a complete Docker image before using that deployment path.
6. `.github/workflows/deploy.yml:53` applies production database migrations before lint, tests and the application build. A failing release can therefore change the database. Gate migrations on successful validation and use a migration/rollback process compatible with the running release.
7. The SSH workflow pulls a commit-tagged Docker image, but the checked-in compose file uses `build: .` with no corresponding `image:` tag. The workflow does not demonstrate that the pulled release is actually selected by Compose. Confirm the server configuration explicitly selects the intended image. The checked-in Compose configuration contains local development settings and is not suitable for production as supplied.

## Test evidence

- Direct Vitest invocation: 55 files and 138 tests passed, with an additional worker startup timeout on `tests/event-image-upload.test.jsx`; the overall command exited unsuccessfully.
- Isolated retry of that file: all 3 tests passed. This does not replace a successful complete CI run.
- `npm run build` passed on the network-enabled retry, including TypeScript and static page generation. The initial sandbox attempt failed because database access was blocked (`EACCES`); that failure was environmental. The successful build logged several slow database queries around 2–3.6 seconds; these are build-time measurements, not production latency benchmarks.

## Outstanding launch evidence

Verify hosted production environment configuration, a complete clean CI run, staging browser journeys for login, seller onboarding, checkout, payment callbacks and delivery/ticket access, deployed monitoring, and a measured database restore drill. Live payments, production load tests and database migrations were not run during this review. Dependency vulnerability status was not freshly audited.
