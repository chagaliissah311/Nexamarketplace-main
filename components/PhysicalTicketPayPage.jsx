"use client";

import { useEffect, useState } from "react";
import Image from "next/image";

async function fetchPhysicalTicketStatus(shortCode) {
  const response = await fetch(
    `/api/physical-tickets/public/status?code=${encodeURIComponent(shortCode)}`,
    { cache: "no-store" },
  );
  if (!response.ok) throw new Error("Payment status could not be refreshed.");
  return response.json();
}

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
  const [phone, setPhone] = useState("");
  const [paymentStatus, setPaymentStatus] = useState(ticket.paymentStatus);
  const [submitting, setSubmitting] = useState(false);
  const [refreshingStatus, setRefreshingStatus] = useState(false);
  const [pollTimedOut, setPollTimedOut] = useState(false);
  const [lastAttemptFailed, setLastAttemptFailed] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    setPaymentStatus(ticket.paymentStatus);
  }, [ticket.paymentStatus]);

  useEffect(() => {
    if (paymentStatus !== "PENDING") return undefined;
    let elapsed = 0;
    let active = true;
    const timer = window.setInterval(async () => {
      elapsed += 3_000;
      try {
        const payload = await fetchPhysicalTicketStatus(ticket.shortCode);
        if (!active) return;
        if (["PAID", "VOID", "UNPAID"].includes(payload.status)) {
          setPaymentStatus(payload.status);
          setPollTimedOut(false);
          if (payload.status === "PAID") {
            setPhone("");
            setMessage("Payment confirmed.");
          }
          if (payload.status === "VOID") setMessage("This ticket is no longer valid.");
          if (payload.status === "UNPAID") {
            setLastAttemptFailed(true);
            setMessage("Payment was not completed or confirmed. You can send the M-Pesa prompt again.");
          }
        }
      } catch {}
      if (elapsed >= 90_000) {
        window.clearInterval(timer);
        if (active) setPollTimedOut(true);
      }
    }, 3_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [paymentStatus, ticket.shortCode]);

  async function refreshPaymentStatus() {
    if (refreshingStatus) return;
    setRefreshingStatus(true);
    try {
      const payload = await fetchPhysicalTicketStatus(ticket.shortCode);
      if (payload.status === "PAID") {
        setPaymentStatus("PAID");
        setPhone("");
        setPollTimedOut(false);
        setMessage("Payment confirmed.");
      } else if (payload.status === "VOID") {
        setPaymentStatus("VOID");
        setMessage("This ticket is no longer valid.");
      } else if (payload.status === "UNPAID") {
        setPaymentStatus("UNPAID");
        setPollTimedOut(false);
        setLastAttemptFailed(true);
        setMessage("Payment was not completed or confirmed. You can send the M-Pesa prompt again.");
      } else {
        setMessage("Payment is still being confirmed. Check your phone to approve the request.");
      }
    } catch (error) {
      setMessage(error.message || "Payment status could not be refreshed.");
    } finally {
      setRefreshingStatus(false);
    }
  }

  async function startPayment(event) {
    event.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setMessage("");
    setLastAttemptFailed(false);
    setPollTimedOut(false);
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
      {ticket.paymentStatus === "PAID" && ticket.qrCode && <div className="mt-5 flex justify-center rounded-xl border border-slate-200 bg-white p-4">
        <Image src={ticket.qrCode} alt="Ticket QR code" width={220} height={220} unoptimized className="h-[220px] w-[220px]" />
      </div>}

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
          {submitting
            ? "Sending request…"
            : lastAttemptFailed
              ? "Retry M-Pesa payment prompt"
              : `Pay ${formatPrice(ticket.amountKes)} with M-Pesa`}
        </button>
      </form>}

      {!ticket.isVoided && paymentStatus === "PENDING" && <div className="mt-6 rounded-xl bg-amber-50 p-4 text-sm text-amber-900">
        <p>{pollTimedOut
          ? "Payment is still awaiting confirmation. Approve it on your phone, or check the status again."
          : "Payment is being confirmed. Approve the request on your phone."}</p>
        <button type="button" onClick={refreshPaymentStatus} disabled={refreshingStatus} className="mt-3 font-semibold underline disabled:opacity-60">
          {refreshingStatus ? "Checking…" : "Check payment status"}
        </button>
      </div>}
      {!ticket.isVoided && paymentStatus === "PAID" && <p className="mt-6 rounded-xl bg-emerald-50 p-4 text-sm font-semibold text-emerald-800">Payment confirmed. Keep this page and your ticket code for entry.</p>}
      {(ticket.isVoided || paymentStatus === "VOID") && <p className="mt-6 rounded-xl bg-rose-50 p-4 text-sm font-semibold text-rose-800">This ticket is no longer available for payment.</p>}
      {!ticket.isVoided && paymentStatus === "UNPAID" && !canPay && <p className="mt-6 rounded-xl bg-slate-50 p-4 text-sm text-slate-700">Online payment is unavailable for this ticket. Contact the event organizer.</p>}
      {message && <p role={lastAttemptFailed ? "alert" : "status"} className={`mt-4 text-sm ${lastAttemptFailed ? "font-semibold text-rose-700" : "text-slate-700"}`}>{message}</p>}
    </section>
  </main>;
}
