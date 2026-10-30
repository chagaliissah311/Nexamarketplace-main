"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";

function TicketAccessRecovery() {
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function submit(event) {
    event.preventDefault();
    setSubmitting(true);
    setMessage("");
    setError("");
    try {
      const response = await fetch("/api/guest/tickets/recover", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Unable to request a recovery link.");
      setMessage(payload.message);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={submit} className="mt-8 rounded-xl border border-slate-200 bg-white p-4">
      <h2 className="font-semibold text-slate-900">Can’t find your private link?</h2>
      <p className="mt-1 text-sm text-slate-600">Enter the checkout email and we’ll send a fresh link to retrieve your tickets.</p>
      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
        <input
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="Email used at checkout"
          className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
        />
        <button
          type="submit"
          disabled={submitting}
          className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
        >
          {submitting ? "Sending..." : "Email me a link"}
        </button>
      </div>
      {message && <p role="status" className="mt-3 text-sm text-emerald-700">{message}</p>}
      {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
    </form>
  );
}

export default function GuestTicketsPage() {
  const [access, setAccess] = useState(null);
  const [error, setError] = useState("");
  const [refreshError, setRefreshError] = useState("");
  const [refreshTimedOut, setRefreshTimedOut] = useState(false);
  const [refreshAttempt, setRefreshAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    let pollTimer;
    let currentAccess = null;
    const pollDeadline = Date.now() + 2 * 60 * 1000;

    async function loadTickets(isInitialLoad = false) {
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
        if (!active) return;
        currentAccess = payload;
        setAccess(payload);
        setRefreshError("");

        const needsRefresh = (payload.orders || []).some((order) =>
          !order.isPaid ||
          (order.status !== "REQUIRES_REVIEW" && !(order.tickets || []).length)
        );
        if (needsRefresh && Date.now() < pollDeadline) {
          pollTimer = window.setTimeout(() => loadTickets(), 3000);
        } else if (needsRefresh) {
          setRefreshTimedOut(true);
        }
      } catch (loadError) {
        if (!active) return;
        if (isInitialLoad && !currentAccess) {
          setError(loadError.message);
          return;
        }
        setRefreshError(loadError.message);
        if (Date.now() < pollDeadline) {
          pollTimer = window.setTimeout(() => loadTickets(), 3000);
        } else {
          setRefreshTimedOut(true);
        }
      }
    }
    setRefreshTimedOut(false);
    setRefreshError("");
    loadTickets(true);
    return () => {
      active = false;
      window.clearTimeout(pollTimer);
    };
  }, [refreshAttempt]);

  if (error) return (
    <main className="mx-auto max-w-3xl px-4 py-16">
      <h1 className="text-2xl font-bold text-slate-900">Guest ticket access</h1>
      <p className="mt-3 text-slate-600">{error}. Open the private link sent to your checkout email.</p>
      <TicketAccessRecovery />
      <Link href="/events" className="mt-6 inline-block font-semibold underline">Browse events</Link>
    </main>
  );
  if (!access) return <main className="mx-auto max-w-3xl px-4 py-16 text-slate-500">Loading your ticket checkout...</main>;

  const orders = access.orders || [];
  const tickets = orders.flatMap((order) => order.tickets || []);
  const paymentPending = orders.some((order) => !order.isPaid);
  const paymentNeedsReview = orders.some((order) => order.status === "REQUIRES_REVIEW");
  const ticketsPending = orders.some((order) =>
    order.isPaid && order.status !== "REQUIRES_REVIEW" && !(order.tickets || []).length
  );
  return (
    <main className="mx-auto max-w-4xl px-4 py-12">
      <h1 className="text-3xl font-bold text-slate-900">Your tickets</h1>
      <p className="mt-2 text-slate-600">Private guest access for {access.buyerName}.</p>
      {tickets.length === 0 && (
        <div className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-4 text-amber-900">
          {paymentNeedsReview
            ? "Payment was received, but this order needs review before tickets can be issued. Please contact event support."
            : paymentPending
              ? "Payment is still processing. This page checks for updates automatically."
              : ticketsPending
                ? "Payment is confirmed. Your tickets are being prepared, and this page checks for them automatically."
                : "No active tickets are available for this checkout."}
          {refreshError && <p className="mt-2 text-sm">Unable to refresh ticket status: {refreshError}</p>}
          {refreshTimedOut && (
            <div className="mt-3">
              <p className="text-sm">This is taking longer than expected. You can check again, or contact event support if your payment was completed.</p>
              <button
                type="button"
                onClick={() => setRefreshAttempt((attempt) => attempt + 1)}
                className="mt-3 rounded-lg border border-amber-700 px-3 py-2 text-sm font-semibold"
              >
                Check again
              </button>
            </div>
          )}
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
                {ticket.status === "USED" && <p className="mt-2 text-sm font-medium text-slate-600">Already used</p>}
                <p className="mt-2 text-sm text-slate-500">{ticket.event?.startsAt ? new Date(ticket.event.startsAt).toLocaleString() : "Date to be confirmed"}</p>
                <p className="text-sm text-slate-500">{ticket.event?.venue || "Venue to be confirmed"}</p>
                <p className="mt-3 font-mono font-semibold text-slate-900">{ticket.ticketCode}</p>
              </div>
            </div>
          </article>
        ))}
      </div>
      <p className="mt-8 text-xs text-slate-500">This private link expires {new Date(access.expiresAt).toLocaleDateString()}. Do not share it.</p>
      <TicketAccessRecovery />
    </main>
  );
}
