'use client';

import { useEffect, useState } from "react";
import TrustActionForm from "@/components/fundraising/TrustActionForm";

function money(cents) {
  return `KES ${(Number(cents || 0) / 100).toLocaleString("en-KE")}`;
}

export default function FundraisingDisputesConsole() {
  const [disputes, setDisputes] = useState(null);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState(null);

  async function load() {
    const response = await fetch("/api/admin/fundraising/disputes", { cache: "no-store" });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Unable to load disputes");
    setDisputes(data.disputes);
  }

  useEffect(() => { load().catch((caught) => setError(caught.message)); }, []);

  async function act(event, dispute, decision) {
    event.preventDefault();
    setBusyId(dispute.id);
    setError("");
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    try {
      const response = await fetch("/api/admin/fundraising/disputes", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ disputeId: dispute.id, decision, ...fields }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to resolve dispute");
      if (data.transferId) {
        const sendResponse = await fetch("/api/admin/fundraising/disputes", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ transferId: data.transferId }),
        });
        const sendData = await sendResponse.json();
        if (!sendResponse.ok) throw new Error(sendData.error || "Refund is queued but could not be sent");
      }
      await load();
    } catch (caught) {
      setError(caught.message);
      await load().catch(() => {});
    } finally {
      setBusyId(null);
    }
  }

  async function sendPendingRefund(dispute) {
    setBusyId(dispute.id);
    setError("");
    try {
      const response = await fetch("/api/admin/fundraising/disputes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ transferId: dispute.donation.refundTransfer.id }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to send refund");
      await load();
    } catch (caught) {
      setError(caught.message);
      await load().catch(() => {});
    } finally {
      setBusyId(null);
    }
  }

  async function openDispute(event) {
    event.preventDefault();
    setBusyId("open-dispute");
    setError("");
    const form = event.currentTarget;
    const fields = Object.fromEntries(new FormData(form));
    try {
      const response = await fetch("/api/admin/fundraising/disputes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "open", ...fields }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to open dispute");
      form.reset();
      await load();
    } catch (caught) {
      setError(caught.message);
    } finally {
      setBusyId(null);
    }
  }

  if (!disputes && !error) return <p role="status">Loading disputes…</p>;
  return (
    <section className="space-y-4">
      <div className="border-b border-slate-200 pb-4">
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-emerald-800">Finance operations</p>
        <h2 className="mt-1 text-2xl font-bold">Donor disputes and refunds</h2>
      </div>
      {error && <p role="alert" className="rounded border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
      <form onSubmit={openDispute} className="grid gap-3 border-b border-slate-200 pb-4 sm:grid-cols-[minmax(12rem,1fr)_2fr_auto] sm:items-end">
        <label className="block text-sm">Confirmed donation ID<input name="donationId" required minLength={1} className="mt-1 min-h-10 w-full rounded border border-slate-300 px-3" /></label>
        <label className="block text-sm">Reason<textarea name="reason" required minLength={10} maxLength={2000} className="mt-1 min-h-10 w-full rounded border border-slate-300 p-2" /></label>
        <button disabled={busyId === "open-dispute"} className="min-h-10 rounded bg-slate-900 px-4 text-sm font-semibold text-white disabled:opacity-50">Open dispute</button>
      </form>
      {disputes?.length === 0 && <p className="border-y border-slate-200 py-10 text-center">No donor disputes.</p>}
      {disputes?.map((dispute) => {
        const donation = dispute.donation;
        const transfer = donation.refundTransfer;
        const isOpen = dispute.status === "open";
        const canRecordManual = ["open", "refund_pending"].includes(dispute.status) && !["pending", "processing"].includes(transfer?.status);
        return (
          <article key={dispute.id} className="border-b border-slate-200 py-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="font-semibold">{donation.campaign.title}</h3>
                <p className="mt-1 text-sm text-slate-600">Gift {money(donation.amountCents)} · charged {money(donation.chargeAmountCents ?? donation.amountCents)} · {donation.paymentProvider} · {donation.status}</p>
                <p className="mt-2 max-w-3xl whitespace-pre-wrap text-sm">{dispute.reason}</p>
                {dispute.resolutionNote && <p className="mt-2 text-sm text-slate-600">Resolution: {dispute.resolutionNote}</p>}
              </div>
              <span className="rounded border border-slate-300 px-2 py-1 text-xs font-semibold">{dispute.status.replaceAll("_", " ")}</span>
            </div>
            {transfer?.failureCode && <p className="mt-2 text-sm text-amber-800">Transfer {transfer.id}: {transfer.failureCode}. Verify provider outcome before recording an external refund.</p>}
            {transfer?.status === "pending" && <button type="button" disabled={busyId === dispute.id} onClick={() => sendPendingRefund(dispute)} className="mt-3 min-h-10 rounded bg-slate-900 px-4 text-sm font-semibold text-white disabled:opacity-50">Send M-Pesa refund</button>}
            {transfer?.status === "processing" && <p className="mt-3 text-sm text-amber-800">Awaiting M-Pesa confirmation. The refund will not be sent a second time.</p>}
            {transfer?.status === "processing" && <TrustActionForm endpoint="/api/admin/fundraising/transfers/reconcile" values={{ transferId: transfer.id }} label="Check provider status" onDone={load} />}
            {isOpen && (
              <div className="mt-4 grid gap-4 lg:grid-cols-2">
                {donation.paymentProvider === "mpesa" && <form onSubmit={(event) => act(event, dispute, "refund")} className="space-y-2 border-t border-slate-200 pt-3">
                  <h4 className="text-sm font-semibold">Refund through M-Pesa</h4>
                  <p className="text-xs text-slate-600">Uses the configured refund policy. Verify this phone against the original provider receipt before sending. Refunds remain disabled until the refund amount and fee funding policy are configured.</p>
                  <label className="block text-sm">Recipient phone<input name="recipientPhone" required autoComplete="tel" className="mt-1 min-h-10 w-full rounded border border-slate-300 px-3" /></label>
                  <label className="block text-sm">Decision note<textarea name="note" required minLength={10} maxLength={2000} className="mt-1 min-h-20 w-full rounded border border-slate-300 p-2" /></label>
                  <button disabled={busyId === dispute.id} className="min-h-10 rounded bg-emerald-800 px-4 text-sm font-semibold text-white disabled:opacity-50">Approve and send refund</button>
                </form>}
                <form onSubmit={(event) => act(event, dispute, "refund_manual")} className="space-y-2 border-t border-slate-200 pt-3">
                  <h4 className="text-sm font-semibold">Record completed provider refund</h4>
                  <label className="block text-sm">Provider refund reference<input name="providerReference" required minLength={3} maxLength={128} className="mt-1 min-h-10 w-full rounded border border-slate-300 px-3" /></label>
                  <label className="block text-sm">Reconciliation note<textarea name="note" required minLength={10} maxLength={2000} className="mt-1 min-h-20 w-full rounded border border-slate-300 p-2" /></label>
                  <button disabled={busyId === dispute.id} className="min-h-10 rounded border border-slate-400 px-4 text-sm font-semibold disabled:opacity-50">Record manual refund</button>
                </form>
                <form onSubmit={(event) => act(event, dispute, "reject")} className="space-y-2 border-t border-slate-200 pt-3 lg:col-span-2">
                  <h4 className="text-sm font-semibold">Reject dispute</h4>
                  <label className="block text-sm">Resolution note<textarea name="note" required minLength={10} maxLength={2000} className="mt-1 min-h-16 w-full rounded border border-slate-300 p-2" /></label>
                  <button disabled={busyId === dispute.id} className="min-h-10 rounded border border-rose-300 px-4 text-sm font-semibold text-rose-800 disabled:opacity-50">Reject dispute</button>
                </form>
              </div>
            )}
            {canRecordManual && dispute.status === "refund_pending" && <form onSubmit={(event) => act(event, dispute, "refund_manual")} className="mt-4 max-w-2xl space-y-2 border-t border-slate-200 pt-3">
              <h4 className="text-sm font-semibold">Record a separately completed refund</h4>
              <label className="block text-sm">Provider refund reference<input name="providerReference" required minLength={3} maxLength={128} className="mt-1 min-h-10 w-full rounded border border-slate-300 px-3" /></label>
              <label className="block text-sm">Reconciliation note<textarea name="note" required minLength={10} maxLength={2000} className="mt-1 min-h-20 w-full rounded border border-slate-300 p-2" /></label>
              <button disabled={busyId === dispute.id} className="min-h-10 rounded border border-slate-400 px-4 text-sm font-semibold disabled:opacity-50">Record manual refund</button>
            </form>}
          </article>
        );
      })}
    </section>
  );
}
