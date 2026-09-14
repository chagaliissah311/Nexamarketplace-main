"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { CheckCircle2, ChevronLeft, LockKeyhole, Smartphone, Ticket } from "lucide-react";
import toast from "react-hot-toast";
import { checkoutDestination } from "@/lib/checkoutDestination";

export default function EventCheckoutPage() {
  const { slug } = useParams();
  const router = useRouter();
  const [event, setEvent] = useState(null);
  const [tierId, setTierId] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [attendee, setAttendee] = useState({ name: "", email: "", phone: "", location: "" });
  const [paymentMethod, setPaymentMethod] = useState("MPESA");
  const [couponCode, setCouponCode] = useState("");
  const [discount, setDiscount] = useState(0);
  const [processing, setProcessing] = useState(false);

  useEffect(() => { fetch(`/api/events?slug=${encodeURIComponent(slug)}`).then((r) => r.json()).then(({ event: value }) => { setEvent(value); setTierId(value?.ticketTiers?.find((tier) => !tier.saleEndsAt || new Date(tier.saleEndsAt) > new Date())?.id || ""); }); }, [slug]);
  const tier = event?.ticketTiers?.find((item) => item.id === tierId);
  const remaining = tier?.capacity == null ? 10 : Math.max(Number(tier.capacity) - Number(tier.soldCount || 0), 0);
  const subtotal = useMemo(() => Number(tier?.price || 0) * quantity, [tier, quantity]);
  const total = Math.max(0, Math.round(subtotal * (1 - discount / 100) * 100) / 100);

  async function applyCoupon() { const response = await fetch("/api/coupons/validate", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code: couponCode }) }); const payload = await response.json(); if (!response.ok) return toast.error(payload.error || "Promo code is invalid"); setDiscount(Number(payload.coupon?.discount || payload.discount || 0)); toast.success("Promo code applied."); }

  async function pay() {
    if (!tier || !event?.productId || !attendee.name.trim() || !attendee.email.trim() || !attendee.phone.trim()) return toast.error("Complete the attendee and ticket details.");
    setProcessing(true);
    try {
      const reference = crypto.randomUUID();
      const tracking = new URLSearchParams(window.location.search);
      const orderResponse = await fetch("/api/order", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ items: [{ productId: event.productId, quantity, ticketTierId: tier.id, attendeeData: attendee }], paymentMethod, paymentPhone: attendee.phone, checkoutRequestId: reference, couponCode: couponCode || undefined, marketingSource: tracking.get("utm_source"), marketingMedium: tracking.get("utm_medium"), marketingCampaign: tracking.get("utm_campaign") }) });
      const orderPayload = await orderResponse.json();
      if (!orderResponse.ok) throw new Error(orderPayload.error || "Checkout could not be created");
      const orderIds = orderPayload.orders.map((order) => order.id);
      const payableTotal = orderPayload.orders.reduce((sum, order) => sum + Number(order.total), 0);
      if (paymentMethod === "PESAPAL") {
        const response = await fetch("/api/pesapal/checkout", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ orderIds, phone: attendee.phone }) });
        const payload = await response.json();
        if (!response.ok || !payload.redirectUrl) throw new Error(payload.error || "Pesapal could not be started");
        window.location.assign(payload.redirectUrl);
        return;
      }
      const response = await fetch("/api/stkpush", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ orderIds, phone: attendee.phone, amount: payableTotal }) });
      const payload = await response.json();
      if (!response.ok || !payload.success) throw new Error(payload.error || "M-Pesa could not be started");
      toast.success("Confirm payment on your phone. Your ticket is issued only after M-Pesa confirms payment.");
      router.push(checkoutDestination(orderPayload.orders, [{ ticketTierId: tier.id }]));
    } catch (error) { toast.error(error.message); } finally { setProcessing(false); }
  }

  if (!event) return <div className="mx-auto max-w-3xl px-4 py-16 text-slate-500">Loading secure checkout…</div>;
  return <main className="mx-auto max-w-5xl px-4 py-10 text-slate-700">
    <Link href={`/events/${slug}`} className="inline-flex items-center gap-2 text-sm font-semibold"><ChevronLeft className="h-4 w-4" />Back to event</Link>
    <div className="mt-5 grid gap-6 lg:grid-cols-[1.3fr_.7fr]">
      <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div><p className="text-xs font-semibold uppercase tracking-widest text-violet-600">Secure checkout</p><h1 className="mt-2 text-2xl font-bold text-slate-900">{event.title}</h1><p className="mt-1 text-sm text-slate-500">1. Ticket & quantity → 2. Attendee → 3. Payment → 4. Confirmation</p></div>
        <div><h2 className="font-semibold text-slate-900">1. Select your ticket</h2><div className="mt-3 grid gap-3">{event.ticketTiers.map((item) => { const left = item.capacity == null ? null : Math.max(item.capacity - item.soldCount, 0); const unavailable = left === 0 || (item.saleEndsAt && new Date(item.saleEndsAt) <= new Date()); return <button type="button" disabled={unavailable} onClick={() => setTierId(item.id)} key={item.id} className={`rounded-xl border p-4 text-left ${tierId === item.id ? "border-violet-500 bg-violet-50" : "border-slate-200"} disabled:opacity-50`}><span className="flex justify-between gap-3"><strong>{item.name}</strong><strong>{Number(item.price) === 0 ? "Free" : `KES ${Number(item.price).toLocaleString()}`}</strong></span><span className="mt-1 block text-xs text-slate-500">{item.description || "Event admission"} · {left == null ? "Available" : `${left} remaining`}{item.saleEndsAt ? ` · Sales end ${new Date(item.saleEndsAt).toLocaleString("en-KE")}` : ""}</span></button>; })}</div>
          <label className="mt-3 block text-sm font-semibold">Quantity <select value={quantity} onChange={(e) => setQuantity(Number(e.target.value))} className="ml-3 rounded-lg border border-slate-200 px-3 py-2">{Array.from({ length: Math.min(10, remaining) }, (_, i) => i + 1).map((value) => <option key={value}>{value}</option>)}</select></label>
        </div>
        <div><h2 className="font-semibold text-slate-900">2. Attendee information</h2><div className="mt-3 grid gap-3 sm:grid-cols-2"><input className="ui-input" placeholder="Full name" value={attendee.name} onChange={(e) => setAttendee({ ...attendee, name: e.target.value })} /><input className="ui-input" type="email" placeholder="Email for ticket" value={attendee.email} onChange={(e) => setAttendee({ ...attendee, email: e.target.value })} /><input className="ui-input" placeholder="M-Pesa phone (254…)" value={attendee.phone} onChange={(e) => setAttendee({ ...attendee, phone: e.target.value })} /><input className="ui-input" placeholder="City or county (optional)" value={attendee.location} onChange={(e) => setAttendee({ ...attendee, location: e.target.value })} /></div></div>
        <div><h2 className="font-semibold text-slate-900">3. Pay securely</h2><div className="mt-3 grid grid-cols-2 gap-3">{["MPESA", "PESAPAL"].map((method) => <button key={method} onClick={() => setPaymentMethod(method)} className={`rounded-xl border p-3 font-semibold ${paymentMethod === method ? "border-emerald-500 bg-emerald-50" : "border-slate-200"}`}>{method === "MPESA" ? "M-Pesa" : "Pesapal"}</button>)}</div></div>
      </section>
      <aside className="h-fit rounded-2xl border border-slate-200 bg-slate-50 p-5 lg:sticky lg:top-6"><Ticket className="h-5 w-5 text-violet-600" /><h2 className="mt-3 font-bold text-slate-900">Order summary</h2><div className="mt-4 space-y-3 text-sm"><div className="flex justify-between"><span>{tier?.name || "Select a tier"} × {quantity}</span><span>KES {subtotal.toLocaleString()}</span></div>{discount > 0 && <div className="flex justify-between text-emerald-700"><span>Promo ({discount}%)</span><span>- KES {(subtotal - total).toLocaleString()}</span></div>}<div className="flex justify-between"><span>Service fees</span><span>KES 0</span></div><div className="flex justify-between border-t pt-3 text-base font-bold text-slate-900"><span>Total</span><span>KES {total.toLocaleString()}</span></div></div><div className="mt-4 flex gap-2"><input className="min-w-0 flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm" placeholder="Promo code" value={couponCode} onChange={(e) => { setCouponCode(e.target.value.toUpperCase()); setDiscount(0); }} /><button onClick={applyCoupon} className="rounded-lg border border-slate-200 bg-white px-3 text-sm font-bold">Apply</button></div><p className="mt-4 flex gap-2 text-xs text-slate-500"><LockKeyhole className="h-4 w-4 shrink-0" />No ticket is created until the payment provider confirms the payment. Duplicate callbacks are safely ignored.</p><button disabled={processing || !tier || remaining === 0} onClick={pay} className="mt-5 w-full rounded-xl bg-slate-900 px-4 py-3 font-semibold text-white disabled:opacity-50"><Smartphone className="mr-2 inline h-4 w-4" />{processing ? "Starting payment…" : `Pay KES ${total.toLocaleString()}`}</button><p className="mt-3 flex items-center gap-2 text-xs text-emerald-700"><CheckCircle2 className="h-4 w-4" />Ticket authenticity guaranteed</p></aside>
    </div>
  </main>;
}
