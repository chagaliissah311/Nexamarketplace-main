import { z } from "zod";
import { getPesapalAmount, normalizePesapalStatus, PAYMENT_RESULT } from "@/modules/payments";
import { verifyStkPayment } from "@/lib/mpesaStkQuery";
import { getPesapalTransactionStatus } from "@/lib/pesapal";
import { getPayHeroTransactionStatus } from "@/lib/payhero";
import { appendFundraisingAuditLog } from "./fundraising.service.js";
import { findDonationByProviderReference, findDonationForMpesaReconciliation, findDonationForPayHeroReconciliation, findDonationForPesapalReconciliation, findDonationStatus, findPayHeroDonationForCallback, findPesapalDonationForCallback, saveDonationPayHeroCheckout, touchPendingDonationForMpesaReconciliation, touchPendingDonationForPesapalReconciliation } from "./donation.repository.js";
import { transitionDonationStatus } from "./donation.service.js";
import { queueFundraisingDonationReceipt } from "./donation-events.service.js";

async function queueReceiptWhenSettled(result, donationId) {
  if (result.settled) await queueFundraisingDonationReceipt(donationId);
  return result;
}

const mpesaCallbackInput = z.object({
  checkoutRequestId: z.string().trim().min(1),
  resultCode: z.string().regex(/^\d+$/),
  amountKes: z.number().finite().nonnegative().optional(),
  receipt: z.string().trim().min(1).max(128).optional(),
  ipAddress: z.string().trim().max(255).optional(),
});

const pesapalCallbackInput = z.object({
  trackingId: z.string().trim().min(1).optional(),
  merchantReference: z.string().trim().min(1).optional(),
  ipAddress: z.string().trim().max(255).optional(),
}).refine((input) => Boolean(input.trackingId || input.merchantReference), {
  message: "A tracking ID or merchant reference is required",
});

async function auditCallback(donation, action, nextStatus, ipAddress, details = {}) {
  await appendFundraisingAuditLog({
    actorType: "SYSTEM",
    action,
    entity: { type: "DONATION", id: donation.id },
    campaignId: donation.campaignId,
    before: { status: donation.status, amountCents: donation.amountCents.toString() },
    after: { status: nextStatus, ...details },
    ipAddress,
  });
}

async function recordMismatch(donation, action, ipAddress, details) {
  await auditCallback(donation, action, donation.status, ipAddress, details);
  return { handled: true, settled: false, reason: action };
}

async function applyVerifiedStatus(donation, nextStatus, providerReceipt, ipAddress, details = {}) {
  if (donation.status !== "pending") {
    const duplicate = donation.status === nextStatus;
    const action = duplicate ? "DONATION_CALLBACK_DUPLICATE" : "DONATION_CALLBACK_OUT_OF_ORDER";
    await auditCallback(donation, action, donation.status, ipAddress, { ...details, requestedStatus: nextStatus });
    return queueReceiptWhenSettled({ handled: true, settled: duplicate && nextStatus === "confirmed", alreadyProcessed: duplicate, reason: duplicate ? "DUPLICATE" : "OUT_OF_ORDER", donationId: donation.id, campaignId: donation.campaignId }, donation.id);
  }

  try {
    const updated = await transitionDonationStatus({
      donationId: donation.id,
      nextStatus,
      ...(providerReceipt && nextStatus === "confirmed" ? { providerReceipt } : {}),
    });
    await auditCallback(donation, `DONATION_PAYMENT_${nextStatus.toUpperCase()}`, updated.status, ipAddress, details);
    return queueReceiptWhenSettled({ handled: true, settled: nextStatus === "confirmed", status: updated.status, donationId: donation.id, campaignId: donation.campaignId }, donation.id);
  } catch (error) {
    if (!["INVALID_DONATION_STATUS_TRANSITION", "DONATION_STATUS_CHANGED"].includes(error.message)) throw error;
    const latest = await findDonationStatus(donation.id);
    const duplicate = latest?.status === nextStatus;
    const action = duplicate ? "DONATION_CALLBACK_DUPLICATE" : "DONATION_CALLBACK_OUT_OF_ORDER";
    await auditCallback(donation, action, latest?.status || donation.status, ipAddress, { ...details, requestedStatus: nextStatus });
    return queueReceiptWhenSettled({ handled: true, settled: duplicate && nextStatus === "confirmed", alreadyProcessed: duplicate, reason: duplicate ? "DUPLICATE" : "OUT_OF_ORDER", donationId: donation.id, campaignId: donation.campaignId }, donation.id);
  }
}

