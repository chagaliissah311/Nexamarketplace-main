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

    // Build unique request tracking fingerprint query match parameters
    const searchCondition = {
      checkoutRequestId: CheckoutRequestID || MerchantRequestID
    };

    if (ResultCode === 0) {
      const items = callbackData.CallbackMetadata?.Item || [];
      const amount = items.find(i => i.Name === "Amount")?.Value;
      const receipt = items.find(i => i.Name === "MpesaReceiptNumber")?.Value;
      const phone = items.find(i => i.Name === "PhoneNumber")?.Value;

      // 1. Fetch matching pending orders to find their items before updating
      const pendingOrders = await prisma.order.findMany({
        where: searchCondition,
        include: { orderItems: true }
      });

      // 2. Prepare atomic database increment operations for ordered products
      const ticketUpdates = [];
      for (const order of pendingOrders) {
        for (const item of order.orderItems) {
          ticketUpdates.push(
            prisma.product.update({
              where: { id: item.productId },
              data: { ticketsSold: { increment: item.quantity } }
            })
          );
        }
      }

      // 3. Commit the transaction payment confirmations and counter updates in an atomic pipeline
      await prisma.$transaction([
        prisma.order.updateMany({
          where: searchCondition,
          data: {
            status: "CONFIRMED",
            isPaid: true,
            paymentMethod: "MPESA", // ✅ Fixed: Custom designated payment provider mapping
            mpesaReceipt: receipt ? String(receipt) : undefined,
            mpesaPhone: phone ? String(phone) : undefined
          },
        }),
        ...ticketUpdates // ✅ Fixed: Tickets sold increment tracking counters update
      ]);

    } else {
      // Payment transaction dropped, failed, or was explicitly cancelled by the client device
      await prisma.order.updateMany({
        where: searchCondition,
        data: { status: "CANCELLED" },
      });
    }

    return NextResponse.json({ ResultCode: 0, ResultDesc: "Accepted" });
  } catch (error) {
    console.error("Mpesa callback handling execution crash:", error);
    return NextResponse.json({ ResultCode: 1, ResultDesc: "Internal Error" }, { status: 500 });
  }
}