import { NextResponse } from "next/server";
import logger from "@/lib/logger";

const log = logger.child({ route: "/api/debug/mpesa-callback-test" });

/**
 * DEVELOPMENT ONLY: Test endpoint to debug M-Pesa callback format and processing
 * Usage: POST to /api/debug/mpesa-callback-test with a test callback payload
 * Set header: Authorization: Bearer <ADMIN_SECRET>
 */

export async function POST(request) {
  if (process.env.NODE_ENV !== "development") {
    return NextResponse.json({ error: "This endpoint is only available in development" }, { status: 403 });
  }

  const authHeader = request.headers.get("authorization");
  const adminSecret = process.env.ADMIN_SECRET;
  
  if (!adminSecret || authHeader !== `Bearer ${adminSecret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const callbackData = body?.Body?.stkCallback;

    if (!callbackData) {
      return NextResponse.json({ error: "Invalid callback data structure" }, { status: 400 });
    }

    log.info({
      checkpoint: "callback_debug_received",
      callbackData: JSON.stringify(callbackData, null, 2),
    });

    // Extract and analyze callback data
    const items = callbackData.CallbackMetadata?.Item || [];
    const analysis = {
      CheckoutRequestID: callbackData.CheckoutRequestID,
      MerchantRequestID: callbackData.MerchantRequestID,
      ResultCode: callbackData.ResultCode,
      ResultDesc: callbackData.ResultDesc,
      CallbackMetadata: {
        items: items.map((item) => ({
          Name: item.Name,
          Value: typeof item.Value === "string" ? item.Value.slice(-6) : item.Value,
          Type: typeof item.Value,
        })),
      },
      extractedValues: {
        receipt: items.find((i) => i.Name === "MpesaReceiptNumber")?.Value || "NOT FOUND",
        phone: items.find((i) => i.Name === "PhoneNumber")?.Value || "NOT FOUND",
        amount: items.find((i) => i.Name === "Amount")?.Value || "NOT FOUND",
        balance: items.find((i) => i.Name === "Balance")?.Value || "NOT FOUND",
        transactionDate: items.find((i) => i.Name === "TransactionDate")?.Value || "NOT FOUND",
      },
    };

    return NextResponse.json({
      success: true,
      message: "Callback analysis completed",
      analysis,
      fullRawData: callbackData, // Full data for inspection
    });
  } catch (error) {
    log.error({ error: error.message }, "Debug callback test failed");
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
