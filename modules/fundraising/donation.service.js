import { randomUUID } from "node:crypto";
import { z } from "zod";
import { initiateMpesaStkPush, normalizeKenyanMpesaPhone } from "@/lib/mpesaStkPush";
import { getPesapalConfig, normalizePesapalBillingAddress, submitPesapalOrder } from "@/lib/pesapal";
import { initiatePayHeroPayment, validatePayHeroPayment } from "@/lib/payhero";
import { calculateFundraisingDonationFees } from "./donation-fees.shared.js";
import { getFundraisingFeeConfig } from "./donation-fees.service.js";
import { attachDonationToRecurringPlan, findFundraisingRecurringPlanForCharge, findRecurringPlanWithPendingDonation } from "./recurring-donation.repository.js";
import { updateRecurringDonationAfterAttempt } from "./recurring-donation-lifecycle.service.js";
import { createDonationOrGetExisting, findCampaignStatus, findDonationByIdempotencyKey, findDonationStatus, findPendingMpesaDonationsBefore, findPendingPesapalDonationsBefore, findPendingPayHeroDonationsBefore, saveDonationPayHeroCheckout, saveDonationPayHeroMerchantReference, saveDonationPesapalCheckout, saveDonationPesapalMerchantReference, saveDonationProviderReference, updateDonationStatusIfCurrent } from "./donation.repository.js";
import { assertDonationStatusTransition, donationStatusSchema } from "./donation-state.js";
import { encryptRecurringPhone } from "./recurring-donation-crypto.js";

export const MIN_DONATION_AMOUNT_CENTS = 1_000;
export const MAX_DONATION_AMOUNT_CENTS = 1_000_000_000;

export async function listStaleMpesaDonationIds(cutoff, take = 100) {
  const donations = await findPendingMpesaDonationsBefore(cutoff, take);
  return donations.map(({ id }) => id);
}

export async function listStalePesapalDonationIds(cutoff, take = 100) {
  const donations = await findPendingPesapalDonationsBefore(cutoff, take);
  return donations.map(({ id }) => id);
}

export async function listStalePayHeroDonationIds(cutoff, take = 100) {
  const donations = await findPendingPayHeroDonationsBefore(cutoff, take);
  return donations.map(({ id }) => id);
}

const donationTransitionInput = z.object({
  donationId: z.string().trim().min(1),
  nextStatus: donationStatusSchema,
  providerReceipt: z.string().trim().min(1).max(128).optional(),
}).refine((input) => input.providerReceipt === undefined || input.nextStatus === "confirmed", {
  path: ["providerReceipt"],
  message: "Provider receipts may only be saved when confirming a donation",
});

const startDonationFields = z.object({
  donorId: z.string().trim().min(1),
  campaignId: z.string().trim().min(1),
  amountCents: z.number().int().safe().min(MIN_DONATION_AMOUNT_CENTS).max(MAX_DONATION_AMOUNT_CENTS).multipleOf(100),
  idempotencyKey: z.string().trim().min(16).max(120),
  donorName: z.string().trim().max(100).nullable().optional(),
  donorEmail: z.string().trim().email().max(254).nullable().optional(),
  smsConsent: z.boolean().default(false),
  campaignUpdatesConsent: z.boolean().default(false),
  donorMessage: z.string().trim().max(280).nullable().optional(),
  isAnonymous: z.boolean().default(false),
  coverFees: z.boolean().default(false),
  showInLeaderboard: z.boolean().default(false),
  recurringDonationId: z.string().trim().min(1).optional(),
});

const startMpesaDonationInput = startDonationFields.extend({ phone: z.string().trim().min(1) }).strict();
const startPesapalDonationInput = startDonationFields.extend({ phone: z.string().trim().optional().default("") }).strict();

