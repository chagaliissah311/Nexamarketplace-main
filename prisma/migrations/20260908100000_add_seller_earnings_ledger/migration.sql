CREATE TYPE "SellerLedgerEntryType" AS ENUM ('EARNING', 'PLATFORM_FEE', 'REFUND', 'WITHDRAWAL');

CREATE TABLE "SellerLedgerEntry" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "entryType" "SellerLedgerEntryType" NOT NULL,
    "amount" DECIMAL(10,2) NOT NULL,
    "referenceType" TEXT NOT NULL,
    "referenceId" TEXT NOT NULL,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "SellerLedgerEntry_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "SellerLedgerEntry_entryType_referenceType_referenceId_key"
  ON "SellerLedgerEntry"("entryType", "referenceType", "referenceId");
CREATE INDEX "SellerLedgerEntry_userId_entryType_createdAt_idx"
  ON "SellerLedgerEntry"("userId", "entryType", "createdAt");
CREATE INDEX "SellerLedgerEntry_referenceType_referenceId_idx"
  ON "SellerLedgerEntry"("referenceType", "referenceId");

INSERT INTO "SellerLedgerEntry" ("id", "userId", "entryType", "amount", "referenceType", "referenceId", "metadata", "createdAt")
SELECT
  'legacy-earning-' || o."id",
  s."userId",
  'EARNING'::"SellerLedgerEntryType",
  o."total",
  'ORDER',
  o."id",
  jsonb_build_object('source', 'legacy_migration'),
  o."updatedAt"
FROM "Order" o
JOIN "Store" s ON s."id" = o."storeId"
WHERE o."isPaid" = true;

INSERT INTO "SellerLedgerEntry" ("id", "userId", "entryType", "amount", "referenceType", "referenceId", "metadata", "createdAt")
SELECT
  'legacy-fee-' || o."id",
  s."userId",
  'PLATFORM_FEE'::"SellerLedgerEntryType",
  o."platformFee",
  'ORDER',
  o."id",
  jsonb_build_object('source', 'legacy_migration'),
  o."updatedAt"
FROM "Order" o
JOIN "Store" s ON s."id" = o."storeId"
WHERE o."isPaid" = true AND o."platformFee" > 0;

INSERT INTO "SellerLedgerEntry" ("id", "userId", "entryType", "amount", "referenceType", "referenceId", "metadata", "createdAt")
SELECT
  'legacy-refund-' || r."id",
  s."userId",
  'REFUND'::"SellerLedgerEntryType",
  r."amount",
  'REFUND',
  r."id",
  jsonb_build_object('source', 'legacy_migration', 'orderId', r."orderId"),
  r."updatedAt"
FROM "Refund" r
JOIN "Order" o ON o."id" = r."orderId"
JOIN "Store" s ON s."id" = o."storeId"
WHERE r."status" = 'PROCESSED';

INSERT INTO "SellerLedgerEntry" ("id", "userId", "entryType", "amount", "referenceType", "referenceId", "metadata", "createdAt")
SELECT
  'legacy-withdrawal-' || w."id",
  w."userId",
  'WITHDRAWAL'::"SellerLedgerEntryType",
  w."amount",
  'WITHDRAWAL',
  w."id",
  jsonb_build_object('source', 'legacy_migration'),
  COALESCE(w."processedAt", w."updatedAt")
FROM "WithdrawalRequest" w
WHERE w."status" = 'COMPLETED';

WITH earnings AS (
  SELECT s."userId",
    COALESCE(SUM(CASE WHEN o."isPaid" THEN o."total" - o."platformFee" ELSE 0 END), 0) AS net_earnings
  FROM "Store" s
  LEFT JOIN "Order" o ON o."storeId" = s."id"
  GROUP BY s."userId"
), refunds AS (
  SELECT o2."storeId", COALESCE(SUM(r."amount"), 0) AS refunded
  FROM "Refund" r
  JOIN "Order" o2 ON o2."id" = r."orderId"
  WHERE r."status" = 'PROCESSED'
  GROUP BY o2."storeId"
), withdrawals AS (
  SELECT "userId", COALESCE(SUM("amount"), 0) AS withdrawn
  FROM "WithdrawalRequest"
  WHERE "status" IN ('PENDING', 'PROCESSING', 'COMPLETED')
  GROUP BY "userId"
), held AS (
  SELECT "userId", COALESCE(SUM("amount"), 0) AS held_amount
  FROM "WithdrawalRequest"
  WHERE "status" IN ('PENDING', 'PROCESSING')
  GROUP BY "userId"
)
UPDATE "VendorBalance" vb
SET "balance" = GREATEST(0, e.net_earnings - COALESCE(r.refunded, 0) - COALESCE(w.withdrawn, 0)),
    "heldAmount" = COALESCE(h.held_amount, 0),
    "updatedAt" = CURRENT_TIMESTAMP
FROM earnings e
JOIN "Store" s ON s."userId" = e."userId"
LEFT JOIN refunds r ON r."storeId" = s."id"
LEFT JOIN withdrawals w ON w."userId" = e."userId"
LEFT JOIN held h ON h."userId" = e."userId"
WHERE vb."userId" = e."userId";