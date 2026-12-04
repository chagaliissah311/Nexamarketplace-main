CREATE TYPE "PhysicalTicketPaymentStatus" AS ENUM ('UNPAID', 'PENDING', 'PAID', 'VOID');
CREATE TYPE "PhysicalTicketPaymentMethod" AS ENUM ('MPESA', 'CASH');
CREATE TYPE "PhysicalTicketAttemptStatus" AS ENUM ('INITIATED', 'QUEUED', 'SUCCESS', 'FAILED', 'CANCELLED', 'TIMEOUT');
CREATE TYPE "PhysicalTicketAuditType" AS ENUM (
    'BATCH_CREATED',
    'PAID_MPESA',
    'PAID_CASH',
    'VOIDED',
    'SCAN_ADMITTED',
    'SCAN_UNPAID',
    'SCAN_ALREADY_USED',
    'SCAN_INVALID',
    'SCAN_VOIDED',
    'ATTEMPT_INITIATED',
    'ATTEMPT_QUEUED',
    'ATTEMPT_SUCCESS',
    'ATTEMPT_FAILED',
    'ATTEMPT_CANCELLED',
    'ATTEMPT_TIMEOUT'
);

ALTER TABLE "Ticket" ADD COLUMN "markedPaidBy" TEXT,
ADD COLUMN "mpesaReceipt" TEXT,
ADD COLUMN "paidAt" TIMESTAMP(3),
ADD COLUMN "paymentMethod" "PhysicalTicketPaymentMethod",
ADD COLUMN "paymentStatus" "PhysicalTicketPaymentStatus",
ADD COLUMN "shortCode" TEXT,
ADD COLUMN "usedBy" TEXT,
ADD COLUMN "voidedAt" TIMESTAMP(3);

ALTER TABLE "TicketBatch" ADD COLUMN "batchNumber" INTEGER,
ADD COLUMN "label" TEXT,
ADD COLUMN "sellerId" TEXT,
ADD COLUMN "tierPriceKes" DECIMAL(10,2),
ADD COLUMN "voidReason" TEXT,
ADD COLUMN "voidedAt" TIMESTAMP(3);

CREATE TABLE "PhysicalTicketPaymentAttempt" (
    "id" TEXT NOT NULL,
    "ticketId" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "amountKes" DECIMAL(10,2) NOT NULL,
    "status" "PhysicalTicketAttemptStatus" NOT NULL,
    "payheroReference" TEXT,
    "checkoutRequestId" TEXT,
    "resultDesc" TEXT,
    "mpesaReceipt" TEXT,
    "rawCallback" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),

    CONSTRAINT "PhysicalTicketPaymentAttempt_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PhysicalTicketAudit" (
    "id" TEXT NOT NULL,
    "ticketId" TEXT,
    "batchId" TEXT,
    "type" "PhysicalTicketAuditType" NOT NULL,
    "actorId" TEXT,
    "meta" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PhysicalTicketAudit_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "PhysicalTicketPaymentAttempt_payheroReference_key"
ON "PhysicalTicketPaymentAttempt"("payheroReference");
CREATE UNIQUE INDEX "PhysicalTicketPaymentAttempt_mpesaReceipt_key"
ON "PhysicalTicketPaymentAttempt"("mpesaReceipt");
CREATE INDEX "PhysicalTicketPaymentAttempt_ticketId_createdAt_idx"
ON "PhysicalTicketPaymentAttempt"("ticketId", "createdAt");
CREATE INDEX "PhysicalTicketPaymentAttempt_status_createdAt_idx"
ON "PhysicalTicketPaymentAttempt"("status", "createdAt");

CREATE INDEX "PhysicalTicketAudit_ticketId_createdAt_idx"
ON "PhysicalTicketAudit"("ticketId", "createdAt");
CREATE INDEX "PhysicalTicketAudit_batchId_createdAt_idx"
ON "PhysicalTicketAudit"("batchId", "createdAt");
CREATE INDEX "PhysicalTicketAudit_type_createdAt_idx"
ON "PhysicalTicketAudit"("type", "createdAt");

CREATE UNIQUE INDEX "Ticket_shortCode_key" ON "Ticket"("shortCode");
CREATE INDEX "Ticket_eventId_paymentStatus_idx" ON "Ticket"("eventId", "paymentStatus");

ALTER TABLE "PhysicalTicketPaymentAttempt"
ADD CONSTRAINT "PhysicalTicketPaymentAttempt_ticketId_fkey"
FOREIGN KEY ("ticketId") REFERENCES "Ticket"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PhysicalTicketAudit"
ADD CONSTRAINT "PhysicalTicketAudit_ticketId_fkey"
FOREIGN KEY ("ticketId") REFERENCES "Ticket"("id")
ON DELETE SET NULL ON UPDATE CASCADE,
ADD CONSTRAINT "PhysicalTicketAudit_batchId_fkey"
FOREIGN KEY ("batchId") REFERENCES "TicketBatch"("id")
ON DELETE SET NULL ON UPDATE CASCADE;
