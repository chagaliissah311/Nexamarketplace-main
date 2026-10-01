import prisma from "@/lib/prisma";

export function createFundraisingRecurringPlan(data) {
  return prisma.recurringDonation.create({ data, select: { id: true, donorId: true, campaignId: true, amountCents: true, status: true, nextChargeAt: true } });
}

export function findFundraisingRecurringPlanForCharge(id, donorId) {
  return prisma.recurringDonation.findFirst({
    where: { id, donorId, status: "active", pendingDonationId: null },
    select: { id: true, donorId: true, campaignId: true, amountCents: true, phoneEncrypted: true, coverFees: true, isAnonymous: true, showInLeaderboard: true, nextChargeAt: true, failureCount: true, pendingDonationId: true },
  });
}

export function attachDonationToRecurringPlan(id, donorId, donationId) {
  return prisma.recurringDonation.updateMany({
    where: { id, donorId, status: "active", pendingDonationId: null },
    data: { pendingDonationId: donationId },
  });
}

export function listRecurringPlansNeedingReminder(from, until, take = 100) {
  return prisma.recurringDonation.findMany({
    where: { status: "active", reminderSentAt: null, nextChargeAt: { gt: from, lte: until } },
    orderBy: { nextChargeAt: "asc" },
    take,
    select: { id: true, donorId: true, amountCents: true, nextChargeAt: true, donor: { select: { email: true, name: true } }, campaign: { select: { title: true, slug: true } } },
  });
}

export function markRecurringPlanReminderSent(id, now = new Date()) {
  return prisma.recurringDonation.updateMany({ where: { id, status: "active", reminderSentAt: null }, data: { reminderSentAt: now } });
}

export function resetRecurringPlanReminder(id) {
  return prisma.recurringDonation.updateMany({ where: { id, status: "active" }, data: { reminderSentAt: null } });
}

export function listRecurringPlansDue(now, take = 100) {
  return prisma.recurringDonation.findMany({
    where: { status: "active", pendingDonationId: null, nextChargeAt: { lte: now } },
    orderBy: { nextChargeAt: "asc" },
    take,
    select: { id: true, donorId: true, campaignId: true, amountCents: true, phoneEncrypted: true, coverFees: true, isAnonymous: true, showInLeaderboard: true, nextChargeAt: true, failureCount: true },
  });
}

export function findFundraisingRecurringPlanForResult(id) {
  return prisma.recurringDonation.findUnique({ where: { id }, select: { id: true, status: true, nextChargeAt: true, failureCount: true, pendingDonationId: true } });
}

export function advanceFundraisingRecurringPlan(id, donationId, data) {
  return prisma.recurringDonation.updateMany({
    where: { id, pendingDonationId: donationId },
    data,
  });
}

export function cancelFundraisingRecurringPlan(id, donorId, now = new Date()) {
  return prisma.recurringDonation.updateMany({
    where: { id, donorId, status: { in: ["active", "paused"] } },
    data: { status: "cancelled", cancelledAt: now, pendingDonationId: null },
  });
}

export function resumeFundraisingRecurringPlan(id, donorId, now = new Date()) {
  return prisma.recurringDonation.updateMany({
    where: { id, donorId, status: "paused", pendingDonationId: null },
    data: { status: "active", nextChargeAt: now, reminderSentAt: null, failureCount: 0, lastFailureAt: null },
  });
}

export function findFundraisingRecurringPlanForOwner(id, donorId) {
  return prisma.recurringDonation.findFirst({ where: { id, donorId }, select: { id: true, status: true } });
}

export function findRecurringPlanWithPendingDonation(id, donorId) {
  return prisma.recurringDonation.findFirst({
    where: { id, donorId },
    select: { pendingDonationId: true, status: true },
  });
}