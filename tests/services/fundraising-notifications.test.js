import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({ donation: {}, fundraisingCampaignMilestoneNotification: {}, campaignUpdate: {} }));
const sms = vi.hoisted(() => ({ send: vi.fn() }));
const email = vi.hoisted(() => ({ send: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ default: db }));
vi.mock("@/lib/smsProvider", () => ({ sendSmsMessage: sms.send }));
vi.mock("@/lib/fundraisingEmail", () => ({ sendFundraisingEmail: email.send }));
vi.mock("@/modules/fundraising/recurring-donation-crypto.js", () => ({ decryptRecurringPhone: () => "254712345678" }));

import {
  collectFundraisingMilestonesForDonation,
  listFundraisingCampaignUpdateRecipients,
  sendFundraisingDonationConfirmationSms,
  sendFundraisingMilestoneEmail,
} from "@/modules/fundraising";

describe("fundraising donor notifications", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    sms.send.mockResolvedValue({ sent: true, provider: "stub" });
    email.send.mockResolvedValue({ sent: true, provider: "stub" });
  });

  it("sends an SMS confirmation only with donor consent and a confirmed donation", async () => {
    db.donation.findUnique = vi.fn().mockResolvedValue({ id: "d-1", status: "confirmed", amountCents: 5000n, donorPhoneEncrypted: "cipher", smsConsent: true, smsConfirmationSentAt: null,
      campaign: { title: "School Fund", slug: "school-fund" } });
    db.donation.updateMany = vi.fn().mockResolvedValue({ count: 1 });
    await expect(sendFundraisingDonationConfirmationSms("d-1", "https://example.test")).resolves.toMatchObject({ sent: true });
    expect(sms.send).toHaveBeenCalledWith(expect.objectContaining({ to: "254712345678", message: expect.stringContaining("Payment confirmed") }));
    expect(db.donation.updateMany).toHaveBeenCalledWith(expect.objectContaining({ where: { id: "d-1", status: "confirmed", smsConfirmationSentAt: null } }));

    db.donation.findUnique.mockResolvedValueOnce({ status: "confirmed", smsConsent: false });
    await expect(sendFundraisingDonationConfirmationSms("d-2")).resolves.toMatchObject({ sent: false, reason: "SMS_NOT_ELIGIBLE" });
    expect(sms.send).toHaveBeenCalledTimes(1);
  });

  it("collects each reached campaign milestone once and emails the organizer", async () => {
    db.donation.findUnique = vi.fn().mockResolvedValue({ status: "confirmed", campaign: { id: "c-1", title: "School Fund", slug: "school-fund", goalAmountCents: 10000n, owner: { email: "organizer@example.test", name: "Organizer" } } });
    db.donation.aggregate = vi.fn().mockResolvedValue({ _sum: { amountCents: 5000n } });
    db.fundraisingCampaignMilestoneNotification.create = vi.fn(async ({ data }) => ({ id: `notice-${data.milestonePercent}`, ...data, sentAt: null }));
    db.fundraisingCampaignMilestoneNotification.updateMany = vi.fn().mockResolvedValue({ count: 1 });
    const notices = await collectFundraisingMilestonesForDonation("d-1");
    expect(notices.map(({ milestonePercent }) => milestonePercent)).toEqual([25, 50]);
    expect(() => JSON.stringify(notices)).not.toThrow();
    await sendFundraisingMilestoneEmail(notices[0], "https://example.test");
    expect(email.send).toHaveBeenCalledWith(expect.objectContaining({ to: "organizer@example.test", subject: expect.stringContaining("25%") }));
    expect(db.fundraisingCampaignMilestoneNotification.updateMany).toHaveBeenCalledWith(expect.objectContaining({ where: { id: "notice-25", sentAt: null } }));
  });

  it("selects campaign update recipients only from donors who opted in", async () => {
    db.campaignUpdate.findUnique = vi.fn().mockResolvedValue({ id: "u-1", title: "Progress", body: "The roof is complete.", campaign: { id: "c-1", title: "School Fund", slug: "school-fund" } });
    db.donation.findMany = vi.fn().mockResolvedValue([{ donorEmail: "supporter@example.test" }]);
    await expect(listFundraisingCampaignUpdateRecipients("u-1")).resolves.toMatchObject({ emails: ["supporter@example.test"] });
    expect(db.donation.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ status: "confirmed", campaignUpdatesConsent: true }) }));
  });
});