"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";

export default function GuestTicketsPage() {
  const [access, setAccess] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    async function loadTickets() {
      try {
        const token = window.location.hash.slice(1);
        if (token) {
          const accessResponse = await fetch("/api/guest/tickets/access", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ token }),
          });
          const accessPayload = await accessResponse.json();
          if (!accessResponse.ok) throw new Error(accessPayload.error || "Private guest ticket link is invalid or expired");
          window.history.replaceState(null, "", "/guest/tickets");
        }
        const response = await fetch("/api/guest/tickets", { cache: "no-store" });
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error || "Unable to load tickets.");
        if (active) setAccess(payload);
      } catch (loadError) {
        if (active) setError(loadError.message);
      }
    }
    loadTickets();
    return () => { active = false; };
  }, []);

  if (error) return (
    <main className="mx-auto max-w-3xl px-4 py-16">
      <h1 className="text-2xl font-bold text-slate-900">Guest ticket access</h1>
      <p className="mt-3 text-slate-600">{error}. Open the private link sent to your checkout email.</p>
      <Link href="/events" className="mt-6 inline-block font-semibold underline">Browse events</Link>
    </main>
  );
  if (!access) return <main className="mx-auto max-w-3xl px-4 py-16 text-slate-500">Loading your ticket checkout...</main>;

  const orders = access.orders || [];
  const tickets = orders.flatMap((order) => order.tickets || []);
  return (
    <main className="mx-auto max-w-4xl px-4 py-12">
      <h1 className="text-3xl font-bold text-slate-900">Your tickets</h1>
      <p className="mt-2 text-slate-600">Private guest access for {access.buyerName}.</p>
      {tickets.length === 0 && (
        <div className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-4 text-amber-900">
          {orders.some((order) => !order.isPaid)
            ? "Payment is still processing. Tickets appear here after the payment provider confirms payment."
            : "No active tickets are available for this checkout."}
        </div>
      )}
      <div className="mt-6 grid gap-5">
        {tickets.map((ticket, index) => (
          <article key={`${ticket.ticketCode}-${index}`} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
              {ticket.qrCode && <Image src={ticket.qrCode} width={160} height={160} unoptimized alt={`QR ticket ${ticket.ticketCode}`} className="h-40 w-40 rounded-lg border border-slate-200 object-contain" />}
              <div>
                <h2 className="text-xl font-semibold text-slate-900">{ticket.event?.title || "Event ticket"}</h2>
                <p className="mt-1 text-slate-600">{ticket.tier?.name || "Ticket"} · {ticket.attendeeName || access.buyerName}</p>
                <p className="mt-2 text-sm text-slate-500">{ticket.event?.startsAt ? new Date(ticket.event.startsAt).toLocaleString() : "Date to be confirmed"}</p>
                <p className="text-sm text-slate-500">{ticket.event?.venue || "Venue to be confirmed"}</p>
                <p className="mt-3 font-mono font-semibold text-slate-900">{ticket.ticketCode}</p>
              </div>
            </div>
          </article>
        ))}
      </div>
      <p className="mt-8 text-xs text-slate-500">This private link expires {new Date(access.expiresAt).toLocaleDateString()}. Do not share it.</p>
    </main>
  );
}
