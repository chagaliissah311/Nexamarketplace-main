import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";

export async function POST(request) {
  try {
    const body = await request.json();
    const callbackData = body?.Body?.stkCallback;

    if (!callbackData) {
      return NextResponse.json({ ResultCode: 1, ResultDesc: "Invalid callback data" }, { status: 400 });
    }

    const { ResultCode, ResultDesc, MerchantRequestID, CheckoutRequestID } = callbackData;

    if (ResultCode === 0) {
      const items = callbackData.CallbackMetadata?.Item || [];
      const amount = items.find(i => i.Name === "Amount")?.Value;
      const receipt = items.find(i => i.Name === "MpesaReceiptNumber")?.Value;
      const phone = items.find(i => i.Name === "PhoneNumber")?.Value;

      const order = await prisma.order.updateMany({
        where: {
          checkoutRequestId: CheckoutRequestID || MerchantRequestID
        },
        data: {
          status: "CONFIRMED",
          isPaid: true,
          paymentMethod: "CREDIT_CARD",
          mpesaReceipt: receipt,
          mpesaPhone: phone
        },
      });
    } else {
      await prisma.order.updateMany({
        where: {
          checkoutRequestId: CheckoutRequestID || MerchantRequestID
        },
        data: { status: "CANCELLED" },
      });
    }

    return NextResponse.json({ ResultCode: 0, ResultDesc: "Accepted" });
  } catch {
    return NextResponse.json({ ResultCode: 1, ResultDesc: "Internal Error" }, { status: 500 });
  }
}
