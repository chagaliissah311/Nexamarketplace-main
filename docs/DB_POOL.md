# Database Pool Tuning Recommendations

This doc summarizes recommended tuning and environment variables for Prisma/Postgres connection pooling.

Key principles

- Match connection pool size to the database host limits. For managed Postgres (AWS RDS, Neon, Supabase), the DB server has a max connections limit—do not exceed it across all app instances.
- Use a connection pooler (PgBouncer) in transaction-pooling mode for horizontal scaling when using many app instances.
- Favor fewer, larger pools on each app instance rather than many small ones.

Recommended environment variables

- `DATABASE_POOL_MAX` — max connections per app instance (default: 20)
- `DATABASE_POOL_IDLE_TIMEOUT` — ms before idle connections close (default: 30000)
- `DATABASE_POOL_CONNECTION_TIMEOUT` — ms to wait for a connection (default: 30000)

Practical steps

1. Determine DB max connections (e.g., 500). Reserve some for superuser/maintenance (e.g., 20).
2. Calculate safe per-instance max: `(DB_max - reserved) / max_app_instances`.
3. Set `DATABASE_POOL_MAX` accordingly.

Prisma-specific

- This repo uses a custom `pg.Pool` + `PrismaPg` adapter in `lib/prisma.js`.
- Keep `prisma.$disconnect()` on graceful shutdowns and monitor pool error events.

Monitoring

- Expose metrics: active connections, waiting requests, connection acquisition latency.
- Alert when `active_connections / DATABASE_POOL_MAX > 0.8` or when connection wait times exceed thresholds.

When to use PgBouncer

- If predictable connection counts are hard to maintain due to autoscaling, deploy PgBouncer and use transaction pooling.
- Ensure prepared statements are handled correctly (use pgbouncer settings for prepared statements if needed).

Example env for a 4-instance deployment with DB max 500:

- DB max: 500
- Reserved: 20
- Max app instances: 4
- Per-instance pool max: floor((500 - 20) / 4) = 120

Set `DATABASE_POOL_MAX=120` in production environment.

Further reading

- Neon/Postgres connection pooling guides
- Prisma docs on connection handling

PgBouncer deployment notes

- Use PgBouncer in "transaction" pooling mode when you have many short-lived connections from multiple app instances. This prevents the DB from being overwhelmed by many concurrent client connections.
- Recommended PgBouncer settings (starting point):
	- `pool_mode = transaction`
	- `max_client_conn = 10000` (depends on expected concurrency)
	- `default_pool_size = 100` (tune per host capacity)
	- Tune `reserve_pool_size` and `reserve_pool_timeout` for spikes
- When using PgBouncer, set `DATABASE_POOL_MAX` in your app to a conservative value (e.g., 10-20) because PgBouncer will multiplex client connections.
- Be aware of prepared statement behavior: disable server-side prepared statements in your DB driver when using transaction pooling or use statement emulation if required.

Provider specifics

- For Supabase: Supabase recommends using a connection pooler or using serverless pooling. Check Supabase docs for recommended `pgbouncer` configuration.
- For Neon: Neon provides serverless connection pooling built-in — prefer provider-specific guidance.
- For AWS RDS: ensure `max_connections` is sized for your instance class and plan pool sizing across replicas and app instances accordingly.

