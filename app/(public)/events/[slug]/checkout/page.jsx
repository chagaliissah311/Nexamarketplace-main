"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { BadgeCheck, CheckCircle2, ChevronLeft, Crown, Flame, Gift, LockKeyhole, MapPin, Music, ShieldCheck, Smartphone, Ticket, Utensils, Users } from "lucide-react";
import toast from "react-hot-toast";
import { checkoutDestination } from "@/lib/checkoutDestination";

function benefitIcon(value) {
  const text = String(value || "").toLowerCase();
  if (/vip|honour|premium|backstage/.test(text)) return Crown;
  if (/meal|food|drink|catering/.test(text)) return Utensils;
  if (/seat|section|reserved|front/.test(text)) return MapPin;
  if (/music|live|performance|artist/.test(text)) return Music;
  if (/gift|merch|goodie/.test(text)) return Gift;
  if (/secure|guarantee|verified/.test(text)) return ShieldCheck;
  if (/entry|admission|access/.test(text)) return BadgeCheck;
  return Ticket;
}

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

  if (!event) return <div className="mx-auto max-w-3xl px-4 py-16 text-slate-500">Loading secure checkout...</div>;
  return <main className="mx-auto max-w-5xl px-4 py-10 text-slate-700">
    <Link href={`/events/${slug}`} className="inline-flex items-center gap-2 text-sm font-semibold"><ChevronLeft className="h-4 w-4" />Back to event</Link>
    <div className="mt-5 grid gap-6 lg:grid-cols-[1.3fr_.7fr]">
      <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div><p className="text-xs font-semibold uppercase tracking-widest text-violet-600">Secure checkout</p><h1 className="mt-2 text-2xl font-bold text-slate-900">{event.title}</h1><p className="mt-1 text-sm text-slate-500">1. Ticket & quantity -&gt; 2. Attendee -&gt; 3. Payment -&gt; 4. Confirmation</p></div>
        <div><h2 className="font-semibold text-slate-900">1. Select your ticket</h2><div className="mt-4 grid gap-4 sm:grid-cols-2">{event.ticketTiers.map((item, index) => { const capacity = item.capacity == null ? null : Number(item.capacity); const left = capacity == null ? null : Math.max(capacity - Number(item.soldCount || 0), 0); const unavailable = left === 0 || (item.saleEndsAt && new Date(item.saleEndsAt) <= new Date()); const selected = tierId === item.id; const accent = ["bg-[#f4c95d]", "bg-[#f28d70]", "bg-[#83c9bc]"][index % 3]; const benefits = Array.isArray(item.benefits) ? item.benefits.filter(Boolean).slice(0, 2) : []; const benefitText = benefits.length ? benefits.join(" - ") : "Access to the event and secure QR entry"; const BenefitIcon = benefitIcon(benefitText); const isPopular = item.name?.toLowerCase() === "regular" || index === 1; const isLimited = left != null && left <= 20 && !unavailable; const soldPercent = capacity ? Math.min(100, Math.max(0, ((capacity - left) / capacity) * 100)) : 0; return <button type="button" disabled={unavailable} onClick={() => { setTierId(item.id); setQuantity(1); }} key={item.id} className={`group relative overflow-hidden rounded-[1.25rem] border-2 p-5 text-left transition duration-200 ${selected ? "border-slate-950 shadow-[0_10px_0_0_#111827] -translate-y-1" : "border-slate-200 shadow-sm hover:-translate-y-1 hover:border-slate-400 hover:shadow-md"} ${unavailable ? "cursor-not-allowed opacity-50" : ""}`}><span className={`absolute right-0 top-0 h-24 w-24 translate-x-8 -translate-y-8 rounded-full ${accent}`} />{(isPopular || isLimited) && <span className="absolute left-4 top-4 z-10 flex items-center gap-1 rounded-full bg-slate-950 px-2.5 py-1 text-[9px] font-black uppercase tracking-widest text-white">{isLimited ? <Flame className="h-3 w-3 text-[#f4c95d]" /> : <BadgeCheck className="h-3 w-3 text-[#f4c95d]" />}{isLimited ? "Limited" : "Popular"}</span>}<span className="relative flex items-start justify-between gap-4"><span className={isPopular || isLimited ? "pt-7" : ""}><span className="block text-[10px] font-bold uppercase tracking-[0.22em] text-slate-500">{item.description || "General admission"}</span><strong className="mt-2 block text-2xl font-black tracking-tight text-slate-950">{item.name}</strong></span><span className={`flex min-w-20 flex-col items-center rounded-xl px-3 py-2 ${accent} text-slate-950`}><span className="text-[10px] font-bold uppercase tracking-widest">KES</span><span className="text-2xl font-black leading-none">{Number(item.price).toLocaleString()}</span></span></span><span className="relative mt-5 flex min-h-10 items-start gap-2 text-sm leading-5 text-slate-700"><BenefitIcon className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />{benefitText}</span>{capacity != null && <span className="relative mt-4 block"><span className="mb-1 flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-500"><span className="flex items-center gap-1"><Users className="h-3 w-3" />Availability</span><span>{left} left</span></span><span className="block h-1.5 overflow-hidden rounded-full bg-slate-200"><span className="block h-full rounded-full bg-slate-950 transition-all" style={{ width: `${soldPercent}%` }} /></span></span>}<span className="relative mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-950/10 pt-3 text-[11px] font-bold uppercase tracking-wider text-slate-600"><span>{item.saleEndsAt ? `Ends ${new Date(item.saleEndsAt).toLocaleDateString("en-KE", { day: "numeric", month: "short" })}` : "On sale now"}</span><span>{unavailable ? "Sold out" : left == null ? "Available" : `${left} left`}</span></span>{selected && <span className="absolute bottom-3 right-3 rounded-full bg-slate-950 px-2.5 py-1 text-[10px] font-bold uppercase tracking-widest text-white">Selected</span>}</button>; })}</div>
          <label className="mt-3 block text-sm font-semibold">Quantity <select value={quantity} onChange={(e) => setQuantity(Number(e.target.value))} className="ml-3 rounded-lg border border-slate-200 px-3 py-2">{Array.from({ length: Math.min(10, remaining) }, (_, i) => i + 1).map((value) => <option key={value}>{value}</option>)}</select></label>
        </div>
        <div><h2 className="font-semibold text-slate-900">2. Attendee information</h2><div className="mt-3 grid gap-3 sm:grid-cols-2"><input className="ui-input" placeholder="Full name" value={attendee.name} onChange={(e) => setAttendee({ ...attendee, name: e.target.value })} /><input className="ui-input" type="email" placeholder="Email for ticket" value={attendee.email} onChange={(e) => setAttendee({ ...attendee, email: e.target.value })} /><input className="ui-input" placeholder="M-Pesa phone (254...)" value={attendee.phone} onChange={(e) => setAttendee({ ...attendee, phone: e.target.value })} /><input className="ui-input" placeholder="City or county (optional)" value={attendee.location} onChange={(e) => setAttendee({ ...attendee, location: e.target.value })} /></div></div>
        <div><h2 className="font-semibold text-slate-900">3. Pay securely</h2><div className="mt-3 grid grid-cols-2 gap-3">{["MPESA", "PESAPAL"].map((method) => <button key={method} onClick={() => setPaymentMethod(method)} className={`rounded-xl border p-3 font-semibold ${paymentMethod === method ? "border-emerald-500 bg-emerald-50" : "border-slate-200"}`}>{method === "MPESA" ? "M-Pesa" : "Pesapal"}</button>)}</div></div>
      </section>
      <aside className="h-fit rounded-2xl border border-slate-200 bg-slate-50 p-5 lg:sticky lg:top-6"><Ticket className="h-5 w-5 text-violet-600" /><h2 className="mt-3 font-bold text-slate-900">Order summary</h2><div className="mt-4 space-y-3 text-sm"><div className="flex justify-between"><span>{tier?.name || "Select a tier"} x {quantity}</span><span>KES {subtotal.toLocaleString()}</span></div>{discount > 0 && <div className="flex justify-between text-emerald-700"><span>Promo ({discount}%)</span><span>- KES {(subtotal - total).toLocaleString()}</span></div>}<div className="flex justify-between"><span>Service fees</span><span>KES 0</span></div><div className="flex justify-between border-t pt-3 text-base font-bold text-slate-900"><span>Total</span><span>KES {total.toLocaleString()}</span></div></div><div className="mt-4 flex gap-2"><input className="min-w-0 flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm" placeholder="Promo code" value={couponCode} onChange={(e) => { setCouponCode(e.target.value.toUpperCase()); setDiscount(0); }} /><button onClick={applyCoupon} className="rounded-lg border border-slate-200 bg-white px-3 text-sm font-bold">Apply</button></div><p className="mt-4 flex gap-2 text-xs text-slate-500"><LockKeyhole className="h-4 w-4 shrink-0" />No ticket is created until the payment provider confirms the payment. Duplicate callbacks are safely ignored.</p><button disabled={processing || !tier || remaining === 0} onClick={pay} className="mt-5 w-full rounded-xl bg-slate-900 px-4 py-3 font-semibold text-white disabled:opacity-50"><Smartphone className="mr-2 inline h-4 w-4" />{processing ? "Starting payment..." : `Pay KES ${total.toLocaleString()}`}</button><p className="mt-3 flex items-center gap-2 text-xs text-emerald-700"><CheckCircle2 className="h-4 w-4" />Ticket authenticity guaranteed</p></aside>
    </div>
  </main>;
}
