CREATE TABLE IF NOT EXISTS "CreatorApplication" (
  "id" TEXT NOT NULL,
  "userId" TEXT,
  "name" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "phone" TEXT,
  "bio" TEXT,
  "portfolio" JSONB,
  "status" TEXT NOT NULL DEFAULT 'pending',
  "reviewedBy" TEXT,
  "reviewedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CreatorApplication_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "CreatorApplication_userId_idx"
  ON "CreatorApplication"("userId");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'CreatorApplication_userId_fkey'
      AND conrelid = '"CreatorApplication"'::regclass
  ) THEN
    ALTER TABLE "CreatorApplication"
      ADD CONSTRAINT "CreatorApplication_userId_fkey"
      FOREIGN KEY ("userId") REFERENCES "User"("id")
      ON DELETE NO ACTION ON UPDATE CASCADE;
  END IF;
END
$$;
