ALTER TABLE "VoteOption"
  ADD COLUMN "votingSlug" TEXT;

UPDATE "VoteOption"
SET "votingSlug" = COALESCE(
  NULLIF(trim(BOTH '-' FROM regexp_replace(lower("name"), '[^a-z0-9]+', '-', 'g')), ''),
  'contestant'
) || '-' || substr(md5("id"), 1, 8)
WHERE "votingSlug" IS NULL;

ALTER TABLE "VoteOption"
  ALTER COLUMN "votingSlug" SET NOT NULL;

CREATE UNIQUE INDEX "VoteOption_votingSlug_key"
  ON "VoteOption"("votingSlug");
