DO $$ BEGIN
  CREATE TYPE "ContributorAppStatus" AS ENUM ('PENDING','APPROVED','REJECTED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE "ContributorApplication" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "ContributorApplication"
  ALTER COLUMN "status" TYPE "ContributorAppStatus"
  USING ("status"::text::"ContributorAppStatus");
ALTER TABLE "ContributorApplication" ALTER COLUMN "status" SET DEFAULT 'PENDING';
