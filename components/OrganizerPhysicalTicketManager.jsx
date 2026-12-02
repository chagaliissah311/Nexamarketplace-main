"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";

export default function OrganizerPhysicalTicketManager({ events, onChanged }) {
  const [busyTicketId, setBusyTicketId] = useState("");
  const [message, setMessage] = useState("");
  const ticketEvents = (events || []).map((event) => ({
    ...event,
    physicalTickets: (event.tickets || []).filter((ticket) => ticket.physicalBatchId),
  }));
  const ticketCount = ticketEvents.reduce((total, event) => total + event.physicalTickets.length, 0);

  async function removeTicket(event, ticket) {
    if (!window.confirm(`Permanently delete physical ticket ${ticket.ticketCode} for ${event.title}? Its code will stop working and one place will return to ticket capacity.`)) return;
    setBusyTicketId(ticket.id);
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
      setBusyTicketId("");
    }
  }

  return <section className="mt-8 rounded-2xl border border-slate-200 bg-white p-5">
    <h2 className="font-bold text-slate-900">Generated physical tickets</h2>
    <p className="mt-1 text-sm text-slate-500">Delete an unused physical ticket to revoke its code and return its place to the ticket type. Online tickets and tickets already used at the gate cannot be deleted here.</p>
    {message && <p role="status" className="mt-3 text-sm font-semibold text-slate-700">{message}</p>}
    {!ticketCount ? <p className="mt-4 rounded-xl bg-slate-50 p-4 text-sm text-slate-500">No physical ticket batches have been generated for your events.</p> : <div className="mt-4 space-y-3">
      {ticketEvents.filter((event) => event.physicalTickets.length).map((event) => <details key={event.id} className="overflow-hidden rounded-xl border border-slate-200">
        <summary className="cursor-pointer bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-900">{event.title} <span className="ml-2 text-xs font-normal text-slate-500">{event.physicalTickets.length} physical tickets</span></summary>
        <div className="max-h-[420px] overflow-auto">
          <table className="w-full min-w-[620px] text-left text-sm">
            <thead className="sticky top-0 bg-white text-xs uppercase text-slate-500"><tr><th className="p-3">Ticket code</th><th className="p-3">Ticket type</th><th className="p-3">Status</th><th className="p-3">Action</th></tr></thead>
            <tbody>{event.physicalTickets.map((ticket) => {
              const deletable = ["ACTIVE", "PENDING_ISSUANCE"].includes(ticket.status);
              const tierName = event.ticketTiers?.find((tier) => tier.id === ticket.tierId)?.name || "Ticket type";
              return <tr className="border-t border-slate-100" key={ticket.id}>
                <td className="p-3 font-mono text-xs">{ticket.ticketCode}</td>
                <td className="p-3">{tierName}</td>
                <td className="p-3">{ticket.status}</td>
                <td className="p-3"><button type="button" disabled={!deletable || busyTicketId === ticket.id} onClick={() => removeTicket(event, ticket)} className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-700 disabled:cursor-not-allowed disabled:opacity-50" title={deletable ? "Delete ticket" : "Used tickets cannot be deleted"}><Trash2 className="h-3.5 w-3.5" />{busyTicketId === ticket.id ? "Deleting…" : "Delete"}</button></td>
              </tr>;
            })}</tbody>
          </table>
        </div>
      </details>)}
    </div>}
  </section>;
}