export async function settleMpesaFundraisingDonation(input) {
  const callback = mpesaCallbackInput.parse(input);
  const donation = await findDonationByProviderReference("mpesa", callback.checkoutRequestId);
  if (!donation) return { handled: false, reason: "DONATION_NOT_FOUND" };

  const verification = await verifyStkPayment(callback.checkoutRequestId);
  const providerResult = verification?.result || {};
  const providerCheckoutId = String(providerResult.CheckoutRequestID || "");
  const providerResultCode = String(providerResult.ResultCode ?? "");
  if (providerCheckoutId !== callback.checkoutRequestId || !providerResultCode) {
    return recordMismatch(donation, "DONATION_CALLBACK_UNVERIFIED", callback.ipAddress, { checkoutIdMatched: providerCheckoutId === callback.checkoutRequestId });
  }

  if (providerResultCode !== callback.resultCode) {
    return recordMismatch(donation, "DONATION_CALLBACK_RESULT_MISMATCH", callback.ipAddress, { resultCodeMatched: false });
  }

  if (providerResultCode !== "0") {
    return applyVerifiedStatus(donation, "failed", undefined, callback.ipAddress, { provider: "mpesa" });
  }

  const expectedChargeCents = donation.chargeAmountCents ?? donation.amountCents;
  const receivedCents = callback.amountKes === undefined ? null : callback.amountKes * 100;
  if (receivedCents === null || !Number.isSafeInteger(receivedCents) || BigInt(receivedCents) !== expectedChargeCents) {
    return recordMismatch(donation, "DONATION_CALLBACK_AMOUNT_MISMATCH", callback.ipAddress, {
      expectedAmountCents: expectedChargeCents.toString(),
      receivedAmountCents: receivedCents,
    });
  }
  if (!verification.verified || !callback.receipt) {
    return recordMismatch(donation, "DONATION_CALLBACK_UNVERIFIED", callback.ipAddress, { providerConfirmed: Boolean(verification.verified), receiptPresent: Boolean(callback.receipt) });
  }

  return applyVerifiedStatus(donation, "confirmed", callback.receipt, callback.ipAddress, { provider: "mpesa" });
}

export async function settleNexaPayFundraisingDonation({ checkoutRequestId, amountKes, receipt, status, ipAddress }) {
  if (typeof checkoutRequestId !== "string" || !checkoutRequestId.trim()) {
    return { handled: false, reason: "PAYMENT_REFERENCE_MISSING" };
  }
  const donation = await findDonationByProviderReference("mpesa", checkoutRequestId);
  if (!donation) return { handled: false, reason: "DONATION_NOT_FOUND" };
  if (String(status || "").toLowerCase() === "failed") {
    return applyVerifiedStatus(donation, "failed", undefined, ipAddress, { provider: "nexapay" });
  }
  const expectedCents = donation.chargeAmountCents ?? donation.amountCents;
  const receivedCents = Number(amountKes) * 100;
  if (!Number.isSafeInteger(receivedCents) || BigInt(receivedCents) !== expectedCents) {
    return recordMismatch(donation, "DONATION_CALLBACK_AMOUNT_MISMATCH", ipAddress, {
      expectedAmountCents: expectedCents.toString(),
      receivedAmountCents: Number.isSafeInteger(receivedCents) ? receivedCents : null,
      provider: "nexapay",
    });
  }
  if (!receipt) {
    return recordMismatch(donation, "DONATION_CALLBACK_UNVERIFIED", ipAddress, {
      provider: "nexapay",
      receiptPresent: false,
    });
  }
  return applyVerifiedStatus(donation, "confirmed", String(receipt), ipAddress, { provider: "nexapay" });
}

