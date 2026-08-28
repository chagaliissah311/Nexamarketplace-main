import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { getPaidOrderDownload } from "@/modules/orders";
import { getPdfResponse } from "@/lib/pdfProxy";

export const dynamic = "force-dynamic";

export async function GET(request, { params }) {
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { orderId } = await params;
    let product;
    try { product = await getPaidOrderDownload(userId, orderId); }
    catch (error) {
      if (error.message === "PAID_ORDER_NOT_FOUND") return NextResponse.json({ error: "Paid order not found" }, { status: 404 });
      if (error.message === "DOWNLOAD_NOT_FOUND") return NextResponse.json({ error: "No downloadable file is attached to this order" }, { status: 404 });
      throw error;
    }

    return getPdfResponse({
      url: product.downloadUrl,
      requestUrl: request.url,
      filename: product.name,
      download: true,
    });
  } catch (error) {
    return NextResponse.json({ error: error.message || "Download failed" }, { status: 500 });
  }
}
