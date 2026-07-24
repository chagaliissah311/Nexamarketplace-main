import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import prisma from "@/lib/prisma";
import { generateInvoicePDF } from "@/lib/invoiceGenerator";
import { v4 as uuidv4 } from "uuid";
import { captureException, startSpan } from "@/lib/sentry";
import logger from "@/lib/logger";

const log = logger.child({ route: "/api/order/[id]/invoice" });

export const dynamic = "force-dynamic";

export async function GET(request, { params }) {
  const requestId = request.headers.get("x-request-id") || "unknown";

  try {
    const { id } = await params;
    const { userId } = await auth();

    if (!userId) {
      log.warn({ reqId: requestId, event: "unauthorized" }, "Unauthorized invoice access");
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const order = await startSpan(
      "order.findUnique",
      async () =>
        await prisma.order.findUnique({
          where: { id },
          include: {
            user: true,
            store: true,
            orderItems: { include: { product: true } },
          },
        })
    );

    if (!order) {
      log.warn({ reqId: requestId, orderId: id, event: "not_found" }, "Order not found for invoice");
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }

    const currentUser = await prisma.user.findUnique({
      where: { id: userId },
      select: { role: true },
    });

    const isAdmin = currentUser?.role === "ADMIN";
    const isOwner = order.userId === userId;
    const isVendorOfStore = order.store?.userId === userId;

    if (!isOwner && !isAdmin && !isVendorOfStore) {
      log.warn({ reqId: requestId, orderId: id, userId, event: "forbidden" }, "Forbidden invoice access");
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    if (!order.invoiceCode) {
      const year = new Date().getFullYear();
      let invoiceCode;
      let attempts = 0;

      do {
        const random = uuidv4().slice(0, 8).toUpperCase();
        invoiceCode = `INV-${year}-${random}`;
        const codeExists = await prisma.order.findFirst({ where: { invoiceCode } });
        if (!codeExists) break;
        attempts++;
      } while (attempts < 3);

      if (!invoiceCode) {
        invoiceCode = `INV-${year}-${uuidv4().slice(0, 12).toUpperCase()}`;
      }

      const counter = await startSpan(
        "invoice_counter.nextval",
        async () =>
          await prisma.$transaction(
            async (tx) => {
              const next = await tx.$queryRaw`
                INSERT INTO invoice_counters ("id", "last_number", "updated_at")
                VALUES (1, 1, NOW())
                ON CONFLICT ("id") DO UPDATE SET "last_number" = invoice_counters."last_number" + 1, "updated_at" = NOW()
                RETURNING "last_number" AS "invoiceNumber"
              `;
              log.debug({ queryResult: next }, "Invoice counter query result");
              const row = Array.isArray(next) ? next[0] : next;
              const invoiceNumber = row?.invoiceNumber ?? row?.last_number ?? null;
              log.debug({ row, invoiceNumber }, "Extracted invoice number");
              return invoiceNumber;
            }
          )
      );

      if (counter == null) {
        log.error({ reqId: requestId, orderId: id, counter, event: "invoice_counter_failed" }, "Failed to generate invoice number");
        return NextResponse.json({ error: "Failed to generate invoice number" }, { status: 500 });
      }

      await startSpan(
        "order.update_invoice",
        async () =>
          await prisma.order.update({
            where: { id },
            data: {
              invoiceCode,
              invoiceNumber: counter,
              generatedAt: new Date(),
            },
          })
      );

      order.invoiceCode = invoiceCode;
      order.invoiceNumber = counter;
      order.generatedAt = new Date();

      log.info({ reqId: requestId, orderId: id, invoiceCode, invoiceNumber: counter, event: "invoice_generated" });
    }

    const items = order.orderItems.map((item) => ({
      productName: item.product.name,
      quantity: item.quantity,
      price: item.price,
      imageUrl: item.product.images?.[0] || null,
    }));

    const pdfBuffer = await startSpan("invoice.pdf_generate", async () =>
      generateInvoicePDF(order, order.user, items, order.store)
    );

    const filename = `invoice-${order.invoiceCode}.pdf`;
    log.info({ reqId: requestId, orderId: id, invoiceCode: order.invoiceCode, event: "invoice_served" });

    return new NextResponse(pdfBuffer, {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Content-Length": pdfBuffer.byteLength.toString(),
      },
    });
  } catch (error) {
    const requestIdForSentry = request.headers.get("x-request-id") || uuidv4();
    captureException(error, {
      route: "/api/order/[id]/invoice",
      requestId: requestIdForSentry,
    });
    log.error({ reqId: requestId, error: { message: error.message, stack: error.stack }, event: "unhandled_error" }, "Invoice generation error");
    return NextResponse.json({ error: "Failed to generate invoice" }, { status: 500 });
  }
}
