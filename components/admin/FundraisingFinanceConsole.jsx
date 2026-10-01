'use client';
import { useEffect, useState } from "react";
import TrustActionForm from "@/components/fundraising/TrustActionForm";
export default function FundraisingFinanceConsole() {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState("");
  async function load() {
    const response = await fetch("/api/admin/fundraising/payouts", { cache: "no-store" });
    const data = await response.json(); if (!response.ok) throw new Error(data.error);
    setRows(data.requests);
  }
  useEffect(() => { load().catch((e) => setError(e.message)); }, []);
  return <section className="space-y-4"><h2 className="text-xl font-bold">Payout requests</h2><p className="text-sm text-slate-600">Payouts go to the creator’s verified M-Pesa phone. Approve the request, then execute the payout.</p>{error && <p role="alert">{error}</p>}{!rows && !error && <p role="status">Loading payouts…</p>}{rows?.length === 0 && <p>No payout requests.</p>}{rows?.map((row) => <article key={row.id} className="rounded-xl border bg-white p-5"><h3 className="font-bold">{row.campaign.title}</h3><p>KES {(Number(row.requestedAmountCents) / 100).toLocaleString("en-KE")} · {row.status}</p><p className="text-sm">{row.note}</p>{row.reviewNote && <p className="text-sm">Review: {row.reviewNote}</p>}{row.status === "pending" && <div className="grid gap-4 sm:grid-cols-2">{["approve", "reject"].map((decision) => <TrustActionForm key={decision} endpoint="/api/admin/fundraising/payouts" method="PATCH" values={{ requestId: row.id, decision }} fields={[{ name: "note", label: "Review note", minLength: 5, maxLength: 1000 }]} label={decision === "approve" ? "Approve payout" : "Reject payout"} onDone={load} />)}</div>}{row.payouts.map((payout) => <div key={payout.id} className="mt-3 border-t pt-3"><p>Payment: {payout.status}</p>{payout.transfer?.status === "pending" && <TrustActionForm endpoint="/api/admin/fundraising/payouts" values={{ transferId: payout.transfer.id }} label="Send M-Pesa payout" onDone={load} />}{payout.transfer?.status === "processing" && <p className="text-sm text-amber-800">Awaiting provider confirmation. Funds remain reserved; do not send another payment.</p>}{payout.transfer?.status === "processing" && <TrustActionForm endpoint="/api/admin/fundraising/transfers/reconcile" values={{ transferId: payout.transfer.id }} label="Check provider status" onDone={load} />}{payout.transfer?.failureCode && <p className="text-sm">Reference for finance: {payout.transfer.id} · {payout.transfer.failureCode}</p>}</div>)}</article>)}</section>;
}
