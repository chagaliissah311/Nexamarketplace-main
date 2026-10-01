import { findDonationStatusForDonor } from "./donation.repository.js";

export async function getFundraisingDonationStatusForDonor(donationId, donorId) {
  const donation = await findDonationStatusForDonor(donationId, donorId);
  if (!donation) return null;

  return {
    id: donation.id,
    status: donation.status,
    paymentProvider: donation.paymentProvider,
    amountCents: donation.amountCents.toString(),
    chargeAmountCents: (donation.chargeAmountCents ?? donation.amountCents).toString(),
    confirmedAt: donation.confirmedAt?.toISOString() || null,
    campaign: donation.campaign,
  };
}