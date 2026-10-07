-- Preserve historical payment records while retiring the provider identity.
-- Apply before deploying the client generated from the updated schema.
ALTER TYPE "PaymentMethod" RENAME VALUE 'PESAPAL' TO 'RETIRED_GATEWAY';
ALTER TYPE "FundraisingPaymentProvider" RENAME VALUE 'pesapal' TO 'retired_gateway';
-- Historical tracking columns remain in the database for accounting retention.
-- The application no longer reads or writes them.
