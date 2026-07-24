DO $$ BEGIN
  CREATE TYPE "ContributionStatus" AS ENUM ('PENDING','APPROVED','REJECTED','ARCHIVED','FLAGGED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE "Contribution" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "Contribution"
  ALTER COLUMN "status" TYPE "ContributionStatus"
  USING ("status"::text::"ContributionStatus");
ALTER TABLE "Contribution" ALTER COLUMN "status" SET DEFAULT 'PENDING';
