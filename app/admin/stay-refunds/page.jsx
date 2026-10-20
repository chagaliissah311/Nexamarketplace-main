"use client";

import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import { Check, RefreshCw } from "lucide-react";

function amount(value, currency = "KES") {
  return `${currency} ${Number(value).toLocaleString("en-KE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export default function StayRefundsPage() {
  const [refunds, setRefunds] = useState([]);
  const [drafts, setDrafts] = useState({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [busy, setBusy] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const response = await fetch("/api/admin/stay-refunds?limit=100", { cache: "no-store" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Unable to load required refunds");
      setRefunds(data.refunds || []);
    } catch (error) {
      setLoadError(error.message || "Unable to load required refunds");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  function updateDraft(id, field, value) {
    setDrafts((current) => ({ ...current, [id]: { ...current[id], [field]: value } }));
  }

  async function markRefunded(refund) {
    const draft = drafts[refund.id] || {};
    const providerReference = draft.providerReference?.trim() || "";
    const note = draft.note?.trim() || "";
    if (!providerReference || note.length < 8) {
      toast.error("Enter the completed refund reference and an audit note of at least 8 characters");
      return;
    }
    if (!window.confirm("Confirm you have completed this refund manually with the payment provider?")) return;

    setBusy(refund.id);
    try {
      const response = await fetch("/api/admin/stay-refunds", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refundId: refund.id, providerReference, note }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Unable to record the refund");
      toast.success("Stay refund recorded as completed");
      setDrafts((current) => { const next = { ...current }; delete next[refund.id]; return next; });
      await load();
    } catch (error) {
      toast.error(error.message || "Unable to record the refund");
    } finally {
      setBusy("");
    }
  }

  return <main className="mx-auto max-w-6xl">
    <header className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-amber-700">Finance operations</p>
        <h1 className="mt-1 text-2xl font-semibold text-slate-950">Stay refunds required</h1>
        <p className="mt-1 text-sm text-slate-600">Refunds are completed manually with the original provider. This page records the provider reference and admin note.</p>
      </div>
      <button type="button" onClick={load} disabled={loading} aria-label="Refresh stay refunds" className="grid size-10 place-items-center rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-50">
        <RefreshCw size={17} className={loading ? "animate-spin" : ""}/>
      </button>
    </header>

    {loading ? <p className="py-14 text-center text-slate-500">Loading required refunds…</p> : loadError ? (
      <div role="alert" className="flex items-center justify-between gap-4 border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900"><span>{loadError}</span><button onClick={load} className="font-semibold underline">Retry</button></div>
    ) : refunds.length === 0 ? (
      <div className="border border-dashed border-slate-300 bg-white px-6 py-14 text-center"><Check className="mx-auto mb-3 text-emerald-700" size={24}/><h2 className="font-semibold text-slate-900">No required stay refunds</h2><p className="mt-1 text-sm text-slate-600">Paid cancellations that qualify for a refund will appear here.</p></div>
    ) : <div className="divide-y border-y border-slate-200">
      {refunds.map((refund) => {
        const booking = refund.booking;
        const payment = booking.paymentAttempts?.[0];
        const paymentDetail = payment?.provider === "MPESA"
          ? `M-Pesa number: ${payment.paymentDestination || booking.guest.phoneNumber || "Not recorded"}`
          : `${payment?.provider || "Payment provider"} reference: ${payment?.providerReference || booking.paymentReference || "Not recorded"}`;
        const draft = drafts[refund.id] || {};
        return <article key={refund.id} className="bg-white py-6 first:pt-5 last:pb-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div><p className="text-xs font-semibold uppercase tracking-wide text-amber-700">Required · {booking.cancellationPolicySnapshot || booking.cancellationPolicy || "policy snapshot"}</p><h2 className="mt-1 text-lg font-semibold text-slate-950">{booking.unit.accommodation.product.name}</h2><p className="text-sm text-slate-600">Booking {booking.id} · Refund {refund.id}</p></div>
            <p className="text-xl font-semibold tabular-nums text-slate-950">{amount(refund.amount, booking.currency)}</p>
          </div>
          <dl className="mt-4 grid gap-x-8 gap-y-3 border-y border-slate-100 py-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
            <div><dt className="text-xs uppercase text-slate-500">Guest</dt><dd className="mt-1 font-medium text-slate-900">{booking.guest.name}<span className="block font-normal text-slate-600">{booking.guest.email}</span></dd></div>
            <div><dt className="text-xs uppercase text-slate-500">Refund destination</dt><dd className="mt-1 break-all font-medium text-slate-900">{paymentDetail}</dd></div>
            <div><dt className="text-xs uppercase text-slate-500">Reason</dt><dd className="mt-1 text-slate-900">{refund.reason}</dd></div>
            <div><dt className="text-xs uppercase text-slate-500">Stay dates</dt><dd className="mt-1 text-slate-900">{booking.checkIn.slice(0, 10)} → {booking.checkOut.slice(0, 10)} (check-out exclusive)</dd></div>
            <div><dt className="text-xs uppercase text-slate-500">Original payment</dt><dd className="mt-1 break-all font-mono text-xs text-slate-800">{payment?.provider || "Unknown"} · {payment?.providerReference || booking.paymentReference || payment?.reference || "Reference not recorded"}</dd></div>
            <div><dt className="text-xs uppercase text-slate-500">Created</dt><dd className="mt-1 text-slate-900">{new Date(refund.createdAt).toLocaleString()}</dd></div>
          </dl>
          <p className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">Complete the refund directly with the provider before recording it here. No provider refund API is called.</p>
          <div className="mt-4 grid gap-3 lg:grid-cols-[minmax(14rem,0.8fr)_minmax(18rem,1.2fr)_auto] lg:items-end">
            <label className="grid gap-1 text-sm font-medium text-slate-700">Completed provider refund reference<input value={draft.providerReference || ""} onChange={(event) => updateDraft(refund.id, "providerReference", event.target.value)} maxLength={160} className="h-10 rounded border border-slate-300 px-3" placeholder="Receipt, refund ID, or transfer reference"/></label>
            <label className="grid gap-1 text-sm font-medium text-slate-700">Admin note<input value={draft.note || ""} onChange={(event) => updateDraft(refund.id, "note", event.target.value)} maxLength={2000} className="h-10 rounded border border-slate-300 px-3" placeholder="What was refunded and verified?"/></label>
            <button type="button" onClick={() => markRefunded(refund)} disabled={busy === refund.id} className="h-10 rounded bg-slate-900 px-4 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50">{busy === refund.id ? "Saving…" : "Mark as refunded"}</button>
          </div>
        </article>;
      })}
    </div>}
  </main>;
}
