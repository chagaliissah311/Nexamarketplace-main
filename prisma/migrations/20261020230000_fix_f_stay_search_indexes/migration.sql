CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE INDEX "Product_location_trgm_idx"
  ON "Product" USING GIN ("location" gin_trgm_ops);
