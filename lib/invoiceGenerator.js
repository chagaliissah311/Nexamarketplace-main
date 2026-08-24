import { jsPDF } from "jspdf";
import QRCode from "qrcode";

const THUMB_W = 28;
const THUMB_H = 20;

const safeText = (val, fallback = "N/A") =>
  typeof val === "string" && val.trim() ? val.trim() : fallback;

async function fetchImageAsBase64(url) {
  if (!url) return null;
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const arrayBuffer = await res.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const base64 = buffer.toString("base64");

    let format = "JPEG";
    if (buffer[0] === 0x89 && buffer[1] === 0x50) format = "PNG";
    else if (buffer[0] === 0x47 && buffer[1] === 0x49) format = "GIF";
    else if (buffer[0] === 0x52 && buffer[1] === 0x49) format = "WEBP";

    return { base64, format };
  } catch {
    return null;
  }
}

export async function generateInvoicePDF(order, buyer, items, store, logoUrl) {
  const doc = new jsPDF({ format: "a4", unit: "mm" });

  const businessName = process.env.NEXT_PUBLIC_BUSINESS_NAME || "NEXA MARKETPLACE";
  const businessAddress =
    (process.env.NEXT_PUBLIC_BUSINESS_ADDRESS || "123 Prime Tower, Upper Hill, Nairobi, Kenya")
      .split(",")
      .map((s) => s.trim())
      .join(", ");
  const verificationBaseUrl = (
    process.env.NEXT_PUBLIC_VERIFICATION_BASE_URL ||
    `${process.env.NEXT_PUBLIC_SITE_URL || process.env.NEXT_PUBLIC_BASE_URL || "https://www.nexaafriqa.com"}/verify`
  ).replace(/\/$/, "");
  const receptionEmail = process.env.NEXT_PUBLIC_RECEPTION_EMAIL || "";
  const supportPhone = process.env.NEXT_PUBLIC_SUPPORT_PHONE || "";
  const termsLine = process.env.NEXT_PUBLIC_RECEIPT_TERMS || "Non-refundable. Scan QR for verification.";

  const receiptCode = safeText(order.invoiceCode, `NX-${Math.random().toString(36).slice(2, 10).toUpperCase()}`);
  const verificationUrl = `${verificationBaseUrl}/${encodeURIComponent(receiptCode)}`;

  const qrDataUrl = await QRCode.toDataURL(verificationUrl, {
    width: 520,
    margin: 1,
    errorCorrectionLevel: "M",
  });

  const [logoImg, ...imageResults] = await Promise.all([
    fetchImageAsBase64(logoUrl),
    ...items.map((item) => fetchImageAsBase64(item.imageUrl)),
  ]);

  if (logoImg) {
    try {
      doc.addImage(logoImg.base64, logoImg.format, 14, 14, 24, 24);
    } catch {
      // silently ignore logo rendering failure
    }
  }

  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.setTextColor(15, 23, 42);
  doc.text(businessName, 50, 22);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(60, 60, 60);
  doc.text(businessAddress, 50, 28.5);

  doc.setFont("times", "normal");
  doc.setFontSize(24);
  doc.setTextColor(40, 40, 40);
  doc.text("RECEIPT", 196, 28, { align: "right" });

  doc.setFontSize(10);
  doc.setTextColor(80, 80, 80);
  doc.text(`Receipt Code: ${receiptCode}`, 196, 35, { align: "right" });
  doc.text(
    `Date: ${order.generatedAt ? new Date(order.generatedAt).toLocaleString("en-GB") : new Date().toLocaleString("en-GB")}`,
    196,
    40,
    { align: "right" }
  );

  let tableY = 52;

  doc.setFillColor(226, 232, 240);
  doc.rect(14, tableY, 182, 10, "F");
  doc.setDrawColor(120, 120, 120);
  doc.setLineWidth(0.2);
  doc.rect(14, tableY, 182, 10, "S");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(30, 30, 30);
  doc.text("Item", 16, tableY + 6.5);
  doc.text("Qty", 112, tableY + 6.5, { align: "center" });
  doc.text("Unit Price", 132, tableY + 6.5, { align: "center" });
  doc.text("Total", 176, tableY + 6.5, { align: "center" });

  tableY += 10;

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const img = imageResults[i];
    const rowHeight = 24;

    doc.setDrawColor(120, 120, 120);
    doc.rect(14, tableY, 182, rowHeight, "S");

    if (img) {
      try {
        doc.addImage(img.base64, img.format, 16, tableY + 4, THUMB_W, THUMB_H);
      } catch {
        doc.rect(16, tableY + 4, THUMB_W, THUMB_H, "S");
      }
    } else {
      doc.rect(16, tableY + 4, THUMB_W, THUMB_H, "S");
    }

    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(20, 20, 20);

    const descText = safeText(item.productName, "Marketplace Purchase");
    const wrapped = doc.splitTextToSize(descText, 62);
    doc.text(wrapped, 46, tableY + 7);

    doc.setFontSize(10);
    doc.text(String(item.quantity ?? 1), 112, tableY + 15, { align: "center" });
    doc.text(
      `KES ${Number(item.price || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}`,
      132,
      tableY + 15,
      { align: "center" }
    );
    doc.text(
      `KES ${Number((item.quantity ?? 1) * (item.price || 0)).toLocaleString(undefined, { minimumFractionDigits: 2 })}`,
      176,
      tableY + 15,
      { align: "center" }
    );

    tableY += rowHeight;
  }

  const grandTotal = Number(order.total || 0);

  tableY += 4;
  doc.setLineWidth(0.4);
  doc.line(130, tableY, 196, tableY);
  tableY += 6;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text("TOTAL PAID:", 150, tableY, { align: "right" });
  doc.text(`KES ${grandTotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}`, 196, tableY, { align: "right" });

  tableY += 10;
  doc.setFillColor(248, 250, 252);
  doc.rect(14, tableY, 90, 46, "F");
  doc.setDrawColor(200, 204, 208);
  doc.setLineWidth(0.2);
  doc.rect(14, tableY, 90, 46, "S");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text("TRANSACTION DETAILS", 18, tableY + 6);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(60, 60, 60);
  const txRows = [
    `Buyer: ${safeText(buyer?.name, "N/A")}`,
    `Vendor: ${safeText(store?.name, businessName)}`,
    `Payment: ${order.paymentMethod || "N/A"}`,
    items[0] ? `Service: ${safeText(items[0].productName, "Purchase")}` : "Service: Purchase",
    `Status: ${order.isPaid ? "Paid" : "Pending"}`,
  ];
  txRows.forEach((line, index) => {
    doc.text(line, 18, tableY + 12 + index * 5);
  });

  const qrX = 112;
  const qrY = tableY + 2;
  const qrSize = 42;
  try {
    doc.addImage(qrDataUrl, "PNG", qrX, qrY, qrSize, qrSize);
  } catch {
    doc.rect(qrX, qrY, qrSize, qrSize, "S");
  }

  doc.setFontSize(8);
  doc.setTextColor(100, 100, 100);
  doc.text("Scan to verify receipt", qrX, qrY + qrSize + 5, { align: "center" });
  doc.text(receiptCode, qrX, qrY + qrSize + 10, { align: "center" });

  tableY += 52;
  doc.setLineWidth(0.2);
  doc.line(14, tableY, 196, tableY);

  tableY += 6;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text("TERMS & CONTACT", 14, tableY);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(80, 80, 80);
  const footerLines = [
    termsLine,
    receptionEmail ? `Email: ${receptionEmail}` : "",
    supportPhone ? `Phone: ${supportPhone}` : "",
    `Verify: ${verificationUrl}`,
  ].filter(Boolean);

  footerLines.forEach((line, index) => {
    doc.text(line, 14, tableY + 5 + index * 5);
  });

  return doc.output("arraybuffer");
}
