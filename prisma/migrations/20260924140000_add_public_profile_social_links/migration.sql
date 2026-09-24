ALTER TABLE "PublicProfilePerson" ADD COLUMN IF NOT EXISTS "socialLinks" JSONB NOT NULL DEFAULT '[]'::jsonb;
