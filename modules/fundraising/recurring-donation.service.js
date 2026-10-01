import { z } from "zod";
import { normalizeKenyanMpesaPhone } from "@/lib/mpesaStkPush";
import { sendDonationReminderEmail } from "@/lib/fundraisingEmail";
import { MIN_DONATION_AMOUNT_CENTS, MAX_DONATION_AMOUNT_CENTS, startMpesaDonation } from "./donation.service.js";
import { findCampaignStatus } from "./donation.repository.js";
import { decryptRecurringPhone, encryptRecurringPhone } from "./recurring-donation-crypto.js";
import {
  cancelFundraisingRecurringPlan,
  createFundraisingRecurringPlan,
  findFundraisingRecurringPlanForCharge,
  listRecurringPlansDue,
  listRecurringPlansNeedingReminder,
  markRecurringPlanReminderSent,
  resumeFundraisingRecurringPlan,
  resetRecurringPlanReminder,
} from "./recurring-donation.repository.js";

const createMonthlyPlanInput = z.object({
  campaignId: z.string().trim().min(1),
  amountCents: z.number().int().safe().min(MIN_DONATION_AMOUNT_CENTS).max(MAX_DONATION_AMOUNT_CENTS).multipleOf(100),
  phone: z.string().trim().min(1),
  coverFees: z.boolean().default(false),
  isAnonymous: z.boolean().default(false),
  showInLeaderboard: z.boolean().default(false),
}).strict();

function idempotencyKeyForPlan(plan) {
  const occurrence = plan.nextChargeAt.toISOString().replace(/[-:.TZ]/g, "").slice(0, 14);
  return `recurring-${plan.id}-${occurrence}-${plan.failureCount}`;
}

export async function startRecurringDonationCycle(planId, donorId, origin, now = new Date()) {
  const plan = await findFundraisingRecurringPlanForCharge(planId, donorId);
  if (!plan) throw new Error("RECURRING_PLAN_NOT_DUE_OR_NOT_ACTIVE");
  if (plan.nextChargeAt > now) throw new Error("RECURRING_PLAN_NOT_DUE");

  return startMpesaDonation({
    donorId: plan.donorId,
    campaignId: plan.campaignId,
    amountCents: Number(plan.amountCents),
    phone: decryptRecurringPhone(plan.phoneEncrypted),
    coverFees: plan.coverFees,
    isAnonymous: plan.isAnonymous,
    showInLeaderboard: plan.showInLeaderboard,
    idempotencyKey: idempotencyKeyForPlan(plan),
    recurringDonationId: plan.id,
  }, origin);
}

export async function createMonthlyFundraisingDonation(donorId, input, origin, now = new Date()) {
  const parsed = createMonthlyPlanInput.parse(input);
  const campaign = await findCampaignStatus(parsed.campaignId);
  if (!campaign || campaign.status !== "active") throw new Error("CAMPAIGN_NOT_AVAILABLE");
  const phone = normalizeKenyanMpesaPhone(parsed.phone);
  const plan = await createFundraisingRecurringPlan({
    donorId,
    campaignId: parsed.campaignId,
    amountCents: BigInt(parsed.amountCents),
    phoneEncrypted: encryptRecurringPhone(phone),
    coverFees: parsed.coverFees,
    isAnonymous: parsed.isAnonymous,
    showInLeaderboard: parsed.showInLeaderboard && !parsed.isAnonymous,
    status: "active",
    frequency: "monthly",
    nextChargeAt: now,
  });

  try {
    const attempt = await startRecurringDonationCycle(plan.id, donorId, origin, now);
    return { recurringDonationId: plan.id, donation: attempt.donation, checkoutRequestId: attempt.checkoutRequestId };
  } catch (error) {
    error.recurringDonationId = plan.id;
    throw error;
  }
}

export async function processDueRecurringDonationPlans({ step, now = new Date(), origin }) {
  const duePlans = await step.run("find-due-fundraising-recurring-plans", () => listRecurringPlansDue(now, 100));
  const results = [];
  for (const plan of duePlans) {
    const result = await step.run(`start-recurring-fundraising-donation-${plan.id}-${plan.failureCount}`, async () => {
      try {
        const attempt = await startRecurringDonationCycle(plan.id, plan.donorId, origin, now);
        return { planId: plan.id, donationId: attempt.donation.id, status: attempt.donation.status };
      } catch (error) {
        if (error.message === "RECURRING_PLAN_NOT_DUE_OR_NOT_ACTIVE" || error.message === "RECURRING_PLAN_NOT_DUE") return { planId: plan.id, skipped: true };
        return { planId: plan.id, error: error.message };
      }
    });
    results.push(result);
  }
  return { processed: duePlans.length, results };
}

export async function sendRecurringDonationReminders({ step, now = new Date(), baseUrl = "https://nexaafriqa.com" }) {
  const until = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  const plans = await step.run("find-upcoming-fundraising-recurring-plans", () => listRecurringPlansNeedingReminder(now, until, 100));
  const results = [];

  for (const plan of plans) {
    const result = await step.run(`send-recurring-fundraising-reminder-${plan.id}`, async () => {
      const claimed = await markRecurringPlanReminderSent(plan.id, now);
      if (claimed.count !== 1) return { planId: plan.id, skipped: true };
      try {
        const result = await sendDonationReminderEmail({
          to: plan.donor.email,
          donorName: plan.donor.name,
          campaignTitle: plan.campaign.title,
          amountCents: plan.amountCents.toString(),
          dueAt: plan.nextChargeAt,
          dashboardUrl: `${baseUrl.replace(/\/$/, "")}/fundraising/dashboard`,
        });
        return { planId: plan.id, sent: result.sent };
      } catch (error) {
        await resetRecurringPlanReminder(plan.id);
        throw error;
      }
    });
    results.push(result);
  }
  return { remindersFound: plans.length, results };
}

export async function cancelMonthlyFundraisingDonation(donorId, recurringDonationId) {
  const result = await cancelFundraisingRecurringPlan(recurringDonationId, donorId);
  if (result.count !== 1) throw new Error("RECURRING_PLAN_NOT_ACTIVE");
  return { id: recurringDonationId, status: "cancelled" };
}

export async function resumeMonthlyFundraisingDonation(donorId, recurringDonationId) {
  const result = await resumeFundraisingRecurringPlan(recurringDonationId, donorId);
  if (result.count !== 1) throw new Error("RECURRING_PLAN_NOT_PAUSED");
  return { id: recurringDonationId, status: "active" };
}