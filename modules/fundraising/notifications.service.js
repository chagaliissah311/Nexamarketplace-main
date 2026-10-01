import prisma from "@/lib/prisma";
import { sendSmsMessage } from "@/lib/smsProvider";
import { sendFundraisingEmail } from "@/lib/fundraisingEmail";
import { decryptRecurringPhone } from "./recurring-donation-crypto.js";

export async function sendFundraisingDonationConfirmationSms(donationId, baseUrl = "https://nexaafriqa.com") {
  const donation = await prisma.donation.findUnique({ where: { id: donationId }, select: {
    id: true, status: true, amountCents: true, donorPhoneEncrypted: true, smsConsent: true, smsConfirmationSentAt: true,
    campaign: { select: { title: true, slug: true } },
  } });
  if (!donation || donation.status !== "confirmed" || !donation.smsConsent || !donation.donorPhoneEncrypted || donation.smsConfirmationSentAt) {
    return { sent: false, reason: "SMS_NOT_ELIGIBLE" };
  }
  const url = `${baseUrl.replace(/\/$/, "")}/fundraising/${encodeURIComponent(donation.campaign.slug)}`;
  const amount = (Number(donation.amountCents) / 100).toLocaleString("en-KE");
  const result = await sendSmsMessage({
    to: decryptRecurringPhone(donation.donorPhoneEncrypted),
    message: `Thank you for your KES ${amount} donation to ${donation.campaign.title}. Payment confirmed: ${url}`,
  });
  if (result.sent) await prisma.donation.updateMany({ where: { id: donation.id, status: "confirmed", smsConfirmationSentAt: null }, data: { smsConfirmationSentAt: new Date() } });
  return result;
}

export async function collectFundraisingMilestonesForDonation(donationId) {
  const donation = await prisma.donation.findUnique({ where: { id: donationId }, select: {
    status: true,
    campaign: { select: { id: true, title: true, slug: true, goalAmountCents: true, owner: { select: { email: true, name: true } } } },
  } });
  if (!donation || donation.status !== "confirmed" || donation.campaign.goalAmountCents <= 0n) return [];
  const total = await prisma.donation.aggregate({ where: { campaignId: donation.campaign.id, status: "confirmed" }, _sum: { amountCents: true } });
  const raised = total._sum.amountCents ?? 0n;
  const thresholds = [25, 50, 75, 100].filter((percent) => raised * 100n >= donation.campaign.goalAmountCents * BigInt(percent));
  const notices = [];
  for (const milestonePercent of thresholds) {
    let notice;
    try {
      notice = await prisma.fundraisingCampaignMilestoneNotification.create({ data: { campaignId: donation.campaign.id, milestonePercent } });
    } catch (error) {
      if (error?.code !== "P2002") throw error;
      notice = await prisma.fundraisingCampaignMilestoneNotification.findUnique({ where: { campaignId_milestonePercent: { campaignId: donation.campaign.id, milestonePercent } } });
    }
    if (notice && !notice.sentAt && donation.campaign.owner.email) {
      const staleClaim = new Date(Date.now() - 30 * 60_000);
      const claimed = await prisma.fundraisingCampaignMilestoneNotification.updateMany({
        where: { id: notice.id, sentAt: null, OR: [{ claimedAt: null }, { claimedAt: { lt: staleClaim } }] },
        data: { claimedAt: new Date() },
      });
      if (claimed.count === 1) {
        const { goalAmountCents, ...campaign } = donation.campaign;
        notices.push({ ...notice, campaign, raisedAmountCents: raised.toString() });
      }
    }
  }
  return notices;
}

export async function sendFundraisingMilestoneEmail(notice, baseUrl = "https://nexaafriqa.com") {
  if (!notice.campaign?.owner?.email) return { sent: false, reason: "MILESTONE_RECIPIENT_MISSING" };
  try {
    const result = await sendFundraisingEmail({
      to: notice.campaign.owner.email,
      subject: `${notice.milestonePercent}% of your campaign goal reached`,
      heading: "Your community is making progress",
      message: `${notice.campaign.title} has reached ${notice.milestonePercent}% of its fundraising goal. Thank you for keeping supporters informed.`,
      actionLabel: "View campaign",
      actionUrl: `${baseUrl.replace(/\/$/, "")}/fundraising/${encodeURIComponent(notice.campaign.slug)}`,
    });
    if (result.sent) await prisma.fundraisingCampaignMilestoneNotification.updateMany({ where: { id: notice.id, sentAt: null }, data: { sentAt: new Date(), claimedAt: null } });
    else await prisma.fundraisingCampaignMilestoneNotification.updateMany({ where: { id: notice.id, sentAt: null }, data: { claimedAt: null } });
    return result;
  } catch (error) {
    await prisma.fundraisingCampaignMilestoneNotification.updateMany({ where: { id: notice.id, sentAt: null }, data: { claimedAt: null } });
    throw error;
  }
}

export async function listFundraisingCampaignUpdateRecipients(updateId) {
  const update = await prisma.campaignUpdate.findUnique({ where: { id: updateId }, select: { id: true, title: true, body: true, campaign: { select: { id: true, title: true, slug: true } } } });
  if (!update) return { update: null, emails: [] };
  const donations = await prisma.donation.findMany({ where: { campaignId: update.campaign.id, status: "confirmed", campaignUpdatesConsent: true, donorEmail: { not: null } },
    distinct: ["donorEmail"], orderBy: { donorEmail: "asc" }, take: 500, select: { donorEmail: true } });
  return { update, emails: donations.map(({ donorEmail }) => donorEmail).filter(Boolean) };
}

export async function sendFundraisingCampaignUpdateEmail({ email, update, baseUrl = "https://nexaafriqa.com" }) {
  return sendFundraisingEmail({
    to: email,
    subject: `Campaign update: ${update.campaign.title}`,
    heading: update.title,
    message: `${update.body}\n\nYou’re receiving this because you opted in to updates for ${update.campaign.title}.`,
    actionLabel: "Read campaign update",
    actionUrl: `${baseUrl.replace(/\/$/, "")}/fundraising/${encodeURIComponent(update.campaign.slug)}#campaign-updates`,
  });
}