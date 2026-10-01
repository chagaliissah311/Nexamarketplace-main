import { advanceFundraisingRecurringPlan, findFundraisingRecurringPlanForResult } from "./recurring-donation.repository.js";

const MAX_RETRY_ATTEMPTS = 3;
const RETRY_DELAY_MS = 24 * 60 * 60 * 1000;

function addOneMonth(date) {
  const nextDate = new Date(date);
  const dayOfMonth = nextDate.getUTCDate();
  nextDate.setUTCDate(1);
  nextDate.setUTCMonth(nextDate.getUTCMonth() + 1);
  const lastDayOfMonth = new Date(Date.UTC(nextDate.getUTCFullYear(), nextDate.getUTCMonth() + 1, 0)).getUTCDate();
  nextDate.setUTCDate(Math.min(dayOfMonth, lastDayOfMonth));
  return nextDate;
}

export async function updateRecurringDonationAfterAttempt(recurringDonationId, donationId, status, now = new Date()) {
  if (!recurringDonationId || !["confirmed", "failed"].includes(status)) return false;
  const plan = await findFundraisingRecurringPlanForResult(recurringDonationId);
  if (!plan || plan.pendingDonationId !== donationId) return false;

  const data = status === "confirmed"
    ? {
      status: plan.status,
      nextChargeAt: addOneMonth(now),
      pendingDonationId: null,
      reminderSentAt: null,
      failureCount: 0,
      lastFailureAt: null,
    }
    : {
      status: plan.failureCount + 1 >= MAX_RETRY_ATTEMPTS ? "paused" : plan.status,
      nextChargeAt: new Date(now.getTime() + RETRY_DELAY_MS),
      pendingDonationId: null,
      reminderSentAt: null,
      failureCount: plan.failureCount + 1,
      lastFailureAt: now,
    };

  const result = await advanceFundraisingRecurringPlan(recurringDonationId, donationId, data);
  return result.count === 1;
}