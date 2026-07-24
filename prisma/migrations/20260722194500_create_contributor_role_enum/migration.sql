DROP TYPE IF EXISTS "public.ContributorRole" CASCADE;
CREATE TYPE "ContributorRole" AS ENUM ('CLASS_REP', 'LECTURER');
ALTER TABLE "ContributorProfile" ALTER COLUMN "role" TYPE "ContributorRole" USING ("role"::TEXT::"ContributorRole");
ALTER TABLE "ContributorApplication" ALTER COLUMN "role" TYPE "ContributorRole" USING ("role"::TEXT::"ContributorRole");
