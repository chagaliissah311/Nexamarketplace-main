"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

function formatEventStart(value) {
  return new Intl.DateTimeFormat("en-KE", {
    dateStyle: "full",
    timeStyle: "short",
    timeZone: "Africa/Nairobi",
  }).format(new Date(value));
}

function formatPrice(value) {
  if (!Number.isFinite(value)) return "Unavailable";
  return new Intl.NumberFormat("en-KE", {
    style: "currency",
    currency: "KES",
    maximumFractionDigits: 0,
  }).format(value);
}

export default function PhysicalTicketPayPage({ ticket }) {
  const router = useRouter();
  const [phone, setPhone] = useState("");
  const [paymentStatus, setPaymentStatus] = useState(ticket.paymentStatus);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    setPaymentStatus(ticket.paymentStatus);
  }, [ticket.paymentStatus]);

  useEffect(() => {
    if (paymentStatus !== "PENDING") return undefined;
    let elapsed = 0;
    const timer = window.setInterval(async () => {
      elapsed += 3_000;
      try {
        const response = await fetch(
          `/api/physical-tickets/public/status?code=${encodeURIComponent(ticket.shortCode)}`,
          { cache: "no-store" },
        );
        if (response.ok) {
          const payload = await response.json();
          if (["PAID", "VOID", "UNPAID"].includes(payload.status)) {
            setPaymentStatus(payload.status);
            if (payload.status === "PAID") setMessage("Payment confirmed.");
            if (payload.status === "VOID") setMessage("This ticket is no longer valid.");
          }
        }
      } catch {}
      if (elapsed >= 90_000) window.clearInterval(timer);
    }, 3_000);
    return () => window.clearInterval(timer);
  }, [paymentStatus, ticket.shortCode]);

  async function startPayment(event) {
    event.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setMessage("");
    try {
      const response = await fetch("/api/physical-tickets/public/pay", {
        method: "POST",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ shortCode: ticket.shortCode, phone }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Payment could not be started.");
      setPaymentStatus("PENDING");
      setPhone("");
      setMessage("Payment request sent. Check your phone to approve it.");
    } catch (error) {
      setMessage(error.message || "Payment could not be started. Try again.");
    } finally {
      setSubmitting(false);
    }
  }

  const canPay = !ticket.isVoided
    && paymentStatus === "UNPAID"
    && Number.isInteger(ticket.amountKes)
    && ticket.amountKes >= 10;

  return <main className="mx-auto max-w-xl px-4 py-12">
    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <p className="text-xs font-bold uppercase tracking-widest text-violet-700">Physical ticket payment</p>
      <h1 className="mt-2 text-2xl font-bold text-slate-900">{ticket.event.title}</h1>
      <dl className="mt-5 space-y-3 text-sm text-slate-700">
        <div><dt className="font-semibold">Venue</dt><dd>{ticket.event.venue}</dd></div>
        <div><dt className="font-semibold">Date and time</dt><dd>{formatEventStart(ticket.event.startsAt)}</dd></div>
        <div><dt className="font-semibold">Ticket type</dt><dd>{ticket.tierName}</dd></div>
        <div><dt className="font-semibold">Amount</dt><dd>{formatPrice(ticket.amountKes)}</dd></div>
        <div><dt className="font-semibold">Ticket code</dt><dd className="font-mono">{ticket.shortCode}</dd></div>
      </dl>

      {canPay && <form className="mt-6 space-y-3" onSubmit={startPayment}>
        <label className="block text-sm font-medium text-slate-700" htmlFor="physical-ticket-phone">M-Pesa phone number</label>
        <input
          id="physical-ticket-phone"
          type="tel"
          autoComplete="tel"
          inputMode="tel"
          required
          maxLength={32}
          value={phone}
          onChange={(event) => setPhone(event.target.value)}
          className="ui-input w-full"
          placeholder="07XX XXX XXX"
        />
        <button type="submit" disabled={submitting || !phone.trim()} className="ui-button ui-button-primary w-full">
          {submitting ? "Sending request…" : `Pay ${formatPrice(ticket.amountKes)} with M-Pesa`}
        </button>
      </form>}

      {!ticket.isVoided && paymentStatus === "PENDING" && <div className="mt-6 rounded-xl bg-amber-50 p-4 text-sm text-amber-900">
        <p>Payment is being confirmed. Approve the request on your phone, then refresh this page.</p>
        <button type="button" onClick={() => router.refresh()} className="mt-3 font-semibold underline">Refresh payment status</button>
      </div>}
      {!ticket.isVoided && paymentStatus === "PAID" && <p className="mt-6 rounded-xl bg-emerald-50 p-4 text-sm font-semibold text-emerald-800">Payment confirmed. Keep this page and your ticket code for entry.</p>}
      {(ticket.isVoided || paymentStatus === "VOID") && <p className="mt-6 rounded-xl bg-rose-50 p-4 text-sm font-semibold text-rose-800">This ticket is no longer available for payment.</p>}
      {!ticket.isVoided && paymentStatus === "UNPAID" && !canPay && <p className="mt-6 rounded-xl bg-slate-50 p-4 text-sm text-slate-700">Online payment is unavailable for this ticket. Contact the event organizer.</p>}
      {message && <p role="status" className="mt-4 text-sm text-slate-700">{message}</p>}
    </section>
  </main>;
}
