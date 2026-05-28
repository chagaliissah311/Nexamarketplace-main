import { NextResponse } from "next/server";

export async function POST(request) {
  try {
    const body = await request.json();
    const callbackData = body?.Body?.stkCallback;

    if (!callbackData) {
      console.warn("⚠️ No stkCallback data received:", body);
      return NextResponse.json({ ResultCode: 0, ResultDesc: "Accepted" });
    }

    const { ResultCode, ResultDesc, MerchantRequestID } = callbackData;
    console.log(`--- CALLBACK RECEIVED ---`);
    console.log(`MerchantRequestID: ${MerchantRequestID}`);
    console.log(`Result: ${ResultDesc} (Code: ${ResultCode})`);

    if (ResultCode === 0) {
      const items = callbackData.CallbackMetadata?.Item || [];
      const amount = items.find(i => i.Name === "Amount")?.Value;
      const receipt = items.find(i => i.Name === "MpesaReceiptNumber")?.Value;
      const phone = items.find(i => i.Name === "PhoneNumber")?.Value;

      console.log(`💰 Payment Success: KES ${amount}, Receipt: ${receipt}, Phone: ${phone}`);

      // Example DB update (Prisma)
      // await prisma.order.updateMany({
      //   where: { mpesaTrackingId: MerchantRequestID },
      //   data: { status: "PAID", receipt },
      // });
    } else {
      console.warn(`❌ Transaction failed/cancelled: ${ResultDesc}`);
      // Optionally update DB with failure status
    }

    return NextResponse.json({ ResultCode: 0, ResultDesc: "Accepted" });
  } catch (error) {
    console.error("Callback crash:", error);
    return NextResponse.json({ ResultCode: 1, ResultDesc: "Internal Error" }, { status: 500 });
  }
}
