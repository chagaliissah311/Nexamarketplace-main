"use client";

import { useEffect, useState } from "react";
import { Ban, CircleDollarSign, RefreshCw, Trash2 } from "lucide-react";

function isPayFirstTicket(ticket) {
  return Boolean(ticket.shortCode && ticket.paymentStatus && ticket.physicalBatch?.tierPriceKes != null);
}

function attemptCount(ticket) {
  return ticket._count?.physicalPaymentAttempts || 0;
}

function formatKes(value) {
  return new Intl.NumberFormat("en-KE", { style: "currency", currency: "KES" }).format(Number(value));
}

export default function OrganizerPhysicalTicketManager({ events, onChanged }) {
  const [busyAction, setBusyAction] = useState("");
  const [message, setMessage] = useState("");
  const [reportBusyEventId, setReportBusyEventId] = useState("");
  const ticketEvents = (events || []).map((event) => ({
    ...event,
    physicalTickets: (event.tickets || []).filter((ticket) => ticket.physicalBatchId),
  }));
  const ticketCount = ticketEvents.reduce((total, event) => total + event.physicalTickets.length, 0);
  const hasPendingPayFirstTickets = ticketEvents.some((event) =>
    event.physicalTickets.some((ticket) => isPayFirstTicket(ticket) && ticket.paymentStatus === "PENDING")
  );

  useEffect(() => {
    if (!hasPendingPayFirstTickets || !onChanged) return undefined;
    const timer = window.setInterval(() => onChanged(), 15_000);
    return () => window.clearInterval(timer);
  }, [hasPendingPayFirstTickets, onChanged]);

  async function sendAction(action, data, successMessage) {
    const key = data.ticketId || data.batchId;
    setBusyAction(key);
    setMessage("");
    try {
      const response = await fetch("/api/organizer/physical-tickets/actions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, ...data }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "Unable to update this ticket.");
      setMessage(successMessage(result));
      await onChanged?.();
    } catch (error) {
      setMessage(error.message || "Unable to update this ticket.");
    } finally {
      setBusyAction("");
    }
  }

  async function removeTicket(event, ticket) {
    if (!window.confirm(`Permanently delete physical ticket ${ticket.shortCode || ticket.ticketCode} for ${event.title}? Its code will stop working and one place will return to ticket capacity.`)) return;
    setBusyAction(ticket.id);
    setMessage("");
    try {
      const response = await fetch(`/api/organizer/tickets?ticketId=${encodeURIComponent(ticket.id)}`, { method: "DELETE" });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "Unable to delete this ticket.");
      setMessage(`Ticket ${result.ticketCode} was deleted and its capacity released.`);
      await onChanged?.();
    } catch (error) {
      setMessage(error.message || "Unable to delete this ticket.");
    } finally {
      setBusyAction("");
    }
  }

  async function markCashPaid(ticket) {
    if (!window.confirm(`Confirm that cash was received for ticket ${ticket.shortCode}?`)) return;
    await sendAction("cash-paid", { ticketId: ticket.id }, (result) => `Cash payment recorded for ${result.shortCode}.`);
  }

  async function recheckPayment(ticket) {
    setBusyAction(ticket.id);
    setMessage("");
    try {
      const response = await fetch("/api/organizer/physical-tickets/actions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "recheck-payment", ticketId: ticket.id }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "Unable to re-check this payment.");
      if (result.settled || result.status === "SUCCESS") {
        setMessage(`Payment confirmed for ${ticket.shortCode}.`);
      } else if (["FAILED", "CANCELLED", "TIMEOUT"].includes(result.status)) {
        setMessage(`Payment was not completed for ${ticket.shortCode}; the ticket is available to retry.`);
      } else {
        setMessage(`Payment for ${ticket.shortCode} is still being verified. Re-check shortly.`);
      }
      await onChanged?.();
    } catch (error) {
      setMessage(error.message || "Unable to re-check this payment.");
    } finally {
      setBusyAction("");
    }
  }

  async function voidTicket(ticket) {
    const reason = window.prompt(`Why are you voiding ticket ${ticket.shortCode}?`);
    if (reason == null) return;
    await sendAction("void-ticket", { ticketId: ticket.id, reason }, (result) => (
      result.alreadyVoided ? `Ticket ${result.shortCode} was already voided.` : `Ticket ${result.shortCode} was voided.`
    ));
  }

  async function voidBatch(batch) {
    const reason = window.prompt(`Why are you voiding batch ${batch.batchNumber ?? batch.id}?`);
    if (reason == null) return;
    await sendAction("void-batch", { batchId: batch.id, reason }, (result) => (
      result.alreadyVoided ? "This ticket batch was already voided." : `${result.voidedCount} tickets were voided.`
    ));
  }

  async function downloadReport(eventId) {
    setReportBusyEventId(eventId);
    setMessage("");
    try {
      const response = await fetch(
        `/api/organizer/physical-tickets/report?eventId=${encodeURIComponent(eventId)}&format=csv`,
        { cache: "no-store" },
      );
      if (!response.ok) {
        const result = await response.json().catch(() => ({}));
        throw new Error(result.error || "Unable to export the money report.");
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `physical-ticket-report-${eventId}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      setMessage("Money report downloaded.");
    } catch (error) {
      setMessage(error.message || "Unable to export the money report.");
    } finally {
      setReportBusyEventId("");
    }
  }

  return <section className="mt-8 rounded-2xl border border-slate-200 bg-white p-5">
    <h2 className="font-bold text-slate-900">Generated physical tickets</h2>
    <p className="mt-1 text-sm text-slate-500">Legacy physical tickets can be deleted only before use. Pay-first tickets can be marked paid in cash or voided; paid, pending, or attempted tickets cannot be deleted.</p>
    {message && <p role="status" className="mt-3 text-sm font-semibold text-slate-700">{message}</p>}
    {!ticketCount ? <p className="mt-4 rounded-xl bg-slate-50 p-4 text-sm text-slate-500">No physical ticket batches have been generated for your events.</p> : <div className="mt-4 space-y-3">
      {ticketEvents.filter((event) => event.physicalTickets.length).map((event) => {
        const batches = new Map();
        event.physicalTickets.forEach((ticket) => {
          if (isPayFirstTicket(ticket)) {
            const batch = batches.get(ticket.physicalBatchId) || {
              id: ticket.physicalBatchId,
              batchNumber: ticket.physicalBatch.batchNumber,
              voidedAt: ticket.physicalBatch.voidedAt,
              tickets: [],
            };
            batch.tickets.push(ticket);
            batches.set(ticket.physicalBatchId, batch);
          }
        });
        return <details key={event.id} className="overflow-hidden rounded-xl border border-slate-200">
          <summary className="cursor-pointer bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-900">{event.title} <span className="ml-2 text-xs font-normal text-slate-500">{event.physicalTickets.length} physical tickets</span></summary>
          <div className="space-y-3 p-3">
          <button type="button" disabled={reportBusyEventId === event.id} onClick={() => downloadReport(event.id)} className="inline-flex items-center rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 disabled:opacity-50">
            {reportBusyEventId === event.id ? "Preparing report…" : "Download money report"}
          </button>
            {[...batches.values()].map((batch) => {
              const voidable = !batch.voidedAt && batch.tickets.every((ticket) => ticket.status === "ACTIVE" && ticket.paymentStatus !== "VOID");
              return <div key={batch.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-amber-50 p-3 text-sm">
                <span className="font-semibold text-slate-800">Batch {batch.batchNumber ?? "—"} · {batch.tickets.length} tickets</span>
                <button type="button" disabled={!voidable || busyAction === batch.id} onClick={() => voidBatch(batch)} className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-700 disabled:cursor-not-allowed disabled:opacity-50">
                  <Ban className="h-3.5 w-3.5" />{busyAction === batch.id ? "Voiding…" : "Void batch"}
                </button>
              </div>;
            })}
            <div className="max-h-[420px] overflow-auto">
              <table className="w-full min-w-[820px] text-left text-sm">
                <thead className="sticky top-0 bg-white text-xs uppercase text-slate-500"><tr><th className="p-3">Ticket code</th><th className="p-3">Ticket type</th><th className="p-3">Price</th><th className="p-3">Payment</th><th className="p-3">Ticket status</th><th className="p-3">Action</th></tr></thead>
                <tbody>{event.physicalTickets.map((ticket) => {
                  const payFirst = isPayFirstTicket(ticket);
                  const hasAttempts = attemptCount(ticket) > 0;
                  const voided = ticket.paymentStatus === "VOID" || ticket.voidedAt || ticket.physicalBatch?.voidedAt;
                  const deletable = ["ACTIVE", "PENDING_ISSUANCE"].includes(ticket.status)
                    && (!payFirst || (ticket.paymentStatus === "UNPAID" && !hasAttempts && !voided));
                  const cashPayable = payFirst && ticket.status === "ACTIVE" && ticket.paymentStatus === "UNPAID" && !hasAttempts && !voided;
                  const voidable = payFirst && ticket.status === "ACTIVE" && ["UNPAID", "PENDING", "PAID"].includes(ticket.paymentStatus) && !voided;
                  const tierName = event.ticketTiers?.find((tier) => tier.id === ticket.tierId)?.name || "Ticket type";
                  const price = ticket.physicalBatch?.tierPriceKes;
                  const paymentLabel = payFirst && ticket.paymentStatus === "PAID" && ticket.paymentMethod
                    ? `PAID · ${ticket.paymentMethod}`
                    : payFirst ? ticket.paymentStatus : "LEGACY";
                  return <tr className="border-t border-slate-100" key={ticket.id}>
                    <td className="p-3 font-mono text-xs">{ticket.shortCode || ticket.ticketCode}</td>
                    <td className="p-3">{tierName}</td>
                    <td className="p-3">{payFirst && price != null ? formatKes(price) : "—"}</td>
                    <td className="p-3">{paymentLabel}</td>
                    <td className="p-3">{ticket.status}</td>
                    <td className="space-x-2 whitespace-nowrap p-3">
                      {cashPayable && <button type="button" disabled={busyAction === ticket.id} onClick={() => markCashPaid(ticket)} className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 px-3 py-1.5 text-xs font-semibold text-emerald-700 disabled:opacity-50">
                        <CircleDollarSign className="h-3.5 w-3.5" />{busyAction === ticket.id ? "Saving…" : "Cash paid"}
                      </button>}
                      {payFirst && ticket.paymentStatus === "PENDING" && <button type="button" disabled={busyAction === ticket.id} onClick={() => recheckPayment(ticket)} className="inline-flex items-center gap-1 rounded-lg border border-amber-300 px-3 py-1.5 text-xs font-semibold text-amber-900 disabled:opacity-50">
                        <RefreshCw className={`h-3.5 w-3.5 ${busyAction === ticket.id ? "animate-spin" : ""}`} />{busyAction === ticket.id ? "Checking…" : "Re-check payment"}
                      </button>}
                      {voidable && <button type="button" disabled={busyAction === ticket.id} onClick={() => voidTicket(ticket)} className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-700 disabled:opacity-50">
                        <Ban className="h-3.5 w-3.5" />Void
                      </button>}
                      <button type="button" disabled={!deletable || busyAction === ticket.id} onClick={() => removeTicket(event, ticket)} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 disabled:cursor-not-allowed disabled:opacity-50" title={deletable ? "Delete ticket" : "Paid, attempted, voided, or used tickets cannot be deleted"}>
                        <Trash2 className="h-3.5 w-3.5" />{busyAction === ticket.id ? "Working…" : "Delete"}
                      </button>
                    </td>
                  </tr>;
                })}</tbody>
              </table>
            </div>
          </div>
        </details>;
      })}
    </div>}
  </section>;
}
