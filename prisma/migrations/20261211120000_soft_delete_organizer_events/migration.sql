ALTER TABLE "PhysicalTicketPaymentAttempt"
DROP CONSTRAINT "PhysicalTicketPaymentAttempt_ticketId_fkey";

ALTER TABLE "PhysicalTicketPaymentAttempt"
ALTER COLUMN "ticketId" DROP NOT NULL;

ALTER TABLE "PhysicalTicketPaymentAttempt"
ADD CONSTRAINT "PhysicalTicketPaymentAttempt_ticketId_fkey"
FOREIGN KEY ("ticketId") REFERENCES "Ticket"("id")
ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "EventCheckIn"
DROP CONSTRAINT "EventCheckIn_ticketId_fkey";

ALTER TABLE "EventCheckIn"
ALTER COLUMN "ticketId" DROP NOT NULL;

ALTER TABLE "EventCheckIn"
ADD CONSTRAINT "EventCheckIn_ticketId_fkey"
FOREIGN KEY ("ticketId") REFERENCES "Ticket"("id")
ON DELETE SET NULL ON UPDATE CASCADE;