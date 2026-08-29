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

## Load validation

The weekly k6 workflow requires an HTTPS `TEST_BASE_URL`, stores its report, and enforces latency/failure thresholds. Increase load gradually and compare database connections, error rate, p95 latency, and payment-provider sandbox limits before changing production capacity.