export async function settlePesapalFundraisingDonation(input) {
  const callback = pesapalCallbackInput.parse(input);
  const donation = await findPesapalDonationForCallback(callback.trackingId, callback.merchantReference);
  if (!donation) return { handled: false, reason: "DONATION_NOT_FOUND" };
  if (callback.merchantReference && donation.providerMerchantReference !== callback.merchantReference) {
    return recordMismatch(donation, "DONATION_CALLBACK_MERCHANT_REFERENCE_MISMATCH", callback.ipAddress, { merchantReferenceMatched: false });
  }
  if (!callback.trackingId) {
    await auditCallback(donation, "DONATION_CALLBACK_TRACKING_ID_MISSING", donation.status, callback.ipAddress, { provider: "pesapal" });
    return { handled: true, settled: false, status: "pending", reason: "TRACKING_ID_MISSING" };
  }
  if (donation.providerReference && donation.providerReference !== callback.trackingId) {
    return recordMismatch(donation, "DONATION_CALLBACK_REFERENCE_MISMATCH", callback.ipAddress, { trackingIdMatched: false });
  }

  const providerResult = await getPesapalTransactionStatus(callback.trackingId);
  const responseTrackingId = providerResult.order_tracking_id ?? providerResult.orderTrackingId ?? providerResult.OrderTrackingId;
  if (!responseTrackingId || String(responseTrackingId) !== callback.trackingId) {
    return recordMismatch(donation, "DONATION_CALLBACK_REFERENCE_MISMATCH", callback.ipAddress, { providerReferenceMatched: false });
  }
  const responseMerchantReference = providerResult.merchant_reference ?? providerResult.merchantReference ?? providerResult.OrderMerchantReference;
  if (donation.providerMerchantReference && String(responseMerchantReference || "") !== donation.providerMerchantReference) {
    return recordMismatch(donation, "DONATION_CALLBACK_MERCHANT_REFERENCE_MISMATCH", callback.ipAddress, { providerMerchantReferenceMatched: false });
  }

  const providerStatus = normalizePesapalStatus(providerResult);
  if (providerStatus === PAYMENT_RESULT.PENDING) {
    if (donation.status !== "pending") return applyVerifiedStatus(donation, "pending", undefined, callback.ipAddress, { provider: "pesapal" });
    await auditCallback(donation, "DONATION_CALLBACK_PENDING", donation.status, callback.ipAddress, { provider: "pesapal" });
    return { handled: true, settled: false, status: "pending" };
  }
  if (providerStatus === PAYMENT_RESULT.FAILED || providerStatus === PAYMENT_RESULT.INVALID) {
    return applyVerifiedStatus(donation, "failed", undefined, callback.ipAddress, { provider: "pesapal" });
  }
  if (providerStatus !== PAYMENT_RESULT.COMPLETED) {
    return recordMismatch(donation, "DONATION_CALLBACK_UNVERIFIED", callback.ipAddress, { provider: "pesapal" });
  }

  const amountKes = Number(getPesapalAmount(providerResult));
  const receivedCents = Number.isFinite(amountKes) ? amountKes * 100 : null;
  const expectedChargeCents = donation.chargeAmountCents ?? donation.amountCents;
  if (receivedCents === null || !Number.isSafeInteger(receivedCents) || BigInt(receivedCents) !== expectedChargeCents) {
    return recordMismatch(donation, "DONATION_CALLBACK_AMOUNT_MISMATCH", callback.ipAddress, {
      expectedAmountCents: expectedChargeCents.toString(),
      receivedAmountCents: receivedCents,
    });
  }

  const receipt = providerResult.confirmation_code ?? providerResult.confirmationCode ?? providerResult.payment_reference;
  return applyVerifiedStatus(donation, "confirmed", receipt ? String(receipt) : undefined, callback.ipAddress, { provider: "pesapal" });
}

