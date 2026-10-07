import { z } from "zod";
import { verifyStkPayment } from "@/lib/mpesaStkQuery";

import { appendFundraisingAuditLog } from "./fundraising.service.js";
import { findDonationByProviderReference, findDonationForMpesaReconciliation, findDonationStatus, touchPendingDonationForMpesaReconciliation } from "./donation.repository.js";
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
