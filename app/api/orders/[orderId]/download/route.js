import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import prisma from "@/lib/prisma";
import { getPdfResponse } from "@/lib/pdfProxy";

export const dynamic = "force-dynamic";

export async function GET(request, { params }) {
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { orderId } = await params;
    const order = await prisma.order.findFirst({
      where: { id: orderId, userId, isPaid: true },
      select: {
        id: true,
        orderItems: {
          select: {
            product: { select: { name: true, type: true, downloadUrl: true } },
          },
        },
      },
    });

    if (!order) return NextResponse.json({ error: "Paid order not found" }, { status: 404 });

    const item = order.orderItems.find(({ product }) => product?.downloadUrl && product.type === "DIGITAL_DOWNLOAD")
      || order.orderItems.find(({ product }) => product?.downloadUrl);
    if (!item?.product?.downloadUrl) {
      return NextResponse.json({ error: "No downloadable file is attached to this order" }, { status: 404 });
    }

    return getPdfResponse({
      url: item.product.downloadUrl,
      requestUrl: request.url,
      filename: item.product.name,
      download: true,
    });
  } catch (error) {
    return NextResponse.json({ error: error.message || "Download failed" }, { status: 500 });
  }
}