function assertDonationMatchesRequest(donation, input, paymentProvider) {
  if (donation.donorId !== input.donorId || donation.campaignId !== input.campaignId || donation.amountCents !== BigInt(input.amountCents) || donation.paymentProvider !== paymentProvider || (donation.smsConsent ?? false) !== input.smsConsent || (donation.campaignUpdatesConsent ?? false) !== input.campaignUpdatesConsent || (input.recurringDonationId && donation.recurringDonationId !== input.recurringDonationId)) {
    throw new Error("IDEMPOTENCY_KEY_REUSED");
  }
}

function existingDonationResult(donation) {
  return {
    donation,
    checkoutRequestId: donation.paymentProvider === "mpesa" ? donation.providerReference : undefined,
    trackingId: donation.paymentProvider === "pesapal" ? donation.providerReference : undefined,
    providerReference: donation.paymentProvider === "payhero" ? donation.providerReference : undefined,
    redirectUrl: donation.providerCheckoutUrl || undefined,
    reused: true,
  };
}

async function findOrCreateDonation(input, paymentProvider, donorPhone) {
  let donation = await findDonationByIdempotencyKey(input.idempotencyKey);
  if (donation) {
    assertDonationMatchesRequest(donation, input, paymentProvider);
    return donation;
  }

  const campaign = await findCampaignStatus(input.campaignId);
  if (!campaign || campaign.status !== "active") throw new Error("CAMPAIGN_NOT_AVAILABLE");
  let recurringPlan = null;
  if (input.recurringDonationId) {
    recurringPlan = await findFundraisingRecurringPlanForCharge(input.recurringDonationId, input.donorId);
    if (!recurringPlan || recurringPlan.campaignId !== input.campaignId || recurringPlan.amountCents !== BigInt(input.amountCents)) {
      throw new Error("RECURRING_PLAN_NOT_DUE_OR_NOT_ACTIVE");
    }
    if (recurringPlan.nextChargeAt > new Date()) throw new Error("RECURRING_PLAN_NOT_DUE");
  }
  donation = await createDonationOrGetExisting({
    campaignId: input.campaignId,
    donorId: input.donorId,
    amountCents: BigInt(input.amountCents),
    ...(input.recurringDonationId ? { recurringDonationId: input.recurringDonationId } : {}),
    ...Object.fromEntries(Object.entries(calculateFundraisingDonationFees({
      amountCents: input.amountCents,
      paymentProvider,
      coverFees: input.coverFees,
      config: getFundraisingFeeConfig(),
    })).map(([key, value]) => [key, key.endsWith("Cents") ? BigInt(value) : value])),
    currency: "KES",
    status: "initiated",
    paymentProvider,
    idempotencyKey: input.idempotencyKey,
    donorName: input.donorName || null,
    donorEmail: input.donorEmail || null,
    donorPhoneEncrypted: input.smsConsent && donorPhone ? encryptRecurringPhone(donorPhone) : null,
    smsConsent: input.smsConsent,
    campaignUpdatesConsent: input.campaignUpdatesConsent,
    smsConfirmationSentAt: null,
    donorMessage: input.donorMessage || null,
    isAnonymous: input.isAnonymous,
    coverFees: input.coverFees,
    showInLeaderboard: input.showInLeaderboard && !input.isAnonymous,
  });
  assertDonationMatchesRequest(donation, input, paymentProvider);
  if (input.recurringDonationId && donation.status === "initiated") {
    const attached = await attachDonationToRecurringPlan(input.recurringDonationId, input.donorId, donation.id);
    if (attached.count !== 1) {
      const current = await findRecurringPlanWithPendingDonation(input.recurringDonationId, input.donorId);
      if (current?.pendingDonationId !== donation.id || current.status !== "active") throw new Error("RECURRING_PLAN_ALREADY_HAS_PENDING_DONATION");
    }
  }
  return donation;
}

export async function transitionDonationStatus(input) {
  const { donationId, nextStatus, providerReceipt } = donationTransitionInput.parse(input);
  const donation = await findDonationStatus(donationId);
  if (!donation) throw new Error("DONATION_NOT_FOUND");

  assertDonationStatusTransition(donation.status, nextStatus);
  const updatedDonation = await updateDonationStatusIfCurrent(donationId, donation.status, nextStatus, providerReceipt);
  if (!updatedDonation) throw new Error("DONATION_STATUS_CHANGED");
  if (updatedDonation.recurringDonationId && ["confirmed", "failed"].includes(nextStatus)) {
    await updateRecurringDonationAfterAttempt(updatedDonation.recurringDonationId, updatedDonation.id, nextStatus);
  }
  return updatedDonation;
}

