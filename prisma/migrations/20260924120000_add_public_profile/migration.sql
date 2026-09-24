CREATE TABLE IF NOT EXISTS "PublicProfile" (
  "id" TEXT NOT NULL,
  "published" BOOLEAN NOT NULL DEFAULT true,
  "eyebrow" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "intro" TEXT NOT NULL,
  "vision" TEXT NOT NULL,
  "mission" TEXT NOT NULL,
  "contactEmail" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "PublicProfile_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "PublicProfilePerson" (
  "id" TEXT NOT NULL,
  "profileId" TEXT NOT NULL,
  "group" TEXT NOT NULL,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "name" TEXT NOT NULL,
  "role" TEXT NOT NULL,
  "bio" TEXT,
  "imageUrl" TEXT,
  "imageFileId" TEXT,
  "imageAlt" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "PublicProfilePerson_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "PublicProfilePerson_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "PublicProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "PublicProfilePerson_profileId_group_sortOrder_idx" ON "PublicProfilePerson"("profileId", "group", "sortOrder");