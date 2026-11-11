"use client";

import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import { AlertTriangle, Check, RefreshCw } from "lucide-react";

const emptyDraft = { action: "", note: "", refundReference: "" };

const paymentProviderFromReference = (reference) => reference?.startsWith("SBP-PP-") ? "PESAPAL" : reference?.startsWith("SBP-MP-") ? "MPESA" : reference?.startsWith("SBP-NX-") ? "NEXAPAY" : "PAYHERO";

function formatAmount(amount, currency = "KES") {
  return `${currency} ${Number(amount).toLocaleString("en-KE", { maximumFractionDigits: 2 })}`;
}

export default function ServiceBookingPaymentReviewsPage() {
  const [payments, setPayments] = useState([]);
  const [resolutions, setResolutions] = useState([]);
  const [total, setTotal] = useState(0);
  const [drafts, setDrafts] = useState({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [loadError, setLoadError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const response = await fetch("/api/admin/service-booking-payments?limit=100", { cache: "no-store" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Unable to load payment reviews");
      setPayments(data.payments || []);
      setResolutions(data.resolutions || []);
      setTotal(Number(data.total) || 0);
    } catch (error) {
      setLoadError(error.message || "Unable to load payment reviews");
      toast.error(error.message || "Unable to load payment reviews");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  function updateDraft(paymentId, field, value) {
    setDrafts((current) => ({ ...current, [paymentId]: { ...emptyDraft, ...current[paymentId], [field]: value } }));
  }

  async function resolve(payment) {
    const draft = { ...emptyDraft, ...drafts[payment.id] };
    if (!draft.action || draft.note.trim().length < 8) {
      toast.error("Choose a decision and enter a note of at least 8 characters");
      return;
    }
    if (draft.action === "REFUND_CONFIRMED" && !draft.refundReference.trim()) {
      toast.error("Enter the completed refund reference");
      return;
    }
    const confirmation = draft.action === "CREDIT_SELLER"
      ? "Confirm the provider-verified payment and credit this installment to the seller?"
      : "Confirm the refund has already been completed with the payment provider?";
    if (!window.confirm(confirmation)) return;

    setBusy(payment.id);
    try {
      const response = await fetch("/api/admin/service-booking-payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ paymentId: payment.id, ...draft }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Unable to resolve payment");
      toast.success(draft.action === "CREDIT_SELLER" ? "Installment credited to seller" : "Refund recorded");
      setDrafts((current) => { const next = { ...current }; delete next[payment.id]; return next; });
      await load();
    } catch (error) {
      toast.error(error.message || "Unable to resolve payment");
    } finally {
      setBusy("");
    }
  }

  return (
    <main className="mx-auto max-w-6xl">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-amber-700">Finance operations</p>
          <h1 className="mt-1 text-2xl font-semibold text-slate-950">Service payment reviews</h1>
          <p className="mt-1 text-sm text-slate-600">Review verified payments that could not be safely settled automatically.</p>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-sm font-medium text-slate-600">{total} awaiting review</span>
          <button type="button" onClick={load} disabled={loading} aria-label="Refresh payment reviews" title="Refresh" className="grid size-10 place-items-center rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-50">
            <RefreshCw size={17} className={loading ? "animate-spin" : ""}/>
          </button>
        </div>
      </header>

      <p className="mb-5 flex items-start gap-2 border-l-4 border-amber-500 bg-amber-50 px-4 py-3 text-sm text-amber-950">
        <AlertTriangle size={18} className="mt-0.5 shrink-0"/>
        Verify the provider receipt before crediting a seller. Refunds are not issued here: use the provider, then record its completed refund reference.
      </p>

      {loading ? <p className="py-14 text-center text-slate-500">Loading payment reviews…</p> : loadError ? (
        <div role="alert" className="flex items-center justify-between gap-4 border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900"><span>{loadError}</span><button onClick={load} className="font-semibold underline">Retry</button></div>
      ) : payments.length === 0 ? (
        <div className="border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
          <Check className="mx-auto mb-3 text-emerald-700" size={24}/>
          <h2 className="font-semibold text-slate-900">No payments need review</h2>
          <p className="mt-1 text-sm text-slate-600">Provider-verified exceptions will appear here.</p>
        </div>
      ) : (
        <div className="divide-y divide-slate-200 border-y border-slate-200">
          {payments.map((payment) => {
            const draft = { ...emptyDraft, ...drafts[payment.id] };
            const booking = payment.booking;
            const competingAttempts = booking.payments?.filter((attempt) => attempt.id !== payment.id && attempt.type === payment.type && ["PROCESSING", "COMPLETED", "REQUIRES_REVIEW"].includes(attempt.status)) || [];
            const creditBlocked = competingAttempts.length > 0;
            return (
              <article key={payment.id} className="bg-white py-6 first:pt-5 last:pb-5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-amber-700">{payment.type.toLowerCase()} · requires review</p>
                    <h2 className="mt-1 text-lg font-semibold text-slate-950">{booking.product?.name || "Entertainment service"}</h2>
                    <p className="text-sm text-slate-600">{booking.store?.name || "Store"} · Booking {booking.id}</p>
                  </div>
                  <p className="text-xl font-semibold tabular-nums text-slate-950">{formatAmount(payment.amount, booking.currency)}</p>
                </div>

                <dl className="mt-4 grid gap-x-8 gap-y-3 border-y border-slate-100 py-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
                  <div><dt className="text-xs uppercase text-slate-500">Buyer</dt><dd className="mt-1 font-medium text-slate-900">{booking.buyer?.name || "Unknown"}<span className="block font-normal text-slate-600">{booking.buyer?.email}</span></dd></div>
                  <div><dt className="text-xs uppercase text-slate-500">Seller</dt><dd className="mt-1 font-medium text-slate-900">{booking.seller?.name || "Unknown"}<span className="block font-normal text-slate-600">{booking.seller?.email}</span></dd></div>
                  <div><dt className="text-xs uppercase text-slate-500">Booking status</dt><dd className="mt-1 font-medium text-slate-900">{booking.status.replaceAll("_", " ")}</dd></div>
                  <div><dt className="text-xs uppercase text-slate-500">{paymentProviderFromReference(payment.payheroReference)} external reference</dt><dd className="mt-1 break-all font-mono text-xs text-slate-800">{payment.payheroReference || "Not recorded"}</dd></div>
                  <div><dt className="text-xs uppercase text-slate-500">Provider reference</dt><dd className="mt-1 break-all font-mono text-xs text-slate-800">{payment.providerReference || "Not recorded"}</dd></div>
                  <div><dt className="text-xs uppercase text-slate-500">Provider receipt</dt><dd className="mt-1 break-all font-mono text-xs text-slate-800">{payment.providerReceipt || "Missing"}</dd></div>
                  <div><dt className="text-xs uppercase text-slate-500">Paid at</dt><dd className="mt-1 text-slate-800">{payment.paidAt ? new Date(payment.paidAt).toLocaleString() : "Not recorded"}</dd></div>
                  <div><dt className="text-xs uppercase text-slate-500">Payment phone</dt><dd className="mt-1 text-slate-800">{payment.providerPhone || "Not recorded"}</dd></div>
                </dl>

                {creditBlocked && <div className="mt-4 border-l-4 border-amber-500 bg-amber-50 px-4 py-3 text-sm text-amber-950">
                  Another {payment.type.toLowerCase()} attempt is also {competingAttempts.map((attempt) => attempt.status.toLowerCase().replaceAll("_", " ")).join(", ")}. Resolve or refund that attempt before crediting this one.
                </div>}

                <div className="mt-4 grid gap-3 lg:grid-cols-[minmax(12rem,0.7fr)_minmax(18rem,1.3fr)_minmax(16rem,1fr)_auto] lg:items-end">
                  <label className="grid gap-1 text-sm font-medium text-slate-700">Decision
                    <select value={draft.action} onChange={(event) => updateDraft(payment.id, "action", event.target.value)} className="h-10 rounded border border-slate-300 bg-white px-3">
                      <option value="">Choose resolution</option>
                      <option value="CREDIT_SELLER" disabled={creditBlocked}>Credit verified payment to seller</option>
                      <option value="REFUND_CONFIRMED">Record completed external refund</option>
                    </select>
                  </label>
                  <label className="grid gap-1 text-sm font-medium text-slate-700">Admin note
                    <input value={draft.note} onChange={(event) => updateDraft(payment.id, "note", event.target.value)} maxLength={2000} placeholder="What was verified and why?" className="h-10 rounded border border-slate-300 px-3"/>
                  </label>
                  {draft.action === "REFUND_CONFIRMED" ? <label className="grid gap-1 text-sm font-medium text-slate-700">Completed refund reference
                    <input value={draft.refundReference} onChange={(event) => updateDraft(payment.id, "refundReference", event.target.value)} maxLength={160} placeholder="Provider refund receipt/reference" className="h-10 rounded border border-slate-300 px-3"/>
                  </label> : <div className="text-xs leading-5 text-slate-500">Seller credit updates the booking ledger. The decision and note are retained for audit.</div>}
                  <button type="button" onClick={() => resolve(payment)} disabled={busy === payment.id || (creditBlocked && draft.action === "CREDIT_SELLER")} className="h-10 rounded bg-slate-900 px-4 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50">
                    {busy === payment.id ? "Saving…" : "Resolve review"}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
      <section className="mt-12">
        <div className="mb-3 flex items-baseline justify-between gap-3 border-b border-slate-200 pb-3">
          <h2 className="text-lg font-semibold text-slate-950">Recent decisions</h2>
          <span className="text-xs text-slate-500">Latest {resolutions.length}</span>
        </div>
        {resolutions.length === 0 ? <p className="py-6 text-sm text-slate-500">No payment decisions recorded yet.</p> : <div className="divide-y divide-slate-200">
          {resolutions.map((resolution) => <article key={resolution.id} className="grid gap-2 py-4 text-sm sm:grid-cols-[1fr_auto]">
            <div>
              <p className="font-semibold text-slate-900">{resolution.action === "CREDIT_SELLER" ? "Credited to seller" : "Refund confirmed"} · {resolution.payment.booking.product?.name || "Entertainment service"} · {resolution.payment.type.toLowerCase()}</p>
              <p className="mt-1 text-slate-600">{resolution.payment.booking.store?.name} · {formatAmount(resolution.payment.amount, resolution.payment.booking.currency)}</p>
              <p className="mt-1 text-slate-700">{resolution.note}</p>
              {resolution.refundReference && <p className="mt-1 font-mono text-xs text-slate-600">Refund ref: {resolution.refundReference}</p>}
              <p className="mt-1 text-xs text-slate-500">Admin {resolution.adminId}</p>
            </div>
            <time className="text-xs text-slate-500">{new Date(resolution.createdAt).toLocaleString()}</time>
          </article>)}
        </div>}
      </section>
    </main>
  );
}