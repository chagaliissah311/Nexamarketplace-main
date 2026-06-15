import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import prisma from "@/lib/prisma";
import { generateInvoicePDF } from "@/lib/invoiceGenerator";
import { v4 as uuidv4 } from "uuid";

export async function GET(request, { params }) {
  try {
    const { id } = await params;
    const { userId } = await auth();

    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const order = await prisma.order.findUnique({
      where: { id },
      include: {
        user: true,
        store: true,
        orderItems: {
          include: {
            product: true,
          },
        },
      },
    });

    if (!order) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }

    const isOwner = order.userId === userId;
    const isAdmin = await prisma.user.findFirst({
      where: { id: userId, role: "ADMIN" },
    });
    const isVendor = await prisma.user.findFirst({
      where: { id: userId, role: "VENDOR" },
    });

    const isVendorOfStore = isVendor
      ? await prisma.store.findFirst({ where: { id: order.storeId, userId } })
      : false;

    if (!isOwner && !isAdmin && !isVendorOfStore) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    if (!order.invoiceCode) {
      const year = new Date().getFullYear();
      let invoiceCode;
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

      const maxInvoice = await prisma.order.findFirst({
        where: { invoiceNumber: { not: null } },
        orderBy: { invoiceNumber: "desc" },
        select: { invoiceNumber: true },
      });

      const invoiceNumber = (maxInvoice?.invoiceNumber ?? 0) + 1;

      await prisma.order.update({
        where: { id },
        data: {
          invoiceCode,
          invoiceNumber,
          generatedAt: new Date(),
        },
      });

      order.invoiceCode = invoiceCode;
      order.invoiceNumber = invoiceNumber;
      order.generatedAt = new Date();
    }

    const items = order.orderItems.map((item) => ({
      productName: item.product.name,
      quantity: item.quantity,
      price: item.price,
      imageUrl: item.product.images?.[0] || null,
    }));

    const pdfBuffer = await generateInvoicePDF(order, order.user, items, order.store);

    const filename = `invoice-${order.invoiceCode}.pdf`;

    return new NextResponse(pdfBuffer, {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Content-Length": pdfBuffer.byteLength,
      },
    });
  } catch (error) {
    console.error("Invoice generation error:", error);
    return NextResponse.json(
      { error: "Failed to generate invoice" },
      { status: 500 }
    );
  }
}
