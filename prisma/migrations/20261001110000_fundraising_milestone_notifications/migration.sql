CREATE TABLE "FundraisingCampaignMilestoneNotification" (
  "id" TEXT NOT NULL,
  "campaignId" TEXT NOT NULL,
  "milestonePercent" INTEGER NOT NULL,
  "claimedAt" TIMESTAMP(3),
  "sentAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "FundraisingCampaignMilestoneNotification_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "FundraisingCampaignMilestoneNotification_milestonePercent_check" CHECK ("milestonePercent" IN (25, 50, 75, 100))
);

CREATE UNIQUE INDEX "FundraisingCampaignMilestoneNotification_campaignId_milestonePercent_key"
  ON "FundraisingCampaignMilestoneNotification"("campaignId", "milestonePercent");
CREATE INDEX "FundraisingCampaignMilestoneNotification_sentAt_createdAt_idx"
  ON "FundraisingCampaignMilestoneNotification"("sentAt", "createdAt");

ALTER TABLE "FundraisingCampaignMilestoneNotification"
  ADD CONSTRAINT "FundraisingCampaignMilestoneNotification_campaignId_fkey"
  FOREIGN KEY ("campaignId") REFERENCES "Campaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;