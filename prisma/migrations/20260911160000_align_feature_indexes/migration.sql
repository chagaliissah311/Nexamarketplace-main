DROP INDEX IF EXISTS "Conversation_buyerId_updatedAt_idx";
DROP INDEX IF EXISTS "Conversation_vendorId_updatedAt_idx";
DROP INDEX IF EXISTS "Message_conversationId_createdAt_idx";
DROP INDEX IF EXISTS "Product_storeId_category_createdAt_idx";

CREATE INDEX "Conversation_buyerId_updatedAt_idx" ON "Conversation"("buyerId", "updatedAt");
CREATE INDEX "Conversation_vendorId_updatedAt_idx" ON "Conversation"("vendorId", "updatedAt");
CREATE INDEX "Message_conversationId_createdAt_idx" ON "Message"("conversationId", "createdAt");
CREATE INDEX "Product_storeId_category_createdAt_idx" ON "Product"("storeId", "category", "createdAt");