export async function startMpesaDonation(input, origin) {
  const parsed = startMpesaDonationInput.parse(input);
  const phone = normalizeKenyanMpesaPhone(parsed.phone);
  if (parsed.smsConsent && !phone) throw new Error("SMS_PHONE_REQUIRED");
  let donation = await findOrCreateDonation(parsed, "mpesa", phone);
  if (donation.status !== "initiated") return existingDonationResult(donation);

  const campaign = await findCampaignStatus(parsed.campaignId);
  if (!campaign || campaign.status !== "active") throw new Error("CAMPAIGN_NOT_AVAILABLE");

  try {
    donation = await transitionDonationStatus({ donationId: donation.id, nextStatus: "pending" });
  } catch (error) {
    if (!["DONATION_STATUS_CHANGED", "INVALID_DONATION_STATUS_TRANSITION"].includes(error.message)) throw error;
    const currentDonation = await findDonationByIdempotencyKey(parsed.idempotencyKey);
    if (currentDonation && currentDonation.status !== "initiated") return existingDonationResult(currentDonation);
    throw error;
  }

  try {
    const providerResult = await initiateMpesaStkPush({
      amountKes: Number(donation.chargeAmountCents ?? donation.amountCents ?? parsed.amountCents) / 100,
      phone,
      accountReference: `FUND${donation.id.slice(-8).toUpperCase()}`,
      transactionDesc: "Fundraising donation",
      callbackUrl: process.env.FUNDRAISING_MPESA_CALLBACK_URL?.trim() || `${origin}/api/fundraising/donations/mpesa-callback`,
    });
    const savedDonation = await saveDonationProviderReference(donation.id, "mpesa", providerResult.checkoutRequestId);
    if (!savedDonation) throw new Error("DONATION_PAYMENT_REFERENCE_NOT_SAVED");
    return { donation: savedDonation, checkoutRequestId: providerResult.checkoutRequestId, reused: false };
  } catch (error) {
    if (error.paymentRejected) {
      await transitionDonationStatus({ donationId: donation.id, nextStatus: "failed" });
    }
    error.donationId = donation.id;
    throw error;
  }
}

