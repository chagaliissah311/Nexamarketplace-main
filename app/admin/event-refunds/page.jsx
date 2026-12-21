"use client";

import { useCallback, useEffect, useState } from "react";
import { RefreshCw, RotateCcw } from "lucide-react";

function money(value) {
  return `KES ${Number(value || 0).toLocaleString("en-KE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export default function AdminEventRefundsPage() {
  const [view, setView] = useState("queue");
  const [orders, setOrders] = useState([]);
  const [refunds, setRefunds] = useState([]);
  const [selectedTickets, setSelectedTickets] = useState({});
  const [selectedBundles, setSelectedBundles] = useState({});
  const [reason, setReason] = useState({});
  const [references, setReferences] = useState({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [queueResponse, eligibleResponse] = await Promise.all([
        fetch("/api/admin/event-refunds", { cache: "no-store" }),
        fetch("/api/admin/event-refunds?view=eligible", { cache: "no-store" }),
      ]);
      const [queue, eligible] = await Promise.all([queueResponse.json(), eligibleResponse.json()]);
      if (!queueResponse.ok) throw new Error(queue.error || "Unable to load the refund queue.");
      if (!eligibleResponse.ok) throw new Error(eligible.error || "Unable to load refundable tickets.");
      setRefunds(queue.items || []);
      setOrders(eligible.items || []);
    } catch (loadError) {
      setError(loadError.message || "Unable to load event refunds.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  async function post(body) {
    setBusy(body.refundId || body.orderId || "all");
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/admin/event-refunds", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || "Refund action failed.");
      let successNotice = "Refund status updated.";
      if (body.action === "request") {
        successNotice = "Ticket refund requested; tickets are now void.";
      } else if (body.action === "failed" && payload.result?.ticketsReactivated > 0) {
        successNotice = `Refund failed; seller and commission balances were restored and ${payload.result.ticketsReactivated} ticket(s) reactivated.`;
      } else if (body.action === "failed" && payload.result?.ticketsReactivated === 0) {
        successNotice = "Refund failed and balances were restored. Tickets remain void because the event or remaining capacity did not allow safe reactivation.";
      } else if (body.action === "failed") {
        successNotice = "Refund failed and balances were restored. A new attempt can be created for the full-order refund.";
      }
      setNotice(successNotice);
      await load();
    } catch (actionError) {
      setError(actionError.message || "Refund action failed.");
    } finally {
      setBusy("");
    }
  }

  async function requestTicketRefund(order) {
    const ticketIds = selectedTickets[order.id] || [];
    const orderReason = (reason[order.id] || "").trim();
    if (!ticketIds.length || orderReason.length < 5) {
      setError("Select at least one ticket and enter a refund reason of at least 5 characters.");
      return;
    }
    if (!window.confirm("Request a manual refund and void the selected tickets? If the transfer fails, tickets are reactivated only when the event and inventory allow it.")) return;
    await post({ action: "request", orderId: order.id, ticketIds, reason: orderReason });
  }

  async function requestBundleRefund(order, bundleGroupId) {
    const orderReason = (reason[order.id] || "").trim();
    if (orderReason.length < 5) {
      setError("Enter a refund reason of at least 5 characters.");
      return;
    }
    if (!window.confirm("Refund this complete five-pass bundle and void all five QR passes?")) return;
    await post({ action: "request", orderId: order.id, bundleGroupId, reason: orderReason });
  }

  async function transition(refund, action) {
    if (action === "processed") {
      const reference = (references[refund.id] || "").trim();
      if (reference.length < 3) {
        setError("Enter the completed M-Pesa refund reference.");
        return;
      }
      if (!window.confirm("Confirm the refund has been completed manually with the payment provider.")) return;
      await post({ action, refundId: refund.id, providerReference: reference });
      return;
    }
    if (action === "failed") {
      const failureReason = window.prompt("Record why the manual refund failed.");
      if (!failureReason?.trim()) return;
      await post({ action, refundId: refund.id, reason: failureReason.trim() });
      return;
    }
    await post({ action, refundId: refund.id });
  }

  return <main className="mx-auto max-w-7xl space-y-6">
    <header className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-5">
      <div><p className="text-xs font-semibold uppercase tracking-wide text-amber-700">Finance operations</p><h1 className="mt-1 text-2xl font-semibold text-slate-950">Event ticket refunds</h1><p className="mt-1 text-sm text-slate-600">Ticket refunds are manual. Confirm the external M-Pesa payment before recording a completed reference.</p></div>
      <button type="button" onClick={load} disabled={loading} className="grid size-10 place-items-center rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-50" aria-label="Refresh event refunds"><RefreshCw size={17} className={loading ? "animate-spin" : ""} /></button>
    </header>
    {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
    {notice && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
    <nav className="flex gap-2"><button onClick={() => setView("queue")} className={`ui-button ${view === "queue" ? "ui-button-primary" : "ui-button-secondary"}`}>Refund queue</button><button onClick={() => setView("eligible")} className={`ui-button ${view === "eligible" ? "ui-button-primary" : "ui-button-secondary"}`}>Request ticket refund</button></nav>
    {loading && <p role="status" className="text-sm text-slate-500">Loading refunds…</p>}
    {!loading && view === "queue" && <section className="space-y-4">
      {!refunds.length && <p className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-slate-600">No pending, processing, or failed event refunds.</p>}
      {refunds.map((refund) => <article key={refund.id} className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap justify-between gap-3"><div><h2 className="font-semibold text-slate-900">Order {refund.orderId}</h2><p className="text-xs text-slate-500">Refund {refund.id} · {new Date(refund.createdAt).toLocaleString()}</p></div><div className="text-right"><p className="text-lg font-bold text-slate-900">{money(refund.amount)}</p><p className="text-sm">{refund.status}</p></div></div>
        <dl className="grid gap-3 text-sm sm:grid-cols-2"><div><dt className="text-xs uppercase text-slate-500">Refund destination</dt><dd>{refund.order.paymentPhone || refund.order.mpesaPhone || refund.order.user?.phoneNumber || refund.order.guestCheckout?.phone || "No phone on order"}</dd></div><div><dt className="text-xs uppercase text-slate-500">Buyer contact (admin only)</dt><dd>{refund.order.user?.email || refund.order.guestCheckout?.email || "No email"}</dd></div><div><dt className="text-xs uppercase text-slate-500">Reason</dt><dd>{refund.reason || "Not provided"}</dd></div><div><dt className="text-xs uppercase text-slate-500">Items</dt><dd>{refund.bundleGroupId ? `Complete group bundle ${refund.bundleGroupId}` : refund.ticketIds.length ? refund.order.tickets.filter((ticket) => refund.ticketIds.includes(ticket.id)).map((ticket) => `${ticket.ticketCode} (${ticket.tier?.name || "Ticket"})`).join(", ") : "Full order refund"}</dd></div></dl>
        {refund.failureReason && <p className="rounded bg-rose-50 p-3 text-sm text-rose-800">Failure: {refund.failureReason}</p>}
        {refund.status === "PENDING" && <button disabled={busy === refund.id} onClick={() => transition(refund, "processing")} className="ui-button ui-button-secondary">Start manual refund</button>}
        {refund.status === "PROCESSING" && <div className="flex flex-wrap items-end gap-3"><label className="ui-label min-w-64 flex-1">Completed M-Pesa reference<input className="ui-input mt-1" value={references[refund.id] || ""} onChange={(event) => setReferences((current) => ({ ...current, [refund.id]: event.target.value }))} maxLength={128} /></label><button disabled={busy === refund.id} onClick={() => transition(refund, "processed")} className="ui-button ui-button-primary">Record completed refund</button><button disabled={busy === refund.id} onClick={() => transition(refund, "failed")} className="ui-button ui-button-secondary">Mark failed</button></div>}
        {refund.status === "FAILED" && <p className="text-sm text-amber-800">Seller and commission balances were restored. Tickets are reactivated when the event is still upcoming and inventory capacity permits; otherwise they stay void. Select eligible tickets again to start another manual refund attempt.</p>}
        {refund.status === "FAILED" && refund.ticketIds.length === 0 && !refund.bundleGroupId && <button disabled={busy === refund.id} onClick={() => post({ action: "retry", refundId: refund.id })} className="ui-button ui-button-secondary">Retry full-order refund</button>}
        {refund.providerReference && <p className="text-sm text-slate-500">Provider reference: {refund.providerReference}</p>}
      </article>)}
    </section>}
    {!loading && view === "eligible" && <section className="space-y-4">
      <p className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">Selecting a ticket immediately voids it and creates a pending manual refund. A failed refund restores seller and commission balances but does not reactivate the ticket.</p>
      {!orders.length && <p className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-slate-600">No paid event tickets are eligible for a refund.</p>}
      {orders.map((order) => {
        const failedTicketIds = new Set(order.refunds.flatMap((refund) => refund.ticketIds));
        const failedFullRefund = order.refunds.find((refund) => refund.ticketIds.length === 0 && !refund.bundleGroupId);
        const failedBundleIds = new Set(order.refunds.map((refund) => refund.bundleGroupId).filter(Boolean));
        const bundleGroups = order.orderItems.flatMap((item) => item.bundles || []).filter((bundle) => bundle.status === "ISSUED" || failedBundleIds.has(bundle.bundleGroupId));
        const choices = order.tickets.filter((ticket) => !ticket.bundleGroupId && (ticket.status === "ACTIVE" || (ticket.status === "CANCELLED" && failedTicketIds.has(ticket.id))));
        const selected = selectedTickets[order.id] || [];
        return <article key={order.id} className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex flex-wrap justify-between gap-3"><div><h2 className="font-semibold text-slate-900">Order {order.id}</h2><p className="text-sm text-slate-500">{order.status} · {order.paymentPhone || order.mpesaPhone || order.user?.phoneNumber || order.guestCheckout?.phone || "No payment phone"} · {order.user?.email || order.guestCheckout?.email || "No email"}</p></div><p className="font-bold text-slate-900">Paid {money(order.total)}</p></div>
          {bundleGroups.length > 0 && <fieldset className="grid gap-2 sm:grid-cols-2"><legend className="mb-2 text-sm font-semibold text-slate-800">Refund complete group bundles</legend>{bundleGroups.map((bundle, index) => <label key={bundle.bundleGroupId} className="flex items-start gap-2 rounded-lg border border-slate-200 p-3 text-sm"><input type="radio" name={`bundle-${order.id}`} checked={selectedBundles[order.id] === bundle.bundleGroupId} onChange={() => { setSelectedBundles((current) => ({ ...current, [order.id]: bundle.bundleGroupId })); setSelectedTickets((current) => ({ ...current, [order.id]: [] })); }} /><span><span className="block font-medium">Group bundle {index + 1} · 5 passes</span><span className="text-slate-500">{bundle.status === "ISSUED" ? "Issued" : "Retry after failed refund"} · {money(Number(bundle.paidAmountCents) / 100)}</span></span></label>)}</fieldset>}
          {choices.length > 0 && <fieldset className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3"><legend className="mb-2 text-sm font-semibold text-slate-800">Select ordinary ticket(s) to refund</legend>{choices.map((ticket) => <label key={ticket.id} className="flex items-start gap-2 rounded-lg border border-slate-200 p-3 text-sm"><input type="checkbox" checked={selected.includes(ticket.id)} onChange={(event) => { setSelectedBundles((current) => ({ ...current, [order.id]: "" })); setSelectedTickets((current) => ({ ...current, [order.id]: event.target.checked ? [...selected, ticket.id] : selected.filter((id) => id !== ticket.id) })); }} /><span><span className="block font-medium">{ticket.ticketCode} · {ticket.tier?.name || "Ticket"}</span><span className="text-slate-500">{ticket.status === "CANCELLED" ? "Retry after failed refund" : ticket.attendeeName || "Attendee"} · {money(ticket.price)}</span></span></label>)}</fieldset>}
          {failedFullRefund && <button disabled={busy === order.id} onClick={() => post({ action: "retry", refundId: failedFullRefund.id })} className="ui-button ui-button-secondary">Retry failed full-order refund</button>}
          <label className="ui-label block">Reason<input className="ui-input mt-1" value={reason[order.id] || ""} onChange={(event) => setReason((current) => ({ ...current, [order.id]: event.target.value }))} maxLength={500} /></label>
          <div className="flex flex-wrap gap-2"><button disabled={busy === order.id || !selected.length || Boolean(selectedBundles[order.id])} onClick={() => requestTicketRefund(order)} className="ui-button ui-button-primary"><RotateCcw className="h-4 w-4" />Request selected ticket refund</button>{selectedBundles[order.id] && <button disabled={busy === order.id} onClick={() => requestBundleRefund(order, selectedBundles[order.id])} className="ui-button ui-button-primary"><RotateCcw className="h-4 w-4" />Request whole-bundle refund</button>}</div>
        </article>;
      })}
    </section>}
  </main>;
}
