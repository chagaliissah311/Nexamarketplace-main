import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { getInvoiceOrder } from "@/modules/orders";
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

    let order;
    try { order = await startSpan("order.invoice.get", () => getInvoiceOrder(userId, id)); }
    catch (error) {
      if (error.message === "ORDER_NOT_FOUND") return NextResponse.json({ error: "Order not found" }, { status: 404 });
      if (error.message === "ORDER_FORBIDDEN") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      if (error.message === "INVOICE_COUNTER_FAILED") return NextResponse.json({ error: "Failed to generate invoice number" }, { status: 500 });
      throw error;
    }

    const items = order.orderItems.map((item) => ({
      productName: item.product.name,
      quantity: item.quantity,
      price: item.price,
      imageUrl: item.product.images?.[0] || null,
    }));

    const pdfBuffer = await startSpan("invoice.pdf_generate", async () =>
      generateInvoicePDF(order, order.user || {
        name: order.guestCheckout?.name || "Guest buyer",
        email: order.guestCheckout?.email || "",
      }, items, order.store)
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