export async function startPesapalDonation(input, origin) {
  const parsed = startPesapalDonationInput.parse(input);
  if (parsed.recurringDonationId) throw new Error("RECURRING_DONATIONS_REQUIRE_MPESA_APPROVAL");
  const phone = parsed.phone ? normalizeKenyanMpesaPhone(parsed.phone) : "";
  if (parsed.smsConsent && !phone) throw new Error("SMS_PHONE_REQUIRED");
  const billingAddress = normalizePesapalBillingAddress({ email: parsed.donorEmail, phone });
  let donation = await findOrCreateDonation(parsed, "pesapal", phone || null);
  if (donation.status !== "initiated") return existingDonationResult(donation);

  const campaign = await findCampaignStatus(parsed.campaignId);
  if (!campaign || campaign.status !== "active") throw new Error("CAMPAIGN_NOT_AVAILABLE");
  const { ipnId } = getPesapalConfig();

  try {
    donation = await transitionDonationStatus({ donationId: donation.id, nextStatus: "pending" });
  } catch (error) {
    if (!["DONATION_STATUS_CHANGED", "INVALID_DONATION_STATUS_TRANSITION"].includes(error.message)) throw error;
    const currentDonation = await findDonationByIdempotencyKey(parsed.idempotencyKey);
    if (currentDonation && currentDonation.status !== "initiated") return existingDonationResult(currentDonation);
    throw error;
  }

  const merchantReference = `FUND-${donation.id}-${randomUUID()}`;
  const reservedDonation = await saveDonationPesapalMerchantReference(donation.id, merchantReference);
  if (!reservedDonation) {
    const currentDonation = await findDonationByIdempotencyKey(parsed.idempotencyKey);
    if (currentDonation && currentDonation.status !== "initiated") return existingDonationResult(currentDonation);
    throw new Error("DONATION_PAYMENT_REFERENCE_NOT_SAVED");
  }

  const originUrl = new URL(origin).origin;
  let result;
  try {
    result = await submitPesapalOrder({
      id: merchantReference,
      currency: "KES",
      amount: Number(donation.chargeAmountCents ?? donation.amountCents ?? parsed.amountCents) / 100,
      description: `Fundraising donation ${donation.id}`,
      callback_url: `${originUrl}/api/fundraising/donations/pesapal-callback?donationId=${encodeURIComponent(donation.id)}`,
      cancellation_url: process.env.PESAPAL_CANCEL_URL?.trim() || `${originUrl}/?fundraising=cancelled`,
      notification_id: ipnId,
      billing_address: billingAddress,
    });
  } catch (error) {
    error.donationId = donation.id;
    throw error;
  }
  if (!result.order_tracking_id || !result.redirect_url) {
    throw new Error("Pesapal did not return a payment redirect URL");
  }

  const savedDonation = await saveDonationPesapalCheckout(
    donation.id,
    merchantReference,
    String(result.order_tracking_id),
    String(result.redirect_url),
  );
  if (!savedDonation) throw new Error("DONATION_PAYMENT_REFERENCE_NOT_SAVED");
  return {
    donation: savedDonation,
    trackingId: String(result.order_tracking_id),
    redirectUrl: String(result.redirect_url),
    reused: false,
  };
}

export async function startPayHeroDonation(input, origin) {
  const parsed = startMpesaDonationInput.parse(input);
  if (parsed.recurringDonationId) throw new Error("RECURRING_DONATIONS_REQUIRE_MPESA_APPROVAL");
  const { normalizedPhone } = validatePayHeroPayment({ amount: parsed.amountCents / 100, phone: parsed.phone });
  let donation = await findOrCreateDonation(parsed, "payhero", normalizedPhone);
  if (donation.status !== "initiated") return existingDonationResult(donation);

  const campaign = await findCampaignStatus(parsed.campaignId);
  if (!campaign || campaign.status !== "active") throw new Error("CAMPAIGN_NOT_AVAILABLE");
  try {
    donation = await transitionDonationStatus({ donationId: donation.id, nextStatus: "pending" });
  } catch (error) {
    if (!["DONATION_STATUS_CHANGED", "INVALID_DONATION_STATUS_TRANSITION"].includes(error.message)) throw error;
    const currentDonation = await findDonationByIdempotencyKey(parsed.idempotencyKey);
    if (currentDonation && currentDonation.status !== "initiated") return existingDonationResult(currentDonation);
    throw error;
  }

  const merchantReference = `FUND-${donation.id}-${randomUUID()}`;
  if (!await saveDonationPayHeroMerchantReference(donation.id, merchantReference)) throw new Error("DONATION_PAYMENT_REFERENCE_NOT_SAVED");
  try {
    const callbackUrl = process.env.PAYHERO_CALLBACK_URL?.trim() || `${new URL(origin).origin}/api/payhero/callback`;
    const provider = await initiatePayHeroPayment({
      amount: Number(donation.chargeAmountCents ?? donation.amountCents) / 100,
      phone: normalizedPhone,
      reference: merchantReference,
      callbackUrl,
      customerName: parsed.donorName || undefined,
    });
    const savedDonation = await saveDonationPayHeroCheckout(donation.id, merchantReference, provider.reference);
    if (!savedDonation) throw new Error("DONATION_PAYMENT_REFERENCE_NOT_SAVED");
    return { donation: savedDonation, providerReference: provider.reference, reused: false };
  } catch (error) {
    if (error.paymentRejected) await transitionDonationStatus({ donationId: donation.id, nextStatus: "failed" });
    error.donationId = donation.id;
    throw error;
  }
}

