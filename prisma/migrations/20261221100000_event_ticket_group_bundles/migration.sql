ALTER TABLE "EventTicketTier"
ADD COLUMN "isGroupBundle" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "bundlePaidPasses" INTEGER,
ADD COLUMN "bundleIssuedPasses" INTEGER,
ADD COLUMN "bundleMaxPerOrder" INTEGER,
ADD CONSTRAINT "EventTicketTier_group_bundle_fixed_ratio_check"
  CHECK (
    NOT "isGroupBundle"
    OR (
      "bundlePaidPasses" IS NOT NULL
      AND "bundleIssuedPasses" IS NOT NULL
      AND "bundleMaxPerOrder" IS NOT NULL
      AND "bundlePaidPasses" = 4
      AND "bundleIssuedPasses" = 5
      AND "bundleMaxPerOrder" = 5
      AND "price" > 0
    )
  );

CREATE TABLE "OrderBundle" (
  "id" TEXT NOT NULL,
  "bundleGroupId" UUID NOT NULL,
  "orderId" TEXT NOT NULL,
  "productId" TEXT NOT NULL,
  "paidAmountCents" BIGINT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "OrderBundle_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "OrderBundle_paid_amount_positive_check" CHECK ("paidAmountCents" > 0)
);

CREATE UNIQUE INDEX "OrderBundle_bundleGroupId_key" ON "OrderBundle"("bundleGroupId");
CREATE INDEX "OrderBundle_orderId_status_idx" ON "OrderBundle"("orderId", "status");
CREATE INDEX "OrderBundle_productId_idx" ON "OrderBundle"("productId");

ALTER TABLE "Refund" ADD COLUMN "bundleGroupId" UUID;
CREATE INDEX "Refund_bundleGroupId_idx" ON "Refund"("bundleGroupId");

ALTER TABLE "Refund"
ADD CONSTRAINT "Refund_bundleGroupId_fkey"
FOREIGN KEY ("bundleGroupId") REFERENCES "OrderBundle"("bundleGroupId")
ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "OrderBundle"
ADD CONSTRAINT "OrderBundle_orderId_productId_fkey"
FOREIGN KEY ("orderId", "productId") REFERENCES "OrderItem"("orderId", "productId")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Ticket"
ADD COLUMN "bundleGroupId" UUID,
ADD COLUMN "bundleIndex" INTEGER,
ADD COLUMN "isBundleFreePass" BOOLEAN NOT NULL DEFAULT false,
ADD CONSTRAINT "Ticket_bundle_pass_shape_check"
  CHECK (
    (
      "bundleGroupId" IS NULL
      AND "bundleIndex" IS NULL
      AND "isBundleFreePass" = false
    )
    OR (
      "bundleGroupId" IS NOT NULL
      AND "bundleIndex" IS NOT NULL
      AND "bundleIndex" BETWEEN 1 AND 5
      AND "isBundleFreePass" = ("bundleIndex" = 5)
    )
  );

CREATE UNIQUE INDEX "Ticket_bundleGroupId_bundleIndex_key"
ON "Ticket"("bundleGroupId", "bundleIndex");

ALTER TABLE "Ticket"
ADD CONSTRAINT "Ticket_bundleGroupId_fkey"
FOREIGN KEY ("bundleGroupId") REFERENCES "OrderBundle"("bundleGroupId")
ON DELETE CASCADE ON UPDATE CASCADE;