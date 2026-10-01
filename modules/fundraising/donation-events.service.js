import { inngest } from "@/inngest/client";

export async function queueFundraisingDonationReceipt(donationId) {
  return inngest.send({
    id: `fundraising-receipt-${donationId}`,
    name: "fundraising/donation.confirmed",
    data: { donationId },
  });
}

export async function queueFundraisingCampaignUpdateNotification(updateId) {
  return inngest.send({
    id: `fundraising-campaign-update-${updateId}`,
    name: "fundraising/campaign.update.published",
    data: { updateId },
  });
}