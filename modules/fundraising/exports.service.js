import { jsPDF } from "jspdf";
import prisma from "@/lib/prisma";

const MAX_ROWS = 5000;

const exports = {
  donations: {
    columns: ["Donation ID", "Campaign", "Donor", "Status", "Payment provider", "Gift KES", "Platform fee KES", "Provider fee KES", "Beneficiary KES", "Confirmed at"],
    rows: async () => {
      const donations = await prisma.donation.findMany({ orderBy: { createdAt: "desc" }, take: MAX_ROWS, select: {
        id: true, status: true, paymentProvider: true, amountCents: true, platformFeeCents: true, providerFeeCents: true,
        beneficiaryAmountCents: true, confirmedAt: true, donorName: true, isAnonymous: true, campaign: { select: { title: true } },
      } });
      return donations.map((row) => [row.id, row.campaign.title, row.isAnonymous ? "Anonymous" : row.donorName || "Supporter", row.status,
        row.paymentProvider, toKes(row.amountCents), toKes(row.platformFeeCents), toKes(row.providerFeeCents), toKes(row.beneficiaryAmountCents), row.confirmedAt?.toISOString() || ""]);
    },
  },
  payouts: {
    columns: ["Payout ID", "Campaign", "Status", "Payment provider", "Amount KES", "Provider reference", "Created at", "Completed at"],
    rows: async () => {
      const payouts = await prisma.payout.findMany({ orderBy: { createdAt: "desc" }, take: MAX_ROWS, select: {
        id: true, status: true, paymentProvider: true, amountCents: true, providerReference: true, createdAt: true, completedAt: true,
        campaign: { select: { title: true } },
      } });
      return payouts.map((row) => [row.id, row.campaign.title, row.status, row.paymentProvider, toKes(row.amountCents), row.providerReference || "", row.createdAt.toISOString(), row.completedAt?.toISOString() || ""]);
    },
  },
  campaigns: {
    columns: ["Campaign ID", "Title", "Slug", "Status", "Goal KES", "Confirmed gifts KES", "Platform fees KES", "Provider fees KES", "Beneficiary KES", "Confirmed donations"],
    rows: async () => {
      const campaigns = await prisma.campaign.findMany({ orderBy: { createdAt: "desc" }, take: MAX_ROWS, select: {
        id: true, title: true, slug: true, status: true, goalAmountCents: true,
      } });
      const totals = campaigns.length ? await prisma.donation.groupBy({ by: ["campaignId"], where: { campaignId: { in: campaigns.map(({ id }) => id) }, status: "confirmed" },
        _sum: { amountCents: true, platformFeeCents: true, providerFeeCents: true, beneficiaryAmountCents: true }, _count: { _all: true } }) : [];
      const byCampaign = new Map(totals.map((row) => [row.campaignId, row]));
      return campaigns.map((row) => {
        const total = byCampaign.get(row.id);
        return [row.id, row.title, row.slug, row.status, toKes(row.goalAmountCents), toKes(total?._sum.amountCents), toKes(total?._sum.platformFeeCents),
          toKes(total?._sum.providerFeeCents), toKes(total?._sum.beneficiaryAmountCents), total?._count._all ?? 0];
      });
    },
  },
};

function toKes(cents = 0n) {
  return (Number(cents) / 100).toFixed(2);
}

function safeCsvCell(value) {
  let cell = String(value ?? "");
  if (/^[=+\-@\t\r]/.test(cell)) cell = `'${cell}`;
  return `"${cell.replaceAll('"', '""')}"`;
}

export async function getFundraisingExport(type) {
  const definition = exports[type];
  if (!definition) throw new Error("INVALID_EXPORT_TYPE");
  return { title: `Fundraising ${type}`, columns: definition.columns, rows: await definition.rows(), generatedAt: new Date() };
}

export function buildFundraisingCsv(report) {
  const lines = [report.columns, ...report.rows].map((row) => row.map(safeCsvCell).join(","));
  return `\uFEFF${lines.join("\r\n")}`;
}

export function buildFundraisingPdf(report) {
  const doc = new jsPDF({ format: "a4", unit: "mm" });
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.setTextColor(15, 67, 53);
  doc.text(report.title, 18, 20);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(75, 85, 99);
  doc.text(`Generated ${report.generatedAt.toISOString()} - latest ${MAX_ROWS} records maximum`, 18, 27);
  let y = 36;
  const rows = [report.columns, ...report.rows];
  rows.forEach((row, rowIndex) => {
    const value = row.map((cell) => String(cell ?? "")).join(" | ");
    const lines = doc.splitTextToSize(value, 174);
    if (y + lines.length * 4 > 282) {
      doc.addPage();
      y = 18;
    }
    doc.setFont("helvetica", rowIndex === 0 ? "bold" : "normal");
    doc.setFontSize(rowIndex === 0 ? 8 : 7);
    doc.setTextColor(rowIndex === 0 ? 15 : 55, rowIndex === 0 ? 67 : 65, rowIndex === 0 ? 53 : 81);
    doc.text(lines, 18, y);
    y += lines.length * 4 + (rowIndex === 0 ? 3 : 1);
  });
  return Buffer.from(doc.output("arraybuffer"));
}