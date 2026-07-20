-- Migration: Add pdfFileId to CourseUnit and InstitutionDocument
-- Date: 2026-07-20
-- Purpose: Track ImageKit file IDs for cleanup when re-uploading

ALTER TABLE "CourseUnit" ADD COLUMN IF NOT EXISTS "pdfFileId" TEXT;
ALTER TABLE "InstitutionDocument" ADD COLUMN IF NOT EXISTS "pdfFileId" TEXT;
