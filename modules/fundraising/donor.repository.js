import prisma from "@/lib/prisma";

export async function getFundraisingDonorOverview(donorId) {
  const [donations, lifetime] = await Promise.all([
    prisma.donation.findMany({
      where: { donorId, status: "confirmed" },
      orderBy: { confirmedAt: "desc" },
      take: 100,
      select: {
        id: true,
        amountCents: true,
        chargeAmountCents: true,
        paymentProvider: true,
        providerReceipt: true,
        confirmedAt: true,
        campaign: { select: { slug: true, title: true } },
      },
    }),
    prisma.donation.aggregate({ where: { donorId, status: "confirmed" }, _sum: { amountCents: true } }),
  ]);

  return { donations, lifetimeAmountCents: lifetime._sum.amountCents ?? 0n };
}

export function listFundraisingRecurringPlansForDonor(donorId) {
  return prisma.recurringDonation.findMany({
    where: { donorId },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      amountCents: true,
      status: true,
      frequency: true,
      nextChargeAt: true,
      failureCount: true,
      createdAt: true,
      campaign: { select: { slug: true, title: true } },
    },
  });
}

export function findFundraisingDonationReceipt(donationId, donorId) {
  return prisma.donation.findFirst({
    where: { id: donationId, donorId, status: "confirmed" },
    select: {
      id: true,
      amountCents: true,
      chargeAmountCents: true,
      platformFeeCents: true,
      providerFeeCents: true,
      beneficiaryAmountCents: true,
      currency: true,
      paymentProvider: true,
      providerReceipt: true,
      confirmedAt: true,
      receiptEmailedAt: true,
      isAnonymous: true,
      donorEmail: true,
      donor: { select: { name: true, email: true } },
      campaign: { select: { title: true, slug: true } },
    },
  });
}

export function findConfirmedFundraisingDonationForReceipt(donationId) {
  return prisma.donation.findFirst({
    where: { id: donationId, status: "confirmed" },
    select: {
      id: true,
      amountCents: true,
      chargeAmountCents: true,
      platformFeeCents: true,
      providerFeeCents: true,
      beneficiaryAmountCents: true,
      currency: true,
      paymentProvider: true,
      providerReceipt: true,
      confirmedAt: true,
      receiptEmailedAt: true,
      isAnonymous: true,
      donorEmail: true,
      donor: { select: { name: true, email: true } },
      campaign: { select: { title: true, slug: true } },
    },
  });
}

export function markFundraisingDonationReceiptEmailed(donationId, sentAt = new Date()) {
  return prisma.donation.updateMany({
    where: { id: donationId, status: "confirmed", receiptEmailedAt: null },
    data: { receiptEmailedAt: sentAt },
  });
}