import { NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { invalidateCacheTag } from "@/lib/cache";
import { getPayHeroTransactionStatus } from "@/lib/payhero";
import { settlePayHeroOrders } from "@/modules/payments";
import { handleVotePaymentSuccess } from "@/modules/voting";
import { queueOrderFulfillment } from "@/modules/orders";
import { reconcileServiceBookingPaymentCallback } from "@/modules/service-bookings";
import { settlePayHeroFundraisingDonation, FUNDRAISING_CAMPAIGNS_TAG, fundraisingActivityTag } from "@/modules/fundraising";
import { settlePayHeroContribution } from "@/modules/contributions";
import { reconcilePayHeroStayPayment } from "@/modules/stays/index.js";

function readCallback(payload) {
  const response = payload?.response || payload?.data || payload || {};
  const externalReference = response.ExternalReference || response.external_reference || payload?.external_reference;
  const providerReference = response.reference || response.Reference || payload?.reference;
  return {
    reference: externalReference || providerReference,
    providerReference,
    references: [...new Set([externalReference, providerReference].filter(Boolean))],
    status: String(response.Status || payload?.status || "").toUpperCase(),
    amount: response.Amount ?? response.amount,
    receipt: response.MpesaReceiptNumber || response.provider_reference,
    phone: response.Phone || response.phone_number,
    checkoutRequestId: response.CheckoutRequestID || payload?.CheckoutRequestID,
  };
}

async function handle(request) {
  let payload = {};
  if (request.method === "GET") payload = Object.fromEntries(new URL(request.url).searchParams.entries());
  else payload = await request.json().catch(() => ({}));
  const callback = readCallback(payload);
  if (!callback.reference) return NextResponse.json({ error: "PayHero reference is required" }, { status: 400 });
  const stayResult = await reconcilePayHeroStayPayment(callback.references, { getStatus: getPayHeroTransactionStatus });
  if (stayResult) return NextResponse.json({ received: true, ...stayResult });
  const isServiceBookingPayment = callback.references.some((reference) => reference.startsWith("SBP-"));
  const fundraisingResult = await settlePayHeroFundraisingDonation(callback.references);
  if (fundraisingResult) {
    if (fundraisingResult.settled) {
      revalidateTag(FUNDRAISING_CAMPAIGNS_TAG, { expire: 0 });
      revalidateTag("fundraising:discover", { expire: 0 });
      if (fundraisingResult.campaignId) await invalidateCacheTag(fundraisingActivityTag(fundraisingResult.campaignId));
    }
    return NextResponse.json({ received: true, ...fundraisingResult });
  }
  const contributionResult = await settlePayHeroContribution(callback.references);
  if (contributionResult) return NextResponse.json({ received: true, ...contributionResult });
  const callbackVoteReference = callback.references.find((reference) => reference.startsWith("VOTE-"));
  if (callbackVoteReference) {
    const callbackHasSuccessDetails = ["SUCCESS", "SUCCESSFUL", "COMPLETED"].includes(callback.status)
      && callback.checkoutRequestId && callback.amount != null && callback.receipt && callback.phone;
    let verified = callbackHasSuccessDetails ? callback : null;
    if (!verified) {
      try {
        verified = readCallback(await getPayHeroTransactionStatus(callback.providerReference || callbackVoteReference));
      } catch (error) {
        if (error?.status === 404) return NextResponse.json({ received: true, settled: false, status: "PENDING" });
        throw error;
      }
    }

    const verifiedVoteReference = verified.references.find((reference) => reference.startsWith("VOTE-"));
    if (verifiedVoteReference && verifiedVoteReference !== callbackVoteReference) {
      return NextResponse.json({ received: true, settled: false, reason: "PAYMENT_REFERENCE_MISMATCH" }, { status: 400 });
    }
    if (callback.providerReference && verified.providerReference && verified.providerReference !== callback.providerReference) {
      return NextResponse.json({ received: true, settled: false, reason: "PAYMENT_REFERENCE_MISMATCH" }, { status: 400 });
    }
    if (!["SUCCESS", "SUCCESSFUL", "COMPLETED"].includes(verified.status)) {
      return NextResponse.json({ received: true, settled: false, status: verified.status || "PENDING" });
    }

    // PayHero's status response may omit checkout metadata that it includes in
    // the callback. Only use callback fields after the provider confirms success.
    if (verified.checkoutRequestId && callback.checkoutRequestId && verified.checkoutRequestId !== callback.checkoutRequestId) {
      return NextResponse.json({ received: true, settled: false, reason: "CHECKOUT_REQUEST_MISMATCH" }, { status: 400 });
    }
    const checkoutRequestId = verified.checkoutRequestId || callback.checkoutRequestId;
    const amount = verified.amount ?? callback.amount;
    const receipt = verified.receipt || callback.receipt;
    const phone = verified.phone || callback.phone;
    if (!checkoutRequestId || amount == null || !receipt || !phone) {
      return NextResponse.json({ error: "Verified PayHero vote transaction is missing payment details" }, { status: 400 });
    }

    const result = await handleVotePaymentSuccess({
      checkoutRequestId,
      mpesaReceipt: receipt,
      callbackAmount: amount,
      callbackPhone: phone,
      expectedMerchantReference: verifiedVoteReference || callbackVoteReference,
      gatewayResponse: { provider: "PAYHERO", callback: payload, transaction: verified },
    });
    return NextResponse.json({ received: true, ...result });
  }
  if (callback.references.some((reference) => reference.startsWith("NEXA-"))) {
    const result = await settlePayHeroOrders(callback.references);
    if (result.amountMismatch) return NextResponse.json({ error: "PayHero amount does not match the order" }, { status: 400 });
    if ((result.settled || result.alreadyPaid) && result.orderIds?.length && !result.capacityExceeded) await queueOrderFulfillment(result.orderIds);
    return NextResponse.json({ received: true, ...result });
  }
  const isKnownOtherPayment = callback.references.some((reference) => /^(NEXA-|VOTE-|FUND-)/.test(reference));
  if (isServiceBookingPayment || !isKnownOtherPayment) {
    // Booking payments are verified using the stored provider reference.
    // Never trust callback-supplied status, amount or receipt.
    const bookingResult = await reconcileServiceBookingPaymentCallback(callback.references);
    if (bookingResult) return NextResponse.json({ received: true, ...bookingResult });
    if (isServiceBookingPayment) return NextResponse.json({ received: true, settled: false });
  }
  let status = callback;
  if (![
    "SUCCESS",
    "SUCCESSFUL",
    "COMPLETED",
  ].includes(callback.status)) {
    try {
      status = readCallback(await getPayHeroTransactionStatus(callback.providerReference || callback.reference));
    } catch (error) {
      if (error?.status === 404) {
        return NextResponse.json({ received: true, settled: false, status: "PENDING" });
      }
      throw error;
    }
  }
  if (["FAILED", "CANCELLED"].includes(status.status)) {
    return NextResponse.json({ received: true, settled: false });
  }
  if (status.status !== "SUCCESS" && status.status !== "SUCCESSFUL" && status.status !== "COMPLETED") return NextResponse.json({ received: true, settled: false, status: status.status });
  if (callback.references.some((reference) => reference.startsWith("VOTE-")) || status.references.some((reference) => reference.startsWith("VOTE-"))) {
    if (!status.checkoutRequestId || !status.receipt || !status.phone) return NextResponse.json({ error: "PayHero vote callback is missing payment details" }, { status: 400 });
    const result = await handleVotePaymentSuccess({ checkoutRequestId: status.checkoutRequestId, mpesaReceipt: status.receipt, callbackAmount: status.amount, callbackPhone: status.phone, gatewayResponse: payload });
    return NextResponse.json({ received: true, ...result });
  }
  const result = await settlePayHeroOrders([...new Set([...callback.references, ...status.references])], status.amount, status.receipt, status.phone);
  if (result.amountMismatch) return NextResponse.json({ error: "PayHero amount does not match the order" }, { status: 400 });
  if ((result.settled || result.alreadyPaid) && result.orderIds?.length && !result.capacityExceeded) await queueOrderFulfillment(result.orderIds);
  return NextResponse.json({ received: true, ...result });
}

export async function GET(request) { return handle(request); }
export async function POST(request) { return handle(request); }
