import { createTicketQrCode } from "@/lib/ticketQr";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request, context) {
  const { ticketCode } = await context.params;
  const code = String(ticketCode || "").trim().toUpperCase();
  if (!code || code.length > 128 || !/^[A-Z0-9_-]+$/i.test(code)) {
    return Response.json({ error: "Invalid ticket code" }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }

  try {
    const dataUrl = await createTicketQrCode(code);
    const image = Buffer.from(dataUrl.split(",")[1], "base64");
    return new Response(image, {
      headers: {
        "Content-Type": "image/png",
        "Cache-Control": "public, max-age=86400",
        "Content-Disposition": "inline; filename=ticket-qr.png",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return Response.json({ error: "QR code could not be generated" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
