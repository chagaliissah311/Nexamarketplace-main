"use client";

import PaymentAvailability from "@/components/PaymentAvailability";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import toast from "react-hot-toast";
import { ShieldCheck, Flag, Pin, CalendarDays, CheckCircle2, Clock3, MapPin, RefreshCw } from "lucide-react";
import styles from "./bookings.module.css";
import { PAYMENT_PROVIDER_LABELS } from "@/lib/paymentProviders";
import { usePaymentProviders } from "@/lib/usePaymentProviders";

const NEXT_ACTIONS = {
  INQUIRY: [{ status: "QUOTED", label: "Send quote", seller: true }, { status: "CANCELLED", label: "Cancel" }],
  QUOTED: [{ status: "ACCEPTED", label: "Accept quote and 50% deposit terms", buyer: true }, { status: "CANCELLED", label: "Decline" }],
  ACCEPTED: [{ status: "DEPOSIT_PENDING", label: "Confirm booking terms", seller: true }],
  DEPOSIT_PENDING: [],
  CONFIRMED: [{ status: "IN_PROGRESS", label: "Start work", seller: true }, { status: "DISPUTED", label: "Raise issue" }],
  IN_PROGRESS: [{ status: "DELIVERED", label: "Mark delivered", seller: true }, { status: "DISPUTED", label: "Raise issue" }],
  DELIVERED: [{ status: "BALANCE_PENDING", label: "Approve completed work", buyer: true }, { status: "DISPUTED", label: "Raise issue", buyer: true }],
  BALANCE_PENDING: [{ status: "DISPUTED", label: "Raise issue" }],
};

