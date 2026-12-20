import {
  findConfirmedFundraisingDonationForReceipt,
  findFundraisingDonationReceipt,
  getFundraisingDonorOverview,
  listFundraisingRecurringPlansForDonor,
} from "./donor.repository.js";

function donorTier(lifetimeAmountCents) {
  if (lifetimeAmountCents >= 5_000_000n) return { name: "Patron", nextTier: null, nextTierAmountCents: null };
  if (lifetimeAmountCents >= 500_000n) return { name: "Champion", nextTier: "Patron", nextTierAmountCents: "5000000" };
  return { name: "Supporter", nextTier: "Champion", nextTierAmountCents: "500000" };
}

export async function getFundraisingDonorDashboard(donorId) {
  const [overview, recurringPlans] = await Promise.all([
    getFundraisingDonorOverview(donorId),
    listFundraisingRecurringPlansForDonor(donorId),
  ]);

  return {
    lifetimeAmountCents: overview.lifetimeAmountCents.toString(),
    tier: donorTier(overview.lifetimeAmountCents),
    donations: overview.donations.map((donation) => ({
      id: donation.id,
      amountCents: donation.amountCents.toString(),
      chargeAmountCents: (donation.chargeAmountCents ?? donation.amountCents).toString(),
      paymentProvider: donation.paymentProvider,
      providerReceipt: donation.providerReceipt,
      confirmedAt: donation.confirmedAt?.toISOString() || null,
      campaign: donation.campaign,
    })),
    recurringPlans: recurringPlans.map((plan) => ({
      id: plan.id,
      amountCents: plan.amountCents.toString(),
      status: plan.status,
      frequency: plan.frequency,
      nextChargeAt: plan.nextChargeAt.toISOString(),
      failureCount: plan.failureCount,
      createdAt: plan.createdAt.toISOString(),
      campaign: plan.campaign,
    })),
  };
}

export async function getFundraisingDonationReceipt(donationId, donorId) {
  const donation = await findFundraisingDonationReceipt(donationId, donorId);
  if (!donation) return null;
  return toReceiptData(donation);
}

export async function getConfirmedDonationReceiptForEmail(donationId) {
  const donation = await findConfirmedFundraisingDonationForReceipt(donationId);
  if (!donation) return null;
  return toReceiptData(donation);
}

function toReceiptData(donation) {
  return {
    id: donation.id,
    amountCents: donation.amountCents.toString(),
    chargeAmountCents: (donation.chargeAmountCents ?? donation.amountCents).toString(),
    platformFeeCents: (donation.platformFeeCents ?? 0n).toString(),
    providerFeeCents: (donation.providerFeeCents ?? 0n).toString(),
    beneficiaryAmountCents: (donation.beneficiaryAmountCents ?? donation.amountCents).toString(),
    currency: donation.currency,
    paymentProvider: donation.paymentProvider,
    providerReceipt: donation.providerReceipt,
    confirmedAt: donation.confirmedAt?.toISOString() || null,
    receiptEmailedAt: donation.receiptEmailedAt?.toISOString() || null,
    donorName: donation.isAnonymous ? "Anonymous donor" : donation.donor?.name || "Donor",
    donorEmail: donation.donor?.email || donation.donorEmail || null,
    campaign: donation.campaign,
  };
}