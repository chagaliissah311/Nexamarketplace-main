# Production operations and recovery

## Required repository secrets

- `PRODUCTION_BASE_URL`: canonical HTTPS production URL.
- `ALERT_WEBHOOK_URL`: Slack, Teams, or compatible incident webhook.
- `BACKUP_DATABASE_URL`: least-privilege PostgreSQL URL allowed to run `pg_dump`.
- `TEST_BASE_URL`: isolated production-like environment used by scheduled k6 tests. Never point destructive or stress tests at customer production.

## Monitoring and alerts

`.github/workflows/operations.yml` checks `/api/health` every ten minutes. A non-2xx response, unhealthy payload, timeout, or excessive latency fails the workflow and sends an alert when `ALERT_WEBHOOK_URL` is configured.

Response procedure:

1. Acknowledge the alert and record its start time.
2. Check `/api/health`, `/api/status`, deployment logs, and database provider status.
3. Stop deployments while impact is unknown.
4. For payment incidents, preserve callbacks and provider references; do not manually mark payments complete.
5. Roll back the application if the incident began immediately after deployment.
6. Post an incident summary containing impact, timeline, cause, recovery, and prevention.

Set `MONITOR_DB_QUERIES=true` in production and tune
`DATABASE_SLOW_QUERY_THRESHOLD_MS` (default: 1000 ms). Slow-query logs contain
the SQL shape and duration but intentionally omit bound parameters. Alert on a
sustained rise in `nexa_db_pool_waiting`, slow-query volume, and database p95
latency. Review slow queries with `EXPLAIN (ANALYZE, BUFFERS)` against a safe
production-like database before adding more indexes.

## Backups

The operations workflow creates and verifies a PostgreSQL custom-format dump daily. GitHub artifacts are retained for 14 days; production operators should additionally copy encrypted backups to an independent long-retention store.

Manual commands:

```bash
BACKUP_DATABASE_URL=postgresql://... npm run ops:backup
npm run ops:backup:verify -- backups/nexafriqa-<timestamp>.dump
```

Never expose database URLs in command output, issues, or artifacts.

## Restore drill

Restores must target a new, empty, non-production database first.

```bash
CONFIRM_RESTORE=RESTORE_TO_EMPTY_DATABASE \
RESTORE_DATABASE_URL=postgresql://... \
npm run ops:restore -- backups/nexafriqa-<timestamp>.dump
```

After restoring:

1. Run `npx prisma migrate status` against the restored database.
2. Start the application using the restored database.
3. Verify admin login, a read-only marketplace query, order history, and contributor records.
4. Reconcile record counts and the latest successful payment references.
5. Record restore duration and evidence. Target RPO is 24 hours and initial RTO is 60 minutes until measured drills justify tighter objectives.

Promotion to production requires an incident commander and a second operator to verify the target database URL.

## Read-replica adoption

Do not add a replica merely to hide inefficient queries. Add one when measured
read load remains the primary bottleneck after indexing, pagination, query
selection, and pool tuning. Route only stale-tolerant reads (public catalogues,
search, and analytics) to the replica. Authentication, conversations, inventory,
orders, payments, and any read-after-write flow must stay on the primary unless
the provider guarantees the required consistency.

Before enabling replica traffic:

1. Measure replication lag and define a maximum acceptable lag.
2. Use a separate least-privilege read-only connection string and pool budget.
3. Add a health check that removes the replica when lag or errors exceed limits.
4. Fall back to the primary for safe reads; never retry writes on a replica.
5. Load-test total primary plus replica connections across all application instances.

## Load validation

The weekly k6 workflow requires an HTTPS `TEST_BASE_URL`, stores its report, and enforces latency/failure thresholds. Increase load gradually and compare database connections, error rate, p95 latency, and payment-provider sandbox limits before changing production capacity.
