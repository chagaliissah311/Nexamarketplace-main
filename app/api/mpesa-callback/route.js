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

      const pendingOrders = await prisma.order.findMany({
        where: searchCondition,
        include: { orderItems: true }
      });

      const updates = [];
      const ticketUpdates = [];

      for (const order of pendingOrders) {
        if (order.status === "VIEWING_SCHEDULED") {
          updates.push(
            prisma.order.update({
              where: { id: order.id },
              data: {
                status: "CONFIRMED",
                isPaid: true,
                paymentMethod: "MPESA",
                mpesaReceipt: receipt ? String(receipt) : undefined,
                mpesaPhone: phone ? String(phone) : undefined,
              },
            })
          );
        } else {
          updates.push(
            prisma.order.update({
              where: { id: order.id },
              data: {
                status: "CONFIRMED",
                isPaid: true,
                paymentMethod: "MPESA",
                mpesaReceipt: receipt ? String(receipt) : undefined,
                mpesaPhone: phone ? String(phone) : undefined,
              },
            })
          );
          for (const item of order.orderItems) {
            ticketUpdates.push(
              prisma.product.update({
                where: { id: item.productId },
                data: { ticketsSold: { increment: item.quantity } },
              })
            );
          }
        }
      }

      const transactionItems = [...updates, ...ticketUpdates];

      if (transactionItems.length === 0) {
        return NextResponse.json({ ResultCode: 0, ResultDesc: "Accepted" });
      }

      await prisma.$transaction(transactionItems);
    } else {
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