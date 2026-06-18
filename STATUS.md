# Status & Deployment Checklist

This file tracks the key operational controls for Nexa deployment and monitoring.

## Pre-Deployment

- [ ] Confirm `main` branch passes CI: lint, unit tests, and production build.
- [ ] Verify environment variables are present in the target deployment: `DATABASE_URL`, `NEXT_PUBLIC_...`, `UPSTASH_REDIS_URL`, `UPSTASH_REDIS_TOKEN`, `SENTRY_DSN`, `CLERK_*`.
- [ ] Validate Prisma migrations are applied and the schema matches the production database.
- [ ] Ensure `app/api/status/route.js` and `app/api/health/route.js` are reachable from the deployment environment.
- [ ] Confirm Sentry release configuration and source maps are enabled for the target build.

## Post-Deployment

- [ ] Check the public uptime endpoint: `GET /api/status` returns `status: ok`.
- [ ] Run the admin health endpoint from an authorized account: `GET /api/health` returns `status: healthy`.
- [ ] Review application logs for errors, warnings, and failed background tasks.
- [ ] Confirm analytics and monitoring integrations (Sentry, Redis, DB connections) are active.
- [ ] Verify that cached responses and rate limiting behave as expected under load.

## Ongoing Operations

- [ ] Monitor Sentry for new errors and regressions.
- [ ] Track database connection health and schema drift.
- [ ] Keep environment variable secrets rotated and documented.
- [ ] Review GitHub Actions workflow status after each release.
