CREATE TABLE "TicketBatch" (
    "id" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "tierId" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PREPARING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "readyAt" TIMESTAMP(3),

    CONSTRAINT "TicketBatch_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "Ticket" ADD COLUMN "physicalBatchId" TEXT;

CREATE UNIQUE INDEX "TicketBatch_requestId_key" ON "TicketBatch"("requestId");
CREATE INDEX "TicketBatch_eventId_createdAt_idx" ON "TicketBatch"("eventId", "createdAt");
CREATE INDEX "TicketBatch_tierId_idx" ON "TicketBatch"("tierId");
CREATE INDEX "TicketBatch_createdById_createdAt_idx" ON "TicketBatch"("createdById", "createdAt");
CREATE INDEX "Ticket_physicalBatchId_idx" ON "Ticket"("physicalBatchId");

ALTER TABLE "TicketBatch" ADD CONSTRAINT "TicketBatch_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "TicketBatch" ADD CONSTRAINT "TicketBatch_tierId_fkey" FOREIGN KEY ("tierId") REFERENCES "EventTicketTier"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "TicketBatch" ADD CONSTRAINT "TicketBatch_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Ticket" ADD CONSTRAINT "Ticket_physicalBatchId_fkey" FOREIGN KEY ("physicalBatchId") REFERENCES "TicketBatch"("id") ON DELETE CASCADE ON UPDATE CASCADE;
