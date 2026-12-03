# Physical Ticket Migration Rollback

Run this SQL only after a reviewed Neon backup/backup branch restore decision. It removes only the 20261203120000 physical-ticket objects and columns.

```sql
BEGIN;

ALTER TABLE "PhysicalTicketPaymentAttempt"
DROP CONSTRAINT IF EXISTS "PhysicalTicketPaymentAttempt_ticketId_fkey";

ALTER TABLE "PhysicalTicketAudit"
DROP CONSTRAINT IF EXISTS "PhysicalTicketAudit_ticketId_fkey";

ALTER TABLE "PhysicalTicketAudit"
DROP CONSTRAINT IF EXISTS "PhysicalTicketAudit_batchId_fkey";

DROP INDEX IF EXISTS "PhysicalTicketPaymentAttempt_payheroReference_key";
DROP INDEX IF EXISTS "PhysicalTicketPaymentAttempt_mpesaReceipt_key";
DROP INDEX IF EXISTS "PhysicalTicketPaymentAttempt_ticketId_createdAt_idx";
DROP INDEX IF EXISTS "PhysicalTicketPaymentAttempt_status_createdAt_idx";

DROP INDEX IF EXISTS "PhysicalTicketAudit_ticketId_createdAt_idx";
DROP INDEX IF EXISTS "PhysicalTicketAudit_batchId_createdAt_idx";
DROP INDEX IF EXISTS "PhysicalTicketAudit_type_createdAt_idx";

DROP INDEX IF EXISTS "Ticket_shortCode_key";
DROP INDEX IF EXISTS "Ticket_eventId_paymentStatus_idx";

DROP TABLE IF EXISTS "PhysicalTicketAudit";
DROP TABLE IF EXISTS "PhysicalTicketPaymentAttempt";

ALTER TABLE "Ticket"
DROP COLUMN IF EXISTS "shortCode",
DROP COLUMN IF EXISTS "paymentStatus",
DROP COLUMN IF EXISTS "paymentMethod",
DROP COLUMN IF EXISTS "paidAt",
DROP COLUMN IF EXISTS "markedPaidBy",
DROP COLUMN IF EXISTS "mpesaReceipt",
DROP COLUMN IF EXISTS "voidedAt",
DROP COLUMN IF EXISTS "usedBy";

ALTER TABLE "TicketBatch"
DROP COLUMN IF EXISTS "tierPriceKes",
DROP COLUMN IF EXISTS "batchNumber",
DROP COLUMN IF EXISTS "sellerId",
DROP COLUMN IF EXISTS "label",
DROP COLUMN IF EXISTS "voidedAt",
DROP COLUMN IF EXISTS "voidReason";

DROP TYPE IF EXISTS "PhysicalTicketAuditType";
DROP TYPE IF EXISTS "PhysicalTicketAttemptStatus";
DROP TYPE IF EXISTS "PhysicalTicketPaymentMethod";
DROP TYPE IF EXISTS "PhysicalTicketPaymentStatus";

COMMIT;
```

## Neon backup branch restoration

1. Before applying the migration, create a Neon backup/restore branch and record the migration and application backups.
2. If rollback is needed, prefer Neon branch restoration first.
3. Point verification applications and test jobs to the restored branch.
4. Only after verification should production traffic be restored or the SQL rollback be run against a restored database copy.
