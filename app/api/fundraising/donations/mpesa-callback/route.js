import { NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { invalidateCacheTag } from "@/lib/cache";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { extractClientIp, isMpesaIpAllowed, validateCallbackTimestamp, verifyMpesaToken } from "@/lib/mpesaSecurity";
import { validateJsonRequest } from "@/lib/requestValidation";
import { settleMpesaFundraisingDonation, FUNDRAISING_CAMPAIGNS_TAG, fundraisingActivityTag } from "@/modules/fundraising";
import logger from "@/lib/logger";

export const dynamic = "force-dynamic";
const log = logger.child({ route: "/api/fundraising/donations/mpesa-callback" });

export async function POST(request) {
  const ipAddress = extractClientIp(request);
  try {
    const rateLimit = await checkRateLimit(`fundraising-mpesa-callback:${ipAddress}`, 1_000, 60_000, { failClosed: true });
    if (!rateLimit.allowed) return NextResponse.json({ ResultCode: 1, ResultDesc: "Callback service unavailable or rate-limited" }, { status: rateLimit.status || 429 });

    const rawBody = await request.text();
    if (rawBody.length > 64 * 1024) return NextResponse.json({ ResultCode: 1, ResultDesc: "Request body too large" }, { status: 413 });
    const validation = validateJsonRequest(request, { maxBodyBytes: 64 * 1024 });
    if (!validation.ok) return NextResponse.json({ ResultCode: 1, ResultDesc: validation.error }, { status: validation.status });

    let body;
    try { body = JSON.parse(rawBody); }
    catch { return NextResponse.json({ ResultCode: 1, ResultDesc: "Malformed JSON" }, { status: 400 }); }

    const callback = body?.Body?.stkCallback;
    if (!callback?.CheckoutRequestID || callback.ResultCode === undefined || callback.ResultCode === null) {
      return NextResponse.json({ ResultCode: 1, ResultDesc: "Invalid callback data" }, { status: 400 });
    }
    const timestampCheck = validateCallbackTimestamp(callback);
    if (!timestampCheck.valid) return NextResponse.json({ ResultCode: 1, ResultDesc: "Invalid callback timestamp" }, { status: 400 });
    const callbackSecret = process.env.MPESA_CALLBACK_SECRET?.trim() || "";
    const allowlist = process.env.MPESA_IP_ALLOWLIST?.trim() || "";
    if (process.env.NODE_ENV === "production" && (!callbackSecret || !allowlist)) {
      return NextResponse.json({ ResultCode: 1, ResultDesc: "Callback security is not configured" }, { status: 503 });
    }
    if (!isMpesaIpAllowed(ipAddress)) return NextResponse.json({ ResultCode: 1, ResultDesc: "IP not allowed" }, { status: 403 });

    const signature = request.headers.get("x-mpesa-signature");
    if ((callbackSecret && !signature) || (signature && (!callbackSecret || !verifyMpesaToken(rawBody, signature, callbackSecret)))) {
      return NextResponse.json({ ResultCode: 1, ResultDesc: "Invalid signature" }, { status: 401 });
    }

    const items = callback.CallbackMetadata?.Item || [];
    const amount = items.find((item) => item.Name === "Amount")?.Value;
    const receipt = items.find((item) => item.Name === "MpesaReceiptNumber")?.Value;
    const result = await settleMpesaFundraisingDonation({
      checkoutRequestId: String(callback.CheckoutRequestID),
      resultCode: String(callback.ResultCode),
      ...(amount === undefined ? {} : { amountKes: Number(amount) }),
      ...(receipt ? { receipt: String(receipt) } : {}),
      ipAddress,
    });
    if (result.settled) {
      revalidateTag(FUNDRAISING_CAMPAIGNS_TAG, "max");
      if (result.campaignId) await invalidateCacheTag(fundraisingActivityTag(result.campaignId));
    }

    log.info({ checkoutRequestId: callback.CheckoutRequestID, result }, "Fundraising M-Pesa callback processed");
    return NextResponse.json({ ResultCode: 0, ResultDesc: "Accepted" });
  } catch (error) {
    log.error({ errorCode: error?.code || (error?.name === "ZodError" ? "INVALID_CALLBACK" : "CALLBACK_PROCESSING_FAILED"), ipAddress }, "Fundraising M-Pesa callback failed");
    return NextResponse.json({ ResultCode: 1, ResultDesc: "Callback could not be verified" }, { status: 503 });
  }
}