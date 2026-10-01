// No default: money policy must be explicitly selected by the operator.
export function getFundraisingRefundAmount(donation) {
  const policy = process.env.FUNDRAISING_REFUND_POLICY;
  if (!["full_charge", "donation_only"].includes(policy)) throw new Error("REFUND_POLICY_NOT_CONFIGURED");
  const amount = BigInt(policy === "full_charge" ? donation.chargeAmountCents : donation.amountCents);
  if (amount <= 0n || amount > BigInt(donation.chargeAmountCents)) throw new Error("INVALID_REFUND_AMOUNT");
  // Campaign balances contain net beneficiary proceeds. Fee shortfalls need
  // separate platform funding, never money taken from another beneficiary.
  if (amount > BigInt(donation.beneficiaryAmountCents)
    && process.env.FUNDRAISING_REFUND_FEE_SOURCE !== "platform") throw new Error("REFUND_FEE_FUNDING_NOT_CONFIGURED");
  return amount;
}
