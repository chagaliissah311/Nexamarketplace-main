import { jsPDF } from "jspdf";
import { markFundraisingDonationReceiptEmailed } from "./donor.repository.js";
import { getConfirmedDonationReceiptForEmail } from "./donor.service.js";

function money(cents) {
  return `KES ${(Number(cents || 0) / 100).toLocaleString("en-KE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function generateFundraisingDonationReceiptPdf(receipt) {
  const doc = new jsPDF({ format: "a4", unit: "mm" });
  doc.setFont("helvetica", "bold");
  doc.setFontSize(21);
  doc.setTextColor(15, 67, 53);
  doc.text("NexaAfriqa Fundraising", 18, 22);

  doc.setFontSize(16);
  doc.setTextColor(31, 41, 55);
  doc.text("Donation receipt", 18, 40);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(75, 85, 99);
  doc.text(`Receipt ID: ${receipt.id}`, 18, 49);
  doc.text(`Date: ${receipt.confirmedAt ? new Date(receipt.confirmedAt).toLocaleString("en-KE", { dateStyle: "medium", timeStyle: "short" }) : "Confirmed"}`, 18, 56);
  doc.text(`Payment method: ${receipt.paymentProvider === "mpesa" ? "M-Pesa" : receipt.paymentProvider === "payhero" ? "PayHero" : "Pesapal"}`, 18, 63);
  if (receipt.providerReceipt) doc.text(`Provider reference: ${String(receipt.providerReceipt).slice(0, 64)}`, 18, 70);

  doc.setDrawColor(203, 213, 225);
  doc.line(18, 78, 192, 78);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.setTextColor(31, 41, 55);
  doc.text(receipt.campaign?.title || "Community campaign", 18, 90, { maxWidth: 174 });

  const rows = [
    ["Donation to campaign", money(receipt.amountCents)],
    ["Platform fee", money(receipt.platformFeeCents)],
    ["Payment provider fee", money(receipt.providerFeeCents)],
    ["Beneficiary receives", money(receipt.beneficiaryAmountCents)],
    ["Total charged", money(receipt.chargeAmountCents)],
  ];
  let y = 108;
  for (const [label, value] of rows) {
    doc.setFont("helvetica", label === "Total charged" ? "bold" : "normal");
    doc.setFontSize(11);
    doc.setTextColor(55, 65, 81);
    doc.text(label, 18, y);
    doc.text(value, 192, y, { align: "right" });
    y += 11;
  }

  doc.setDrawColor(203, 213, 225);
  doc.line(18, y, 192, y);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  doc.text(`Issued to: ${receipt.donorName || "Donor"}`, 18, y + 12);
  doc.text("This receipt confirms a payment verified by the payment provider.", 18, y + 19, { maxWidth: 174 });
  doc.text("Thank you for supporting your community.", 18, y + 29);

  return Buffer.from(doc.output("arraybuffer"));
}

function escapeHtml(value) {
  return String(value || "").replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]);
}

export async function emailFundraisingDonationReceipt(donationId) {
  const receipt = await getConfirmedDonationReceiptForEmail(donationId);
  if (!receipt) return { sent: false, reason: "DONATION_NOT_CONFIRMED" };
  if (receipt.receiptEmailedAt) return { sent: false, alreadySent: true };
  if (!receipt.donorEmail) return { sent: false, reason: "DONOR_EMAIL_MISSING" };

  const pdf = generateFundraisingDonationReceiptPdf(receipt);
  if (process.env.NODE_ENV === "test") return { sent: true, provider: "stub", pdfBytes: pdf.byteLength };
  if (!process.env.RESEND_API_KEY) throw new Error("RESEND_API_KEY is required to email fundraising receipts");

  const donorName = escapeHtml(receipt.donorName);
  const campaignTitle = escapeHtml(receipt.campaign?.title || "your campaign");
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: process.env.DONATION_RECEIPT_EMAIL_FROM || process.env.TICKET_EMAIL_FROM || "NexaAfriqa <receipts@nexaafriqa.com>",
      to: [receipt.donorEmail],
      subject: `Your donation receipt for ${receipt.campaign?.title || "NexaAfriqa Fundraising"}`,
      html: `<p>Hi ${donorName},</p><p>Thank you for supporting <strong>${campaignTitle}</strong>. Your donation was verified by the payment provider. Your PDF receipt is attached.</p><p>Donation: ${money(receipt.amountCents)}<br />Beneficiary receives: ${money(receipt.beneficiaryAmountCents)}</p><p>NexaAfriqa Fundraising</p>`,
      attachments: [{ filename: `donation-receipt-${receipt.id}.pdf`, content: pdf.toString("base64") }],
    }),
    signal: AbortSignal.timeout(10_000),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(`Fundraising receipt email failed: ${result.message || response.status}`);

  await markFundraisingDonationReceiptEmailed(donationId);
  return { sent: true, messageId: result.id };
}