export async function settlePayHeroFundraisingDonation(references) {
  const values = [...new Set((Array.isArray(references) ? references : [references]).filter((value) => typeof value === "string" && value))];
  const donation = await findPayHeroDonationForCallback(values);
  if (!donation) return null;
  if (donation.status !== "pending") {
    const duplicate = donation.status === "confirmed";
    return queueReceiptWhenSettled({ handled: true, settled: duplicate, alreadyProcessed: true, status: donation.status, donationId: donation.id, campaignId: donation.campaignId }, donation.id);
  }

  const lookupReference = donation.providerReference || values.find((value) => value !== donation.providerMerchantReference) || donation.providerMerchantReference;
  if (!lookupReference || !donation.providerMerchantReference) {
    return recordMismatch(donation, "DONATION_CALLBACK_REFERENCE_MISSING", undefined, { provider: "payhero" });
  }
  let payload;
  try { payload = await getPayHeroTransactionStatus(lookupReference); }
  catch (error) {
    if (error.status === 404) return { handled: true, settled: false, status: "pending", donationId: donation.id };
    throw error;
  }
  const result = payload?.response || payload?.data || payload || {};
  const externalReference = result.ExternalReference || result.external_reference;
  const providerReference = result.reference || result.Reference;
  if (externalReference !== donation.providerMerchantReference || (donation.providerReference && providerReference && providerReference !== donation.providerReference)) {
    return recordMismatch(donation, "DONATION_CALLBACK_REFERENCE_MISMATCH", undefined, { provider: "payhero", merchantReferenceMatched: externalReference === donation.providerMerchantReference });
  }
  if (!donation.providerReference && providerReference) await saveDonationPayHeroCheckout(donation.id, donation.providerMerchantReference, String(providerReference));

  const status = String(result.Status || result.status || "").toUpperCase();
  if (["FAILED", "CANCELLED"].includes(status)) return applyVerifiedStatus(donation, "failed", undefined, undefined, { provider: "payhero" });
  if (!["SUCCESS", "SUCCESSFUL", "COMPLETED"].includes(status)) return { handled: true, settled: false, status: "pending", donationId: donation.id };

  const amountKes = Number(result.Amount ?? result.amount);
  const receivedCents = amountKes * 100;
  const expectedChargeCents = donation.chargeAmountCents ?? donation.amountCents;
  if (!Number.isSafeInteger(receivedCents) || BigInt(receivedCents) !== expectedChargeCents) {
    return recordMismatch(donation, "DONATION_CALLBACK_AMOUNT_MISMATCH", undefined, { provider: "payhero", expectedAmountCents: expectedChargeCents.toString(), receivedAmountCents: Number.isSafeInteger(receivedCents) ? receivedCents : null });
  }
  const receipt = result.MpesaReceiptNumber || result.provider_reference || result.ProviderReference;
  return applyVerifiedStatus(donation, "confirmed", receipt ? String(receipt) : undefined, undefined, { provider: "payhero" });
}

