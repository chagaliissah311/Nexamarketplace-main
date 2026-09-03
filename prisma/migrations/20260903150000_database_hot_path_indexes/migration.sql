-- Composite indexes matching the paginated messaging and rental-management hot paths.
CREATE INDEX IF NOT EXISTS "Product_storeId_category_createdAt_idx"
  ON "Product"("storeId", "category", "createdAt" DESC);

CREATE INDEX IF NOT EXISTS "Conversation_buyerId_updatedAt_idx"
  ON "Conversation"("buyerId", "updatedAt" DESC);

CREATE INDEX IF NOT EXISTS "Conversation_vendorId_updatedAt_idx"
  ON "Conversation"("vendorId", "updatedAt" DESC);

CREATE INDEX IF NOT EXISTS "Message_conversationId_createdAt_idx"
  ON "Message"("conversationId", "createdAt" DESC);

CREATE INDEX IF NOT EXISTS "Message_conversationId_read_senderId_idx"
  ON "Message"("conversationId", "read", "senderId");