export default function ServiceBookingsPage() {
  const { providers: paymentProviders, loading: providersLoading, error: providersError } = usePaymentProviders();
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [quote, setQuote] = useState({});
  const [phone, setPhone] = useState({});
  const [paymentProvider, setPaymentProvider] = useState("");

  useEffect(() => {
    if (!paymentProviders.includes(paymentProvider)) setPaymentProvider(paymentProviders[0] || "");
  }, [paymentProvider, paymentProviders]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
    const response = await fetch("/api/services/bookings", { cache: "no-store" });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "Unable to load service bookings");
    setBookings(data.bookings || []);
    } catch (error) { toast.error(error.message || "Unable to load service bookings"); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  const pendingBookingIds = bookings.filter((booking) => booking.viewerRole === "BUYER" && booking.payments?.some((payment) => payment.status === "PROCESSING")).map((booking) => booking.id).join(",");
  useEffect(() => {
    if (!pendingBookingIds || busy) return;
    const ids = pendingBookingIds.split(",");
    const controller = new AbortController();
    let timer;
    let attempt = 0;
    async function checkPayment() {
      try {
        if (document.visibilityState === "hidden") return;
        const id = ids[attempt % ids.length];
        attempt += 1;
        // Refresh only: never initiate another charge while awaiting confirmation.
        const response = await fetch(`/api/services/bookings/${id}/payment`, {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "refresh" }), signal: controller.signal,
        });
        if (!response.ok) return;
        const latest = await fetch("/api/services/bookings", { cache: "no-store", signal: controller.signal });
        if (latest.ok) {
          const data = await latest.json();
          if (!controller.signal.aborted) setBookings(data.bookings || []);
        }
      } catch {
        // A temporary network failure must not make the installment payable again.
      } finally {
        if (!controller.signal.aborted && attempt < 15) timer = setTimeout(checkPayment, 20_000);
      }
    }
    timer = setTimeout(checkPayment, 20_000);
    return () => { controller.abort(); clearTimeout(timer); };
  }, [pendingBookingIds, busy]);

  async function transition(booking, action) {
    setBusy(booking.id);
    try {
    const response = await fetch("/api/services/bookings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        bookingId: booking.id,
        status: action.status,
        ...(action.status === "QUOTED" ? { quotedAmount: Number(quote[booking.id]) } : {}),
      }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "Action failed");
    toast.success("Booking updated");
    load();
    } catch (error) { toast.error(error.message || "Action failed"); }
    finally { setBusy(""); }
  }

  async function payInstallment(booking, type, refresh = false) {
    if (!refresh && !phone[booking.id]?.trim()) {
      toast.error("Enter the Kenyan phone number for the payment prompt.");
      return;
    }
    if (!refresh && !paymentProviders.includes(paymentProvider)) {
      toast.error("Choose an available payment method.");
      return;
    }
    setBusy(booking.id);
    try {
      const response = await fetch(`/api/services/bookings/${booking.id}/payment`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(refresh ? { action: "refresh" } : { type, provider: paymentProvider, phone: phone[booking.id] || "" }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Unable to start payment");
      if (refresh) {
        const unresolved = data.results?.some((result) => result?.needsSupport || result?.requiresReview || result?.amountMismatch || result?.missingReceipt);
        if (unresolved) toast.error("Payment needs support review. Do not send another payment.");
        else if (data.results?.some((result) => result?.providerVerified)) toast("M-Pesa confirmed payment; the receipt is still awaiting confirmation. Do not pay again.");
        else if (data.results?.some((result) => result?.status === "PENDING")) toast("Payment confirmation is still pending. Do not pay again.");
        else toast.success("Payment status checked");
      } else toast.success(`${type === "DEPOSIT" ? "Deposit" : "Balance"} ${PAYMENT_PROVIDER_LABELS[paymentProvider]} prompt sent`);
      load();
    } catch (error) {
      toast.error(error.message || "Unable to start payment");
      load();
    } finally {
      setBusy("");
    }
  }

  return (
    <main className={`${styles.page} min-h-[80vh] text-[#f7f5ed]`}>
      <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-12">
        <div className="mb-7 flex items-start justify-between gap-4 sm:mb-9">
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-white sm:text-5xl">Service bookings</h1>
            <p className="mt-2 max-w-xl text-sm text-[#d1e1d8] sm:text-base">Quotes, deposits, delivery and acceptance in one place.</p>
          </div>
          <button onClick={load} className="inline-flex size-11 shrink-0 items-center justify-center rounded-full border border-white/25 text-white transition hover:bg-white/10" aria-label="Refresh bookings"><RefreshCw size={18}/></button>
        </div>

          <div className="mb-6 flex items-center gap-3 rounded-2xl border border-[#e7e0cc] bg-[#f3efe2] p-4 text-sm text-[#16372e] sm:mb-8 sm:p-5">
          <span className={styles.shield}><ShieldCheck size={38} strokeWidth={1.6}/></span>
          <div><p className="font-serif text-lg italic sm:text-2xl">Verified payments · 50/50 Payment Method</p><details className="mt-2 text-xs text-[#526359]"><summary className="cursor-pointer">How payments work</summary><p className="mt-2">Pay the deposit to confirm. Pay the remaining balance after delivery and approval.</p><p className="mt-1">Odd KES totals round the deposit up: KES 101 is split into KES 51 and KES 50.</p></details></div>
        </div>

        {loading ? <div className="rounded-3xl border border-white/15 bg-white/5 py-20 text-center text-[#d1e1d8]">Loading bookings…</div> : bookings.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-white/30 bg-white/5 px-6 py-14 text-center sm:py-20"><CalendarDays className="mx-auto mb-4 text-[#a7c5b6]" size={30}/><h2 className="text-lg font-semibold text-white">No service bookings yet</h2><p className="mt-2 text-sm text-[#d1e1d8]">Your quote requests and bookings will appear here.</p><Link href="/search?type=IN_PERSON_SESSION" className="mt-6 inline-flex min-h-11 items-center justify-center rounded-full bg-[#176b50] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#12583f]">Find a service</Link></div>
        ) : <div className="space-y-5">{bookings.map((booking) => {
        const actions = (NEXT_ACTIONS[booking.status] || []).filter((action) =>
          (!action.seller || booking.viewerRole === "SELLER") && (!action.buyer || booking.viewerRole === "BUYER")
        );
        const depositPayment = booking.payments?.find((payment) => payment.type === "DEPOSIT");
        const balancePayment = booking.payments?.find((payment) => payment.type === "BALANCE");
        const depositComplete = depositPayment?.status === "COMPLETED" || ["CONFIRMED", "IN_PROGRESS", "DELIVERED", "BALANCE_PENDING", "COMPLETED"].includes(booking.status);
        const balanceComplete = balancePayment?.status === "COMPLETED" || booking.status === "COMPLETED";
        const depositAmount = Number(booking.depositAmount || 0);
        const totalAmount = Number(booking.quotedAmount || 0);
        const balanceAmount = Math.max(totalAmount - depositAmount, 0);
        return <article key={booking.id} className={styles.card}>
          <div className={styles.topline}>
            <span className={styles.status}>{booking.status.replaceAll("_", " ")}<span aria-hidden="true"/></span>
            <div className={styles.event}>
              {booking.eventDate ? <><div className={styles.date}><strong>{new Date(booking.eventDate).toLocaleDateString(undefined, { day: "2-digit" })}</strong><span>{new Date(booking.eventDate).toLocaleDateString(undefined, { month: "short" })}</span></div><p>{new Date(booking.eventDate).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit", hour12: false })}</p></> : <p className="text-xs text-[#68736c]">Date not set</p>}
            </div>
          </div>
          <div className={styles.identity}>
            <div className="min-w-0 flex-1"><h2 className={styles.title}>{booking.product?.name || "Service booking"}</h2>{booking.store?.name && <p className="mt-2 text-sm text-[#58615c]">{booking.store.name}</p>}</div>
            {booking.quotedAmount != null && <div className={styles.total}><span>Total:</span><strong>KES {totalAmount.toLocaleString()}</strong></div>}
          </div>

          {booking.quotedAmount != null && <section className="mt-5" aria-label="Payment split">

            <div className="grid grid-cols-[minmax(0,1fr)_28px_minmax(0,1fr)] items-center gap-1 sm:gap-2">
              <div className={`${styles.installment} min-w-0 rounded-xl p-3 sm:p-4 ${depositComplete ? "bg-[#438565] text-white" : "bg-[#e4dcc7] text-[#263a35]"}`}>
                <p className="text-[11px] font-semibold uppercase opacity-80 sm:text-xs">Deposit</p><p className="mt-1 text-sm font-bold sm:text-lg">KES {depositAmount.toLocaleString()}</p><p className="mt-1 text-[10px] opacity-85 sm:text-xs">{depositPayment?.status === "PROCESSING" ? "Processing" : depositComplete ? "Completed" : "Due"}</p>
              </div>
              <div aria-hidden="true" className="border-t-2 border-dotted border-[#b5a987]"/>
              <div className={`${styles.installment} min-w-0 rounded-xl p-3 text-right sm:p-4 ${balanceComplete ? "bg-[#438565] text-white" : "bg-[#dfc28a] text-[#26352f]"}`}>
                <p className="text-[11px] font-semibold uppercase opacity-80 sm:text-xs">Upon delivery</p><p className="mt-1 text-sm font-bold sm:text-lg">KES {balanceAmount.toLocaleString()}</p><p className="mt-1 text-[10px] opacity-85 sm:text-xs">{balancePayment?.status === "PROCESSING" ? "Processing" : balanceComplete ? "Completed" : "After approval"}</p>
              </div>
            </div>
          </section>}

          {(booking.location || booking.durationMinutes) && <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-xs text-[#58615c]">
            {booking.location && <span className="inline-flex items-center gap-1.5"><MapPin size={14}/>{booking.location}</span>}
            {booking.durationMinutes && <span className="inline-flex items-center gap-1.5"><Clock3 size={14}/>{booking.durationMinutes} min</span>}
          </div>}

          {booking.requirements && <section className={styles.instructions}>
            <p className="mb-2 pl-3 text-xs uppercase sm:text-sm">The vibe / instructions</p>
            <div className={styles.note}><Pin className={styles.pin} size={25} aria-hidden="true"/><h3 className="text-lg font-semibold">Instructions Note</h3><p className="mt-2 whitespace-pre-wrap break-words text-base leading-relaxed">{booking.requirements}</p></div>
          </section>}

          {booking.payments?.some((payment) => payment.status === "REQUIRES_REVIEW") && <p className="mt-4 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">Payment received and awaiting support review. Do not pay again.</p>}
          {booking.payments?.length > 0 && <div className="mt-4 flex flex-wrap gap-2">{booking.payments.map((payment) => <span key={payment.id} className="rounded-full border border-[#d8d1bf] bg-white/70 px-3 py-1 text-xs text-[#53605a]">{payment.type === "DEPOSIT" ? "Deposit" : "Balance"}: {payment.status.toLowerCase()}{payment.providerReceipt && <span className="ml-2 font-medium">Receipt: {payment.providerReceipt}</span>}</span>)}</div>}
          {booking.milestones?.length > 0 && <div className="mt-4 grid gap-2 sm:grid-cols-2">{booking.milestones.map((milestone) => <div key={milestone.id} className="flex items-center gap-2 rounded-xl border border-[#d8d1bf] bg-white/60 p-3 text-sm">{milestone.status === "RELEASED" ? <CheckCircle2 className="text-[#23845f]" size={16}/> : <Clock3 className="text-[#887a55]" size={16}/>} {milestone.title} · KES {Number(milestone.amount).toLocaleString()}</div>)}</div>}
          {actions.length > 0 && <div className={styles.actions}>{actions.map((action) => <div key={action.status} className="flex min-w-0 flex-1 flex-col gap-2">{action.status === "QUOTED" && <input type="number" min="20" step="1" aria-label="Quote amount in KES" placeholder="Quote (KES)" value={quote[booking.id] || ""} onChange={(event) => setQuote({...quote, [booking.id]: event.target.value})} className="min-h-11 w-full rounded-full border border-[#c9c1ac] bg-white px-4 text-sm text-[#243833] sm:w-36"/>}<button disabled={busy === booking.id} onClick={() => transition(booking, action)} className={`inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full px-3 py-2.5 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${action.status === "DISPUTED" || action.status === "CANCELLED" ? "border border-[#bdc8bd] bg-[#eef0e8] text-[#263a34] hover:bg-[#e2e7dd]" : "bg-[#19825f] text-white shadow-sm hover:bg-[#126b4e]"}`}>{action.status === "DISPUTED" && <Flag size={20} aria-hidden="true"/>}{action.label}</button></div>)}</div>}
          {booking.viewerRole === "BUYER" && ["DEPOSIT_PENDING", "BALANCE_PENDING"].includes(booking.status) && (() => {
            const type = booking.status === "DEPOSIT_PENDING" ? "DEPOSIT" : "BALANCE";
            const payment = booking.payments?.find((entry) => entry.type === type);
            const processing = payment?.status === "PROCESSING";
            if (booking.payments?.some((entry) => entry.status === "REQUIRES_REVIEW")) return null;
            if (processing) return <div className="mt-5 rounded-2xl border border-[#d8d1bf] bg-white/60 p-4 text-sm"><p>Payment awaiting confirmation. If you have already paid, do not pay again.</p><button disabled={busy === booking.id} onClick={() => payInstallment(booking, type, true)} className="mt-3 min-h-11 rounded-full border border-[#c9c1ac] px-4 py-2 font-medium">Check payment status</button></div>;
            const selectedProvider = paymentProvider;
            return <div className="mt-5 flex flex-col gap-2 rounded-2xl border border-[#d8d1bf] bg-white/60 p-4 sm:flex-row sm:flex-wrap sm:items-center">
              <div role="group" aria-label="Payment method" className="flex flex-wrap gap-2">
                {paymentProviders.map((provider) => <button key={provider} type="button" aria-pressed={selectedProvider === provider} onClick={() => setPaymentProvider(provider)} className={`rounded-full border px-4 py-3 text-sm font-medium ${selectedProvider === provider ? "border-[#19825f] bg-[#e8f4ed] text-[#263a34]" : "border-[#c9c1ac] bg-white text-[#263a34]"}`}>{PAYMENT_PROVIDER_LABELS[provider] || provider}</button>)}
              </div>
              {providersLoading && <p role="status" className="text-sm text-[#53605a]">Loading available payment methods…</p>}
              {providersError && <p role="alert" className="text-sm text-red-700">{providersError}</p>}
              {!providersLoading && !providersError && !paymentProviders.length && <p role="alert" className="text-sm text-red-700">No payment methods are currently available.</p>}
              <input type="tel" inputMode="tel" disabled={processing} aria-label="Phone number for payment prompt" placeholder="Phone number (required)" required value={phone[booking.id] || ""} onChange={(event) => setPhone({ ...phone, [booking.id]: event.target.value })} className="min-h-11 w-full rounded-full border border-[#c9c1ac] bg-white px-4 text-sm text-[#263a34] disabled:bg-slate-100 sm:w-64"/>
              <PaymentAvailability><button disabled={busy === booking.id || processing || providersLoading || !selectedProvider || Boolean(providersError)} onClick={() => payInstallment(booking, type)} className="min-h-11 w-full rounded-full bg-[#19825f] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#126b4e] disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto">{busy === booking.id ? "Starting…" : `Pay ${type === "DEPOSIT" ? "deposit" : "balance"} with ${PAYMENT_PROVIDER_LABELS[selectedProvider] || selectedProvider || "payment"}`}</button></PaymentAvailability>
            </div>;
          })()}
        </article>;
      })}</div>}
      </div>
    </main>
  );
}
