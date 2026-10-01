ALTER TABLE "Donation"
ADD COLUMN "providerMerchantReference" TEXT,
ADD COLUMN "providerCheckoutUrl" TEXT;

CREATE UNIQUE INDEX "Donation_paymentProvider_providerMerchantReference_key"
ON "Donation"("paymentProvider", "providerMerchantReference");