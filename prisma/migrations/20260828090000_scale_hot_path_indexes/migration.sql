CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE INDEX IF NOT EXISTS "Notification_userId_createdAt_idx" ON "Notification"("userId", "createdAt");
CREATE INDEX IF NOT EXISTS "Conversation_storeId_createdAt_idx" ON "Conversation"("storeId", "createdAt");
CREATE INDEX IF NOT EXISTS "Order_storeId_status_idx" ON "Order"("storeId", "status");
CREATE INDEX IF NOT EXISTS "Order_paymentMethod_isPaid_createdAt_idx" ON "Order"("paymentMethod", "isPaid", "createdAt");
CREATE INDEX IF NOT EXISTS "Product_isAvailable_createdAt_idx" ON "Product"("isAvailable", "createdAt");
CREATE INDEX IF NOT EXISTS "Product_name_trgm_idx" ON "Product" USING GIN ("name" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "Product_description_trgm_idx" ON "Product" USING GIN ("description" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "Product_subCategory_trgm_idx" ON "Product" USING GIN ("subCategory" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "Product_location_trgm_idx" ON "Product" USING GIN ("location" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "Store_name_trgm_idx" ON "Store" USING GIN ("name" gin_trgm_ops);
