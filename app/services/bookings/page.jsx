"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import toast from "react-hot-toast";
import { CalendarDays, CheckCircle2, Clock3, RefreshCw } from "lucide-react";

const NEXT_ACTIONS = {
  INQUIRY: [{ status: "QUOTED", label: "Send quote", seller: true }, { status: "CANCELLED", label: "Cancel" }],
  QUOTED: [{ status: "ACCEPTED", label: "Accept quote", buyer: true }, { status: "CANCELLED", label: "Decline" }],
  ACCEPTED: [{ status: "DEPOSIT_PENDING", label: "Request deposit", seller: true }],
  DEPOSIT_PENDING: [],
  CONFIRMED: [{ status: "IN_PROGRESS", label: "Start work", seller: true }, { status: "CANCELLED", label: "Cancel" }],
  IN_PROGRESS: [{ status: "DELIVERED", label: "Mark delivered", seller: true }, { status: "DISPUTED", label: "Raise issue" }],
  DELIVERED: [{ status: "COMPLETED", label: "Accept delivery", buyer: true }, { status: "DISPUTED", label: "Raise issue", buyer: true }],
};

export default function ServiceBookingsPage() {
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [quote, setQuote] = useState({});

  const load = useCallback(async () => {
    setLoading(true);
    const response = await fetch("/api/services/bookings", { cache: "no-store" });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) toast.error(data.error || "Unable to load service bookings");
    setBookings(data.bookings || []);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  async function transition(booking, action) {
    setBusy(booking.id);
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
    setBusy("");
    if (!response.ok) return toast.error(data.error || "Action failed");
    toast.success("Booking updated");
    load();
  }

  return (
    <main className="mx-auto min-h-[70vh] max-w-6xl px-4 py-10">
      <div className="mb-8 flex items-center justify-between gap-4">
        <div><h1 className="text-3xl font-bold text-slate-900">Service bookings</h1><p className="mt-1 text-sm text-slate-500">Quotes, deposits, delivery and acceptance in one place.</p></div>
        <button onClick={load} className="rounded-xl border p-2 text-slate-600" aria-label="Refresh"><RefreshCw size={18}/></button>
      </div>
      {loading ? <p className="py-16 text-center text-slate-500">Loading bookings…</p> : bookings.length === 0 ? (
        <div className="rounded-2xl border border-dashed bg-white p-12 text-center"><CalendarDays className="mx-auto mb-3 text-slate-400"/><h2 className="font-semibold">No service bookings yet</h2><Link href="/search?type=IN_PERSON_SESSION" className="mt-4 inline-block rounded-lg bg-slate-900 px-4 py-2 text-sm text-white">Find an entertainer</Link></div>
      ) : <div className="space-y-4">{bookings.map((booking) => {
        const actions = (NEXT_ACTIONS[booking.status] || []).filter((action) =>
          (!action.seller || booking.viewerRole === "SELLER") && (!action.buyer || booking.viewerRole === "BUYER")
        );
        return <article key={booking.id} className="rounded-2xl border bg-white p-5 shadow-sm">
          <div className="flex flex-wrap justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-wide text-indigo-600">{booking.status.replaceAll("_", " ")}</p><h2 className="text-lg font-semibold">{booking.product?.name}</h2><p className="text-sm text-slate-500">{booking.store?.name}</p></div><div className="text-right text-sm text-slate-600">{booking.eventDate && <p>{new Date(booking.eventDate).toLocaleString()}</p>}{booking.quotedAmount && <p className="font-bold">KES {Number(booking.quotedAmount).toLocaleString()}</p>}</div></div>
          {booking.requirements && <p className="mt-4 rounded-xl bg-slate-50 p-3 text-sm">{booking.requirements}</p>}
          {booking.milestones?.length > 0 && <div className="mt-4 grid gap-2 sm:grid-cols-2">{booking.milestones.map((m) => <div key={m.id} className="flex items-center gap-2 rounded-lg border p-2 text-sm">{m.status === "RELEASED" ? <CheckCircle2 className="text-green-600" size={16}/> : <Clock3 size={16}/>} {m.title} · KES {Number(m.amount).toLocaleString()}</div>)}</div>}
          {actions.length > 0 && <div className="mt-5 flex flex-wrap items-center gap-2">{actions.map((action) => <div key={action.status} className="flex gap-2">{action.status === "QUOTED" && <input type="number" min="1" placeholder="Quote (KES)" value={quote[booking.id] || ""} onChange={(e) => setQuote({...quote, [booking.id]: e.target.value})} className="w-32 rounded-lg border px-3 py-2 text-sm"/>}<button disabled={busy === booking.id} onClick={() => transition(booking, action)} className="rounded-lg bg-slate-900 px-3 py-2 text-sm font-medium text-white disabled:opacity-50">{action.label}</button></div>)}</div>}
        </article>;
      })}</div>}
    </main>
  );
}