export async function reconcileStaleMpesaDonation(donationId) {
  const donation = await findDonationForMpesaReconciliation(donationId);
  if (!donation || donation.status !== "pending" || donation.paymentProvider !== "mpesa") {
    return { reconciled: false, reason: "NOT_PENDING_MPESA_DONATION" };
  }
  if (!donation.providerReference) {
    const touched = await touchPendingDonationForMpesaReconciliation(donation.id);
    if (touched.count !== 1) return { reconciled: false, reason: "STATUS_CHANGED" };
    throw new Error("MPESA_DONATION_CHECKOUT_REFERENCE_MISSING");
  }

  const touched = await touchPendingDonationForMpesaReconciliation(donation.id);
  if (touched.count !== 1) return { reconciled: false, reason: "STATUS_CHANGED" };

  const verification = await verifyStkPayment(donation.providerReference);
  const providerResult = verification?.result || {};
  const providerCheckoutId = String(providerResult.CheckoutRequestID || "");
  const resultCode = String(providerResult.ResultCode ?? "");

  if (providerCheckoutId !== donation.providerReference) {
    await recordMismatch(donation, "DONATION_RECONCILIATION_REFERENCE_MISMATCH", undefined, {
      checkoutIdMatched: false,
    });
    return { reconciled: false, reason: "CHECKOUT_ID_MISMATCH" };
  }

  if (!resultCode) {
    await touchPendingDonationForMpesaReconciliation(donation.id);
    return { reconciled: false, reason: "PROVIDER_STATUS_PENDING" };
  }

  if (resultCode === "0") {
    if (!verification.verified) {
      await touchPendingDonationForMpesaReconciliation(donation.id);
      return { reconciled: false, reason: "PROVIDER_STATUS_UNVERIFIED" };
    }

    const providerAmount = providerResult.Amount ?? providerResult.amount;
    if (providerAmount !== undefined && providerAmount !== null) {
      const receivedCents = Number(providerAmount) * 100;
      const expectedChargeCents = donation.chargeAmountCents ?? donation.amountCents;
      if (!Number.isSafeInteger(receivedCents) || BigInt(receivedCents) !== expectedChargeCents) {
        await recordMismatch(donation, "DONATION_RECONCILIATION_AMOUNT_MISMATCH", undefined, {
          expectedAmountCents: expectedChargeCents.toString(),
          receivedAmountCents: Number.isSafeInteger(receivedCents) ? receivedCents : null,
        });
        return { reconciled: false, reason: "AMOUNT_MISMATCH" };
      }
    }

    const receipt = providerResult.MpesaReceiptNumber ?? providerResult.mpesaReceiptNumber;
    const result = await applyVerifiedStatus(donation, "confirmed", receipt ? String(receipt) : undefined, undefined, {
      provider: "mpesa",
      source: "scheduled_reconciliation",
      providerResultCode: resultCode,
    });
    return { reconciled: result.settled, status: result.status || (result.settled ? "confirmed" : donation.status), reason: result.reason };
  }

  const result = await applyVerifiedStatus(donation, "failed", undefined, undefined, {
    provider: "mpesa",
    source: "scheduled_reconciliation",
    providerResultCode: resultCode,
  });
  return { reconciled: result.status === "failed", status: result.status || "failed", reason: result.reason };
}

export async function reconcileStalePesapalDonation(donationId) {
  const donation = await findDonationForPesapalReconciliation(donationId);
  if (!donation || donation.status !== "pending" || donation.paymentProvider !== "pesapal") {
    return { reconciled: false, reason: "NOT_PENDING_PESAPAL_DONATION" };
  }

  const trackingId = donation.providerReference || null;
  const merchantReference = donation.providerMerchantReference || null;
  if (!trackingId && !merchantReference) {
    const touched = await touchPendingDonationForPesapalReconciliation(donation.id);
    if (touched.count !== 1) return { reconciled: false, reason: "STATUS_CHANGED" };
    throw new Error("PESAPAL_DONATION_CHECKOUT_REFERENCE_MISSING");
  }

  const touched = await touchPendingDonationForPesapalReconciliation(donation.id);
  if (touched.count !== 1) return { reconciled: false, reason: "STATUS_CHANGED" };

  const settled = await settlePesapalFundraisingDonation({
    trackingId: trackingId || undefined,
    merchantReference: merchantReference || undefined,
  });
  return {
    reconciled: settled?.settled ?? false,
    status: donation.status,
    reason: settled?.reason || (settled?.handled ? "HANDLED" : "UNHANDLED"),
  };
}

export async function reconcileStalePayHeroDonation(donationId) {
  const donation = await findDonationForPayHeroReconciliation(donationId);
  if (!donation || donation.status !== "pending" || donation.paymentProvider !== "payhero") {
    return { reconciled: false, reason: "NOT_PENDING_PAYHERO_DONATION" };
  }
  return settlePayHeroFundraisingDonation([donation.providerReference, donation.providerMerchantReference].filter(Boolean));
}
