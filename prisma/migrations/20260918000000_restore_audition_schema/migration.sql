CREATE TABLE IF NOT EXISTS "Audition" (
    "id" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "callingLabel" TEXT,
    "applicationOpenAt" TIMESTAMP(3),
    "applicationCloseAt" TIMESTAMP(3),
    "auditionDate" TIMESTAMP(3),
    "auditionVenue" TEXT,
    "maxApplicants" INTEGER,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Audition_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "AuditionSlot" (
    "id" TEXT NOT NULL,
    "auditionId" TEXT NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "capacity" INTEGER NOT NULL DEFAULT 1,
    "bookedCount" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "venue" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AuditionSlot_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "AuditionApplication" (
    "id" TEXT NOT NULL,
    "auditionId" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "slotId" TEXT,
    "userId" TEXT,
    "applicantName" TEXT NOT NULL,
    "applicantEmail" TEXT NOT NULL,
    "phone" TEXT,
    "performanceType" TEXT,
    "experienceLevel" TEXT,
    "bio" TEXT,
    "videoUrl" TEXT,
    "songOrPiece" TEXT,
    "notes" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "reviewedByUserId" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AuditionApplication_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "Audition_eventId_key" ON "Audition"("eventId");
CREATE INDEX IF NOT EXISTS "AuditionSlot_auditionId_startsAt_idx" ON "AuditionSlot"("auditionId", "startsAt");
CREATE INDEX IF NOT EXISTS "AuditionSlot_status_idx" ON "AuditionSlot"("status");
CREATE INDEX IF NOT EXISTS "AuditionApplication_auditionId_status_idx" ON "AuditionApplication"("auditionId", "status");
CREATE INDEX IF NOT EXISTS "AuditionApplication_eventId_idx" ON "AuditionApplication"("eventId");
CREATE INDEX IF NOT EXISTS "AuditionApplication_slotId_idx" ON "AuditionApplication"("slotId");

ALTER TABLE "Audition" ADD CONSTRAINT "Audition_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AuditionSlot" ADD CONSTRAINT "AuditionSlot_auditionId_fkey" FOREIGN KEY ("auditionId") REFERENCES "Audition"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AuditionApplication" ADD CONSTRAINT "AuditionApplication_auditionId_fkey" FOREIGN KEY ("auditionId") REFERENCES "Audition"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AuditionApplication" ADD CONSTRAINT "AuditionApplication_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AuditionApplication" ADD CONSTRAINT "AuditionApplication_slotId_fkey" FOREIGN KEY ("slotId") REFERENCES "AuditionSlot"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "AuditionApplication" ADD CONSTRAINT "AuditionApplication_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
