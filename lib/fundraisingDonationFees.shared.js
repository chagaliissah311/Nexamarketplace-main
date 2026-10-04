export function calculateFundraisingDonationFees({ amountCents, paymentProvider, coverFees = false, config }) {
  if (!Number.isSafeInteger(amountCents) || amountCents < 1) throw new Error("INVALID_DONATION_AMOUNT");
  const providerConfig = config?.[paymentProvider];
  if (!providerConfig) throw new Error("INVALID_PAYMENT_PROVIDER");

  const platformFeeCents = Math.round((amountCents * config.platformFeeBps) / 10_000);
  const baseChargeCents = amountCents + (coverFees ? platformFeeCents : 0);
  const providerRateBps = providerConfig.providerFeeBps;
  if (coverFees && providerRateBps >= 10_000) throw new Error("INVALID_PROVIDER_FEE_RATE");

  const providerFeeCents = coverFees
    ? Math.round(((baseChargeCents * providerRateBps) + (providerConfig.providerFixedFeeCents * 10_000)) / (10_000 - providerRateBps))
    : Math.round((amountCents * providerRateBps) / 10_000) + providerConfig.providerFixedFeeCents;
  const chargeAmountCents = amountCents + (coverFees ? platformFeeCents + providerFeeCents : 0);
  const beneficiaryAmountCents = Math.max(0, amountCents - (coverFees ? 0 : platformFeeCents + providerFeeCents));

  if (![platformFeeCents, providerFeeCents, chargeAmountCents, beneficiaryAmountCents].every(Number.isSafeInteger)) {
    throw new Error("INVALID_DONATION_FEE_TOTAL");
  }

  return { amountCents, chargeAmountCents, platformFeeCents, providerFeeCents, beneficiaryAmountCents, coverFees };
}
