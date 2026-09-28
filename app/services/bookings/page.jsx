"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import toast from "react-hot-toast";
import { CalendarDays, CheckCircle2, Clock3, RefreshCw } from "lucide-react";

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
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [quote, setQuote] = useState({});
  const [phone, setPhone] = useState({});
  const [paymentProvider, setPaymentProvider] = useState({});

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
    setBusy(booking.id);
    try {
      const response = await fetch(`/api/services/bookings/${booking.id}/payment`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(refresh ? { action: "refresh" } : { type, provider: paymentProvider[booking.id] || "PAYHERO", phone: phone[booking.id] || "" }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Unable to start payment");
      if (refresh) {
        const unresolved = data.results?.some((result) => result?.needsSupport || result?.requiresReview || result?.amountMismatch || result?.missingReceipt);
        if (unresolved) toast.error("Payment needs support review. Do not send another payment.");
        else toast.success("Payment status checked");
      } else if (data.payment?.provider === "PESAPAL" && data.payment.redirectUrl) {
        window.location.assign(data.payment.redirectUrl);
        return;
      } else toast.success(`${type === "DEPOSIT" ? "Deposit" : "Balance"} M-Pesa prompt sent`);
      load();
    } catch (error) {
      toast.error(error.message || "Unable to start payment");
      load();
    } finally {
      setBusy("");
    }
  }

  return (
    <main className="mx-auto min-h-[70vh] max-w-6xl px-4 py-10">
      <div className="mb-8 flex items-center justify-between gap-4">
        <div><h1 className="text-3xl font-bold text-slate-900">Service bookings</h1><p className="mt-1 text-sm text-slate-500">Quotes, deposits, delivery and acceptance in one place.</p></div>
        <button onClick={load} className="rounded-xl border p-2 text-slate-600" aria-label="Refresh"><RefreshCw size={18}/></button>
      </div>
      <p className="mb-6 rounded-xl bg-emerald-50 p-4 text-sm text-emerald-950">Pay a 50% deposit to confirm your booking. After the seller finishes the work, approve it here and pay the remaining balance. For a whole-KES total that cannot split evenly, the deposit is rounded up by KES 1; for example, KES 101 is split into KES 51 and KES 50.</p>
      {loading ? <p className="py-16 text-center text-slate-500">Loading bookings…</p> : bookings.length === 0 ? (
        <div className="rounded-2xl border border-dashed bg-white p-12 text-center"><CalendarDays className="mx-auto mb-3 text-slate-400"/><h2 className="font-semibold">No service bookings yet</h2><Link href="/search?type=IN_PERSON_SESSION" className="mt-4 inline-block rounded-lg bg-slate-900 px-4 py-2 text-sm text-white">Find an entertainer</Link></div>
      ) : <div className="space-y-4">{bookings.map((booking) => {
        const actions = (NEXT_ACTIONS[booking.status] || []).filter((action) =>
          (!action.seller || booking.viewerRole === "SELLER") && (!action.buyer || booking.viewerRole === "BUYER")
        );
        return <article key={booking.id} className="rounded-2xl border bg-white p-5 shadow-sm">
          <div className="flex flex-wrap justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-wide text-indigo-600">{booking.status.replaceAll("_", " ")}</p><h2 className="text-lg font-semibold">{booking.product?.name}</h2><p className="text-sm text-slate-500">{booking.store?.name}</p></div><div className="text-right text-sm text-slate-600">{booking.eventDate && <p>{new Date(booking.eventDate).toLocaleString()}</p>}{booking.quotedAmount && <><p className="font-bold">Total: KES {Number(booking.quotedAmount).toLocaleString()}</p><p>Deposit: KES {Number(booking.depositAmount).toLocaleString()}</p><p>After delivery: KES {(Number(booking.quotedAmount) - Number(booking.depositAmount)).toLocaleString()}</p></>}</div></div>
          {booking.requirements && <p className="mt-4 rounded-xl bg-slate-50 p-3 text-sm">{booking.requirements}</p>}
          {booking.payments?.length > 0 && <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">{booking.payments.map((payment) => <span key={payment.id}>{payment.type === "DEPOSIT" ? "Deposit" : "Balance"}: {payment.status.toLowerCase()}</span>)}</div>}
          {booking.milestones?.length > 0 && <div className="mt-4 grid gap-2 sm:grid-cols-2">{booking.milestones.map((m) => <div key={m.id} className="flex items-center gap-2 rounded-lg border p-2 text-sm">{m.status === "RELEASED" ? <CheckCircle2 className="text-green-600" size={16}/> : <Clock3 size={16}/>} {m.title} · KES {Number(m.amount).toLocaleString()}</div>)}</div>}
          {actions.length > 0 && <div className="mt-5 flex flex-wrap items-center gap-2">{actions.map((action) => <div key={action.status} className="flex gap-2">{action.status === "QUOTED" && <input type="number" min="20" step="1" placeholder="Quote (KES)" value={quote[booking.id] || ""} onChange={(e) => setQuote({...quote, [booking.id]: e.target.value})} className="w-32 rounded-lg border px-3 py-2 text-sm"/>}<button disabled={busy === booking.id} onClick={() => transition(booking, action)} className="rounded-lg bg-slate-900 px-3 py-2 text-sm font-medium text-white disabled:opacity-50">{action.label}</button></div>)}</div>}
          {booking.payments?.some((payment) => payment.status === "REQUIRES_REVIEW") && <p className="mt-3 text-sm text-amber-800">Payment received and awaiting support review. Do not pay again.</p>}
          {booking.viewerRole === "BUYER" && ["DEPOSIT_PENDING", "BALANCE_PENDING"].includes(booking.status) && (() => {
            const type = booking.status === "DEPOSIT_PENDING" ? "DEPOSIT" : "BALANCE";
            const payment = booking.payments?.find((entry) => entry.type === type);
            const processing = payment?.status === "PROCESSING";
            if (booking.payments?.some((entry) => entry.status === "REQUIRES_REVIEW")) return null;
            if (processing) return <div className="mt-5 border-t pt-4 text-sm"><p>Payment awaiting confirmation. If you have already paid, do not pay again.</p><button disabled={busy === booking.id} onClick={() => payInstallment(booking, type, true)} className="mt-2 rounded-lg border px-3 py-2">Check payment status</button></div>;
            const selectedProvider = paymentProvider[booking.id] || "PAYHERO";
            const providerLabel = selectedProvider === "PESAPAL" ? "Continue to Pesapal" : selectedProvider === "MPESA" ? "Pay with M-Pesa" : "Pay with PayHero";
            return <div className="mt-5 flex flex-wrap items-center gap-2 border-t pt-4">
              <label className="sr-only" htmlFor={`service-payment-provider-${booking.id}`}>Payment method</label>
              <select id={`service-payment-provider-${booking.id}`} aria-label="Payment method" value={selectedProvider} onChange={(event) => setPaymentProvider({ ...paymentProvider, [booking.id]: event.target.value })} className="rounded-lg border px-3 py-2 text-sm text-slate-700">
                <option value="PAYHERO">PayHero M-Pesa</option>
                <option value="PESAPAL">Pesapal</option>
                <option value="MPESA">Safaricom M-Pesa STK</option>
              </select>
              <input type="tel" inputMode="tel" required={selectedProvider !== "PESAPAL"} disabled={processing} placeholder="M-Pesa phone (07… or 254…)" value={phone[booking.id] || ""} onChange={(event) => setPhone({ ...phone, [booking.id]: event.target.value })} className="w-64 max-w-full rounded-lg border px-3 py-2 text-sm disabled:bg-slate-100"/>
              <button disabled={busy === booking.id || processing} onClick={() => payInstallment(booking, type)} className="rounded-lg bg-emerald-700 px-3 py-2 text-sm font-medium text-white disabled:opacity-50">{busy === booking.id ? "Starting…" : selectedProvider === "PESAPAL" ? `Pay ${type === "DEPOSIT" ? "deposit" : "balance"} with Pesapal` : type === "DEPOSIT" ? "Pay 50% deposit" : "Pay remaining balance"}</button>
              {selectedProvider === "PESAPAL" && <span className="text-xs text-slate-500">You will be redirected to Pesapal.</span>}
            </div>;
          })()}
        </article>;
      })}</div>}
    </main>
  );
}
