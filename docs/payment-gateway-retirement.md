# Retired payment gateway

The retired gateway's checkout routes, callbacks, client, settlement jobs, and environment configuration have been removed. Marketplace checkout remains disabled by `ENABLED_PAYMENT_PROVIDERS`; this change does not enable a replacement provider.

Before deploying this code, coordinate migration `20261006120000_retire_payment_gateway` with the application release. It renames the historical enum values to `RETIRED_GATEWAY` and `retired_gateway` without deleting payments. Older application clients expect the previous values, so do not run the migration independently while serving the old application. Review any other pending migrations before running the migration deploy command.

Historical tracking columns and applied migration files remain for accounting and migration integrity. Pending payments from the retired gateway require manual review; the application no longer contacts that provider or routes those payments through another provider.

Vercel environment changes apply to subsequent deployments. Existing deployments retain their original environment snapshots until replaced or removed. This cleanup does not deploy the application, remove historical deployments, or modify a separate Git worktree.
