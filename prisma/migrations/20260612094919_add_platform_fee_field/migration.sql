/*
  Warnings:

  - You are about to drop the column `vendorAmount` on the `Order` table. All the data in the column will be lost.
  - Made the column `platformFee` on table `Order` required. This step will fail if there are existing NULL values in that column.

*/
-- AlterTable
ALTER TABLE "Order" DROP COLUMN "vendorAmount",
ALTER COLUMN "platformFee" SET NOT NULL,
ALTER COLUMN "platformFee" SET DEFAULT 0.0;
