-- Voting system migration
-- This migration adds the Poll, VoteTransaction, VoteAuditLog tables
-- and creates/updates VoteOption, Vote, and User tables

-- Create enums
CREATE TYPE VoteCategory AS ENUM ('MUSIC_GENRE','MOVIE_GENRE','COMEDY_GENRE','MODELING_CATEGORY','DANCE_GENRE','TV_SHOW_GENRE','PODCAST_CATEGORY');
CREATE TYPE VotePaymentStatus AS ENUM ('PENDING','PROCESSING','COMPLETED','FAILED','EXPIRED','REFUNDED');
CREATE TYPE PollStatus AS ENUM ('DRAFT','OPEN','CLOSED','ARCHIVED');

-- Create Poll table
CREATE TABLE "Poll" (
  "id" TEXT NOT NULL PRIMARY KEY DEFAULT gen_random_uuid(),
  "title" TEXT NOT NULL,
  "description" TEXT,
  "category" VoteCategory NOT NULL DEFAULT 'MUSIC_GENRE',
  "status" PollStatus NOT NULL DEFAULT 'DRAFT',
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "isArchived" BOOLEAN NOT NULL DEFAULT false,
  "startsAt" TIMESTAMP,
  "endsAt" TIMESTAMP,
  "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
  "updatedAt" TIMESTAMP NOT NULL DEFAULT now()
);

-- Create VoteOption table
CREATE TABLE "VoteOption" (
  "id" TEXT NOT NULL PRIMARY KEY DEFAULT gen_random_uuid(),
  "pollId" TEXT,
  "name" TEXT NOT NULL,
  "category" VoteCategory NOT NULL DEFAULT 'MUSIC_GENRE',
  "bio" TEXT,
  "imageUrl" TEXT,
  "voteCount" INTEGER NOT NULL DEFAULT 0,
  "totalRevenue" INTEGER NOT NULL DEFAULT 0,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "isArchived" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
  "updatedAt" TIMESTAMP NOT NULL DEFAULT now()
);

-- Create Vote table
CREATE TABLE "Vote" (
  "id" TEXT NOT NULL PRIMARY KEY DEFAULT gen_random_uuid(),
  "userId" TEXT NOT NULL,
  "pollId" TEXT,
  "optionId" TEXT NOT NULL,
  "voteCount" INTEGER NOT NULL DEFAULT 1,
  "unitPrice" INTEGER NOT NULL DEFAULT 100,
  "totalPrice" INTEGER NOT NULL,
  "phoneNumber" TEXT NOT NULL,
  "paymentRef" TEXT,
  "checkoutRequestId" TEXT,
  "transactionId" TEXT UNIQUE,
  "paymentStatus" VotePaymentStatus NOT NULL DEFAULT 'PENDING',
  "paymentMethod" TEXT,
  "confirmedAt" TIMESTAMP,
  "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
  "updatedAt" TIMESTAMP NOT NULL DEFAULT now()
);

-- Create VoteTransaction table
CREATE TABLE "VoteTransaction" (
  "id" TEXT NOT NULL PRIMARY KEY DEFAULT gen_random_uuid(),
  "voteId" TEXT NOT NULL UNIQUE,
  "gateway" TEXT DEFAULT 'MPESA',
  "amount" INTEGER NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'KES',
  "status" VotePaymentStatus NOT NULL DEFAULT 'PENDING',
  "gatewayResponse" JSONB DEFAULT '{}',
  "receiptUrl" TEXT,
  "failureReason" TEXT,
  "processedAt" TIMESTAMP,
  "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
  "updatedAt" TIMESTAMP NOT NULL DEFAULT now()
);

-- Create VoteAuditLog table
CREATE TABLE "VoteAuditLog" (
  "id" TEXT NOT NULL PRIMARY KEY DEFAULT gen_random_uuid(),
  "voteId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "optionId" TEXT NOT NULL,
  "pollId" TEXT,
  "action" TEXT NOT NULL,
  "paymentStatus" TEXT,
  "phoneNumber" TEXT,
  "ipAddress" TEXT,
  "userAgent" TEXT,
  "amount" INTEGER,
  "voteCount" INTEGER,
  "metadata" JSONB DEFAULT '{}',
  "createdAt" TIMESTAMP NOT NULL DEFAULT now()
);

-- Update User table
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "phoneNumber" TEXT;

-- Create indexes
CREATE INDEX IF NOT EXISTS "VoteOption_pollId_idx" ON "VoteOption"("pollId");
CREATE INDEX IF NOT EXISTS "Vote_pollId_idx" ON "Vote"("pollId");
CREATE INDEX IF NOT EXISTS "Vote_transactionId_idx" ON "Vote"("transactionId");
CREATE INDEX IF NOT EXISTS "Poll_category_status_idx" ON "Poll"("category", "status");
CREATE INDEX IF NOT EXISTS "Poll_startsAt_idx" ON "Poll"("startsAt");
CREATE INDEX IF NOT EXISTS "Poll_endsAt_idx" ON "Poll"("endsAt");
CREATE INDEX IF NOT EXISTS "VoteTransaction_status_idx" ON "VoteTransaction"("status");
CREATE INDEX IF NOT EXISTS "VoteTransaction_createdAt_idx" ON "VoteTransaction"("createdAt");
CREATE INDEX IF NOT EXISTS "VoteAuditLog_voteId_idx" ON "VoteAuditLog"("voteId");
CREATE INDEX IF NOT EXISTS "VoteAuditLog_userId_idx" ON "VoteAuditLog"("userId");
CREATE INDEX IF NOT EXISTS "VoteAuditLog_optionId_idx" ON "VoteAuditLog"("optionId");
CREATE INDEX IF NOT EXISTS "VoteAuditLog_paymentStatus_idx" ON "VoteAuditLog"("paymentStatus");
CREATE INDEX IF NOT EXISTS "VoteAuditLog_createdAt_idx" ON "VoteAuditLog"("createdAt");

-- Add foreign keys
-- Note: VoteCategory is an enum type, not a table, so no foreign key needed
ALTER TABLE "Vote" ADD CONSTRAINT "Vote_pollId_fkey" FOREIGN KEY ("pollId") REFERENCES "Poll"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Vote" ADD CONSTRAINT "Vote_optionId_fkey" FOREIGN KEY ("optionId") REFERENCES "VoteOption"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Vote" ADD CONSTRAINT "Vote_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "VoteTransaction" ADD CONSTRAINT "VoteTransaction_voteId_fkey" FOREIGN KEY ("voteId") REFERENCES "Vote"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "VoteAuditLog" ADD CONSTRAINT "VoteAuditLog_voteId_fkey" FOREIGN KEY ("voteId") REFERENCES "Vote"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "VoteAuditLog" ADD CONSTRAINT "VoteAuditLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "VoteOption" ADD CONSTRAINT "VoteOption_pollId_fkey" FOREIGN KEY ("pollId") REFERENCES "Poll"("id") ON DELETE SET NULL ON UPDATE CASCADE;
