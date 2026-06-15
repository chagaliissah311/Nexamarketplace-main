import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { v4 as uuidv4 } from "uuid";

async function processCallback(callbackData) {
  const { ResultCode, ResultDesc, MerchantRequestID, CheckoutRequestID } = callbackData;

  const normalizedCheckoutId = CheckoutRequestID || MerchantRequestID;
  const searchCondition = {
    checkoutRequestId: normalizedCheckoutId,
  };

  const existingPaid = await prisma.order.findFirst({
    where: {
      ...searchCondition,
      isPaid: true,
    },
    select: { id: true },
  });

  if (existingPaid) {
    return { alreadyProcessed: true };
  }

  const items = callbackData.CallbackMetadata?.Item || [];
  const amount = items.find((i) => i.Name === "Amount")?.Value;
  const receipt = items.find((i) => i.Name === "MpesaReceiptNumber")?.Value;
  const phone = items.find((i) => i.Name === "PhoneNumber")?.Value;

  const pendingOrders = await prisma.order.findMany({
    where: searchCondition,
    include: { orderItems: true },
  });

  const updates = [];
  const ticketUpdates = [];
  let invoiceCode = null;
  let invoiceNumber = null;

  for (const order of pendingOrders) {
    if (!invoiceCode) {
      const year = new Date().getFullYear();
      let attempts = 0;
      do {
        const random = uuidv4().slice(0, 8).toUpperCase();
        invoiceCode = `INV-${year}-${random}`;
        const exists = await prisma.order.findFirst({
          where: { invoiceCode },
        });
        if (!exists) break;
        attempts++;
      } while (attempts < 3);

      if (!invoiceCode) {
        invoiceCode = `INV-${year}-${uuidv4().slice(0, 12).toUpperCase()}`;
      }

      invoiceNumber = await prisma.order.count() + 1;
    }

    updates.push(
      prisma.order.update({
        where: { id: order.id },
        data: {
          status: "CONFIRMED",
          isPaid: true,
          paymentMethod: "MPESA",
          mpesaReceipt: receipt ? String(receipt) : undefined,
          mpesaPhone: phone ? String(phone) : undefined,
          invoiceCode,
          invoiceNumber,
          generatedAt: new Date(),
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

  const transactionItems = [...updates, ...ticketUpdates];

  if (transactionItems.length > 0) {
    await prisma.$transaction(transactionItems);
  }

  return { alreadyProcessed: false };
}

export async function POST(request) {
  try {
    const body = await request.json();
    const callbackData = body?.Body?.stkCallback;

    if (!callbackData) {
      return NextResponse.json(
        { ResultCode: 1, ResultDesc: "Invalid callback data" },
        { status: 400 }
      );
    }

    const { ResultCode } = callbackData;

    if (String(ResultCode) === "0") {
      await processCallback(callbackData);
    } else {
      const searchCondition = {
        checkoutRequestId: callbackData.CheckoutRequestID || callbackData.MerchantRequestID,
      };
      await prisma.order.updateMany({
        where: searchCondition,
        data: { status: "CANCELLED" },
      });
    }

    return NextResponse.json({ ResultCode: 0, ResultDesc: "Accepted" });
  } catch (error) {
    console.error("🚨 M-Pesa callback processing error:", error);
    return NextResponse.json({ ResultCode: 1, ResultDesc: "Server Error" }, { status: 500 });
  }
}

export async function PUT(request) {
  try {
    const body = await request.json();
    const callbackData = body?.Body?.stkCallback;

    if (!callbackData) {
      return NextResponse.json(
        { ResultCode: 1, ResultDesc: "Invalid callback data" },
        { status: 400 }
      );
    }

    const { CheckoutRequestID, MerchantRequestID } = callbackData;

    if (!CheckoutRequestID && !MerchantRequestID) {
      return NextResponse.json({ ResultCode: 0, ResultDesc: "Accepted" });
    }

    const searchCondition = {
      checkoutRequestId: CheckoutRequestID || MerchantRequestID,
    };

    const existing = await prisma.order.findFirst({
      where: searchCondition,
      select: { id: true },
    });

    if (!existing) {
      return NextResponse.json({ ResultCode: 0, ResultDesc: "Accepted" });
    }

    const { ResultCode } = callbackData;

    if (String(ResultCode) === "0") {
      await processCallback(callbackData);
    } else {
      await prisma.order.updateMany({
        where: searchCondition,
        data: { status: "CANCELLED" },
      });
    }

    return NextResponse.json({ ResultCode: 0, ResultDesc: "Accepted" });
  } catch (error) {
    console.error("🚨 M-Pesa PUT idempotency handler error:", error);
    return NextResponse.json({ ResultCode: 1, ResultDesc: "Server Error" }, { status: 500 });
  }
}
