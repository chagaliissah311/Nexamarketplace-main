"use client";

import PaymentAvailability from "@/components/PaymentAvailability";
import { useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { admissionTiers, isAuditionOnly } from "@/lib/eventTicketing";
import EventTicketSelector from "@/components/EventTicketSelector";
import { ticketAvailability } from "@/lib/ticketAvailability";
import { useUser } from "@clerk/nextjs";
import { signInHref } from "@/lib/authReturn";
import { CheckCircle2, ChevronLeft, LockKeyhole, Smartphone, Ticket } from "lucide-react";
import toast from "react-hot-toast";
import { checkoutDestination } from "@/lib/checkoutDestination";
import { ENABLED_PAYMENT_PROVIDERS, PAYMENT_PROVIDER_LABELS } from "@/lib/paymentProviders";

export default function EventCheckoutPage() {
  const { slug } = useParams();
  const router = useRouter();
  const { isLoaded, isSignedIn } = useUser();
  useEffect(() => {
    if (isLoaded && !isSignedIn) router.replace(signInHref(`${window.location.pathname}${window.location.search}${window.location.hash}`));
  }, [isLoaded, isSignedIn, router]);
  const [event, setEvent] = useState(null);
  const [tierId, setTierId] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [attendee, setAttendee] = useState({ name: "", email: "", phone: "", location: "" });
  const [paymentMethod, setPaymentMethod] = useState("PESAPAL");
  const [couponCode, setCouponCode] = useState("");
  const [discount, setDiscount] = useState(0);
  const [processing, setProcessing] = useState(false);

  const [loadError, setLoadError] = useState("");
  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const response = await fetch(`/api/events?slug=${encodeURIComponent(slug)}`);
        const payload = await response.json();
        if (!response.ok || !payload.event) throw new Error(payload.error || "Unable to load tickets.");
        if (cancelled) return;
        if (isAuditionOnly(payload.event)) {
          router.replace(`/events/${encodeURIComponent(slug)}#audition-application`);
          return;
        }
        setEvent({ ...payload.event, ticketTiers: admissionTiers(payload.event) });
        const requested = new URLSearchParams(window.location.search).get("tier");
        const tiers = admissionTiers(payload.event);
        setTierId(tiers.find((item) => item.id === requested && ticketAvailability(item).available)?.id || tiers.find((item) => ticketAvailability(item).available)?.id || "");
      } catch (error) { if (!cancelled) setLoadError(error.message); }
    }
    load();
    return () => { cancelled = true; };
  }, [slug, router]);
  const tier = event?.ticketTiers?.find((item) => item.id === tierId);
  const availability = tier ? ticketAvailability(tier) : null;
  const remaining = availability?.available ? Math.min(10, availability.remaining ?? 10) : 0;
  const subtotal = useMemo(() => Number(tier?.price || 0) * quantity, [tier, quantity]);
  const total = Math.max(0, Math.round(subtotal * (1 - discount / 100) * 100) / 100);

  async function applyCoupon() { const response = await fetch("/api/coupons/validate", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code: couponCode }) }); const payload = await response.json(); if (!response.ok) return toast.error(payload.error || "Promo code is invalid"); setDiscount(Number(payload.coupon?.discount || payload.discount || 0)); toast.success("Promo code applied."); }

  async function pay() {
    if (!isLoaded || !isSignedIn) return;
    if (!tier || !ticketAvailability(tier).available || quantity > remaining) return toast.error("This ticket is no longer available in that quantity. Choose another ticket.");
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
      if (paymentMethod === "PAYHERO") {
        const response = await fetch("/api/payhero/checkout", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ orderIds, phone: attendee.phone }) });
        const payload = await response.json();
        if (!response.ok || !payload.redirectUrl) throw new Error(payload.error || "PayHero could not be started");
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

  if (loadError) return <div role="alert" className="mx-auto max-w-3xl px-4 py-16">{loadError} <Link href={`/events/${slug}`} className="underline">Back to event</Link></div>;
  if (!event || !isLoaded || !isSignedIn) return <div className="mx-auto max-w-3xl px-4 py-16 text-slate-500">Loading secure checkout...</div>;
  return <main className="mx-auto max-w-6xl px-4 py-10 text-slate-700">
    <Link href={`/events/${slug}`} className="inline-flex items-center gap-2 text-sm font-semibold"><ChevronLeft className="h-4 w-4" />Back to event</Link>
    <div className="mt-5"><EventTicketSelector event={event} selectedId={tierId} onSelect={(id) => { setTierId(id); setQuantity(1); }} /></div>
    <div className="mt-5 grid gap-6 lg:grid-cols-[1.3fr_.7fr]">
      <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div><p className="text-xs font-semibold uppercase tracking-widest text-violet-600">Secure checkout</p><h1 className="mt-2 text-2xl font-bold text-slate-900">{event.title}</h1><p className="mt-1 text-sm text-slate-500">1. Ticket & quantity -&gt; 2. Attendee -&gt; 3. Payment -&gt; 4. Confirmation</p></div>
        <div><h2 className="font-semibold text-slate-900">1. Ticket quantity</h2>
          <label className="mt-3 block text-sm font-semibold">Quantity <select value={quantity} onChange={(e) => setQuantity(Number(e.target.value))} className="ml-3 rounded-lg border border-slate-200 px-3 py-2">{Array.from({ length: Math.min(10, remaining) }, (_, i) => i + 1).map((value) => <option key={value}>{value}</option>)}</select></label>
        </div>
        <div><h2 className="font-semibold text-slate-900">2. Attendee information</h2><div className="mt-3 grid gap-3 sm:grid-cols-2"><input className="ui-input" placeholder="Full name" value={attendee.name} onChange={(e) => setAttendee({ ...attendee, name: e.target.value })} /><input className="ui-input" type="email" placeholder="Email for ticket" value={attendee.email} onChange={(e) => setAttendee({ ...attendee, email: e.target.value })} /><input className="ui-input" placeholder="Payment phone (254...)" value={attendee.phone} onChange={(e) => setAttendee({ ...attendee, phone: e.target.value })} /><input className="ui-input" placeholder="City or county (optional)" value={attendee.location} onChange={(e) => setAttendee({ ...attendee, location: e.target.value })} /></div></div>
        <div><h2 className="font-semibold text-slate-900">3. Pay securely</h2><div className="mt-3 flex flex-wrap gap-3">{ENABLED_PAYMENT_PROVIDERS.map((provider) => <button key={provider} type="button" onClick={() => setPaymentMethod(provider)} className={`rounded-xl border p-3 font-semibold ${paymentMethod === provider ? "border-emerald-500 bg-emerald-50 text-emerald-800" : "border-slate-200"}`}>{PAYMENT_PROVIDER_LABELS[provider] || provider}</button>)}</div></div>
      </section>
      <aside className="h-fit rounded-2xl border border-slate-200 bg-slate-50 p-5 lg:sticky lg:top-6"><Ticket className="h-5 w-5 text-violet-600" /><h2 className="mt-3 font-bold text-slate-900">Order summary</h2><div className="mt-4 space-y-3 text-sm"><div className="flex justify-between"><span>{tier?.name || "Select a tier"} x {quantity}</span><span>KES {subtotal.toLocaleString()}</span></div>{discount > 0 && <div className="flex justify-between text-emerald-700"><span>Promo ({discount}%)</span><span>- KES {(subtotal - total).toLocaleString()}</span></div>}<div className="flex justify-between"><span>Service fees</span><span>KES 0</span></div><div className="flex justify-between border-t pt-3 text-base font-bold text-slate-900"><span>Total</span><span>KES {total.toLocaleString()}</span></div></div><div className="mt-4 flex gap-2"><input className="min-w-0 flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm" placeholder="Promo code" value={couponCode} onChange={(e) => { setCouponCode(e.target.value.toUpperCase()); setDiscount(0); }} /><button onClick={applyCoupon} className="rounded-lg border border-slate-200 bg-white px-3 text-sm font-bold">Apply</button></div><p className="mt-4 flex gap-2 text-xs text-slate-500"><LockKeyhole className="h-4 w-4 shrink-0" />Your tickets are issued once payment is confirmed and sent to your email.</p><PaymentAvailability><button disabled={processing || !tier || remaining === 0 || quantity > remaining} onClick={pay} className="mt-5 w-full rounded-xl bg-slate-900 px-4 py-3 font-semibold text-white disabled:opacity-50"><Smartphone className="mr-2 inline h-4 w-4" />{processing ? "Starting payment..." : `Pay KES ${total.toLocaleString()}`}</button></PaymentAvailability><p className="mt-3 flex items-center gap-2 text-xs text-emerald-700"><CheckCircle2 className="h-4 w-4" />Ticket authenticity guaranteed</p></aside>
    </div>
  </main>;
}
