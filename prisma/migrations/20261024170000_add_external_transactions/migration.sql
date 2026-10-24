CREATE TYPE "ExternalTransactionType" AS ENUM ('INCOME', 'EXPENSE');

CREATE TABLE "ExternalTransaction" (
  "id" TEXT NOT NULL,
  "type" "ExternalTransactionType" NOT NULL,
  "amount" DECIMAL(12,2) NOT NULL,
  "category" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "counterparty" TEXT,
  "paymentMethod" TEXT NOT NULL,
  "reference" TEXT,
  "transactionAt" TIMESTAMP(3) NOT NULL,
  "notes" TEXT,
  "createdById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "ExternalTransaction_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ExternalTransaction_type_transactionAt_idx" ON "ExternalTransaction"("type", "transactionAt");
CREATE INDEX "ExternalTransaction_transactionAt_idx" ON "ExternalTransaction"("transactionAt");
