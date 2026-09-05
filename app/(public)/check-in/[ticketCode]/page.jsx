import { redirect } from "next/navigation";

export default async function TicketScanPage({ params }) {
  const { ticketCode } = await params;
  const code = String(ticketCode || "").trim();
  redirect(`/access?ticket=${encodeURIComponent(code)}`);
}
