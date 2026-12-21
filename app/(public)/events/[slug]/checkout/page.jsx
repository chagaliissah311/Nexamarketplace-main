"use client";

import PaymentAvailability from "@/components/PaymentAvailability";
import { Suspense, useEffect, useRef, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { admissionTiers, isAuditionOnly } from "@/lib/eventTicketing";
import EventTicketSelector from "@/components/EventTicketSelector";
import { ticketAvailability } from "@/lib/ticketAvailability";
import { useUser } from "@clerk/nextjs";
import { CheckCircle2, ChevronLeft, LockKeyhole, Smartphone, Ticket } from "lucide-react";
import toast from "react-hot-toast";
import { signInHref } from "@/lib/authReturn";
import { PAYMENT_PROVIDER_LABELS } from "@/lib/paymentProviders";
import { usePaymentProviders } from "@/lib/usePaymentProviders";
import { captureAmbassadorReferral, getStoredAmbassadorReferral } from "@/lib/ambassadorReferralClient";
import { captureContestantReferral, getStoredContestantReferral } from "@/lib/contestantReferralClient";
import { buildEventCheckoutQuery, readEventCheckoutSelection } from "@/lib/eventPurchase";

function EventCheckoutContent() {
  const { slug } = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const referralCode = searchParams.get("ref");
  const { isSignedIn } = useUser();
  const { providers: paymentProviders, loading: providersLoading, error: providersError } = usePaymentProviders();
  const [event, setEvent] = useState(null);
  const [tierId, setTierId] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [attendee, setAttendee] = useState({ name: "", email: "", phone: "", location: "" });
  const [paymentMethod, setPaymentMethod] = useState("");
  const [couponCode, setCouponCode] = useState("");
  const [discount, setDiscount] = useState(0);
  const [ambassadorReferralCode, setAmbassadorReferralCode] = useState("");
  const [ambassadorPromoCode, setAmbassadorPromoCode] = useState("");
  const [ambassadorDiscount, setAmbassadorDiscount] = useState(0);
  const [ambassadorPromoValid, setAmbassadorPromoValid] = useState(false);
  const [contestantReferralCode, setContestantReferralCode] = useState("");
  const [contestantReferralValid, setContestantReferralValid] = useState(false);
  const [processing, setProcessing] = useState(false);
  const referralCapturePromise = useRef(Promise.resolve());
  const attendeeFormRef = useRef(null);
  useEffect(() => {
    if (!paymentProviders.includes(paymentMethod)) setPaymentMethod(paymentProviders[0] || "");
  }, [paymentMethod, paymentProviders]);

  const [loadError, setLoadError] = useState("");
  const guestCheckoutRequestId = useRef(null);
  useEffect(() => {
    if (!slug || !referralCode) {
      setAmbassadorReferralCode("");
      setAmbassadorPromoCode("");
      setAmbassadorPromoValid(false);
      referralCapturePromise.current = Promise.resolve();
      return;
    }
    let cancelled = false;
    setAmbassadorReferralCode("");
    setAmbassadorPromoCode("");
    setAmbassadorPromoValid(false);
    const ambassadorCapture = captureAmbassadorReferral(String(slug), referralCode).then((code) => {
      if (cancelled || !code) return;
      setAmbassadorReferralCode(code);
      setAmbassadorPromoCode(code);
      setAmbassadorPromoValid(true);
    });
    referralCapturePromise.current = Promise.all([
      ambassadorCapture,
      captureContestantReferral(String(slug), referralCode),
    ]).catch((error) => console.warn("Referral capture failed", error));
    return () => { cancelled = true; };
  }, [slug, referralCode]);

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
        const selection = readEventCheckoutSelection(window.location.search);
        setTierId(selection.tierId);
        setQuantity(selection.quantity);
      } catch (error) { if (!cancelled) setLoadError(error.message); }
    }
    load();
    return () => { cancelled = true; };
  }, [slug, router]);
  const tier = event?.ticketTiers?.find((item) => item.id === tierId);
  const isGroupBundle = Boolean(tier?.isGroupBundle);
  const availability = tier ? ticketAvailability(tier) : null;
  const remainingAdmissions = availability?.remaining ?? 50;
  const remaining = availability?.available
    ? isGroupBundle
      ? Math.min(5, Math.floor(remainingAdmissions / 5))
      : Math.min(10, remainingAdmissions)
    : 0;
  const quantityValid = Number.isInteger(quantity) && quantity >= 1 && quantity <= remaining;
  const subtotal = Number(tier?.price || 0) * (quantityValid ? quantity : 0);
  const total = Math.max(0, Math.round(subtotal * (1 - (discount + ambassadorDiscount) / 100) * 100) / 100);
  const ticketSelectionMessage = !tierId
    ? "Choose an available ticket type to continue."
    : !tier
      ? "This ticket type is no longer available. Choose another ticket."
      : !availability?.available
        ? `${tier.name} is ${availability.label.toLowerCase()}. Choose another ticket.`
        : "";

  useEffect(() => {
    const selectedTier = event?.ticketTiers?.find((item) => item.id === tierId);
    if (!selectedTier || !ticketAvailability(selectedTier).available) return;
    attendeeFormRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [tierId, event]);

  const backToEventParams = new URLSearchParams(searchParams.toString());
  backToEventParams.delete("quantity");
  if (tierId) backToEventParams.set("tier", tierId);
  else backToEventParams.delete("tier");
  const backToEventUrl = `/events/${encodeURIComponent(slug)}${backToEventParams.size ? `?${backToEventParams.toString()}` : ""}`;

  function updateCheckoutQuery(nextTierId, nextQuantity) {
    window.history.replaceState(
      null,
      "",
      `${window.location.pathname}${buildEventCheckoutQuery(window.location.search, { tierId: nextTierId, quantity: nextQuantity })}${window.location.hash}`,
    );
  }

  function selectTier(id) {
    const nextTier = event?.ticketTiers?.find((item) => item.id === id);
    if (!nextTier || !ticketAvailability(nextTier).available) return;
    if (nextTier.isGroupBundle) {
      setCouponCode("");
      setDiscount(0);
      setAmbassadorPromoCode(ambassadorReferralCode);
      setAmbassadorDiscount(0);
      setAmbassadorPromoValid(Boolean(ambassadorReferralCode));
    }
    setTierId(id);
    updateCheckoutQuery(id, quantity);
  }

  function selectQuantity(value) {
    const nextQuantity = Number(value);
    setQuantity(nextQuantity);
    updateCheckoutQuery(tierId, nextQuantity);
  }

  async function applyCoupon() {
    if (!couponCode.trim()) return toast.error("Enter a coupon code.");
    if (ambassadorDiscount > 0) return toast.error("Choose either the coupon or ambassador discount; they cannot be combined.");
    const response = await fetch("/api/coupons/validate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: couponCode }),
    });
    const payload = await response.json();
    if (!response.ok) return toast.error(payload.error || "Coupon code is invalid");
    setDiscount(Number(payload.coupon?.discount || payload.discount || 0));
    toast.success("Coupon applied.");
  }

  async function applyAmbassadorPromoCode() {
    if (!ambassadorPromoCode.trim()) return toast.error("Enter an ambassador code.");
    if (ambassadorReferralCode && ambassadorPromoCode.trim().toUpperCase() === ambassadorReferralCode) {
      setAmbassadorPromoValid(true);
      setAmbassadorDiscount(0);
      return toast.success("Ambassador referral recognized. Ticket price is unchanged.");
    }
    if (discount > 0) return toast.error("Choose either the coupon or ambassador discount; they cannot be combined.");
    const response = await fetch("/api/ambassadors/promo/validate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        eventId: event.id,
        code: ambassadorPromoCode,
        phone: attendee.phone,
        attendeeEmail: attendee.email,
        attendeePhone: attendee.phone,
      }),
    });
    const payload = await response.json();
    if (!response.ok || !payload.valid) {
      setAmbassadorPromoValid(false);
      setAmbassadorDiscount(0);
      return toast.error(payload.error || "Ambassador code is invalid for this event");
    }
    setAmbassadorPromoValid(true);
    const discountPercent = isGroupBundle ? 0 : Number(payload.discountPercent || 0);
    setAmbassadorDiscount(discountPercent);
    toast.success(isGroupBundle
      ? "Ambassador code recognized for commission attribution; bundle price is unchanged."
      : payload.discountPercent ? "Ambassador code applied." : "Ambassador code recognized.");
  }

  async function applyContestantReferralCode() {
    if (!contestantReferralCode.trim()) return toast.error("Enter a contestant code.");
    const valid = await captureContestantReferral(String(slug), contestantReferralCode);
    setContestantReferralValid(valid);
    if (valid) toast.success("Contestant code recorded. It does not change your ticket price.");
    else toast.error("Contestant code is invalid or inactive for this event.");
  }

  async function pay() {
    if (!tier || !ticketAvailability(tier).available) return toast.error("Choose an available ticket type.");
    if (!quantityValid) return toast.error("Choose a valid available ticket quantity.");
    if (!event?.productId || !attendee.name.trim() || !attendee.email.trim() || !attendee.phone.trim()) return toast.error("Complete the attendee and ticket details.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(attendee.email.trim())) return toast.error("Enter a valid email address for your ticket.");
    if (attendee.phone.trim().length < 7 || attendee.phone.trim().length > 40) return toast.error("Enter a valid payment phone number.");
    if (!paymentProviders.includes(paymentMethod)) return toast.error("Choose an available payment method.");
    setProcessing(true);
    try {
      await referralCapturePromise.current;
      const checkoutRequestId = isSignedIn
        ? crypto.randomUUID()
        : guestCheckoutRequestId.current || (guestCheckoutRequestId.current = crypto.randomUUID());
      const tracking = new URLSearchParams(window.location.search);
      const orderResponse = await fetch("/api/order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: [{ productId: event.productId, quantity, ticketTierId: tier.id, attendeeData: attendee }],
          paymentMethod,
          paymentPhone: attendee.phone,
          checkoutRequestId: checkoutRequestId,
          guestContact: attendee,
          couponCode: couponCode || undefined,
          ambassadorPromoCode: ambassadorPromoCode && ambassadorPromoCode.trim().toUpperCase() !== ambassadorReferralCode
            ? ambassadorPromoCode
            : undefined,
          referralTokenFallback: getStoredAmbassadorReferral() || undefined,
          contestantReferralTokenFallback: getStoredContestantReferral() || undefined,
          marketingSource: tracking.get("utm_source"),
          marketingMedium: tracking.get("utm_medium"),
          marketingCampaign: tracking.get("utm_campaign"),
        }),
      });
      const orderPayload = await orderResponse.json();
      if (!orderResponse.ok) throw new Error(orderPayload.error || "Checkout could not be created");
      if (orderPayload.guestAccessEmailSent === false) {
        toast.error("Checkout is ready, but the private access email could not be sent. Keep this browser open to retrieve your ticket.");
      }
      if (orderPayload.ambassadorPromoIgnored) toast.error("The ambassador code could not be applied. Checkout continued.");
      const orderIds = orderPayload.orders.map((order) => order.id);
      if (paymentMethod !== "PAYHERO") throw new Error("Choose a supported payment method.");
      const response = await fetch("/api/payhero/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderIds, phone: attendee.phone }),
      });
      const payload = await response.json();
      const checkoutUrl = payload.statusUrl || payload.redirectUrl;
      if (!response.ok || !checkoutUrl) throw new Error(payload.error || `${PAYMENT_PROVIDER_LABELS[paymentMethod]} could not be started`);
      toast.success(`Confirm the ${PAYMENT_PROVIDER_LABELS[paymentMethod]} payment prompt on your phone. Your ticket is issued only after payment is confirmed.`);
      router.push(checkoutUrl);
    } catch (error) { toast.error(error.message); } finally { setProcessing(false); }
  }

  if (loadError) return <div role="alert" className="mx-auto max-w-3xl px-4 py-16">{loadError} <Link href={`/events/${slug}`} className="underline">Back to event</Link></div>;
  if (!event) return <div className="mx-auto max-w-3xl px-4 py-16 text-slate-500">Loading ticket checkout...</div>;
  return <main className="mx-auto max-w-6xl px-4 py-10 text-slate-700">
    <Link href={backToEventUrl} className="inline-flex items-center gap-2 text-sm font-semibold"><ChevronLeft className="h-4 w-4" />Back to event</Link>
    <div className="mt-5"><EventTicketSelector event={event} selectedId={tierId} onSelect={selectTier} /></div>
    {ticketSelectionMessage && <p role="status" className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{ticketSelectionMessage}</p>}
    <div className="mt-5 grid gap-6 lg:grid-cols-[1.3fr_.7fr]">
      <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div><p className="text-xs font-semibold uppercase tracking-widest text-violet-600">Secure checkout</p><h1 className="mt-2 text-2xl font-bold text-slate-900">{event.title}</h1><p className="mt-1 text-sm text-slate-500">1. Ticket & quantity -&gt; 2. Attendee -&gt; 3. Payment -&gt; 4. Confirmation</p></div>
        {!isSignedIn && <p className="rounded-lg bg-slate-50 p-3 text-sm text-slate-600">You can check out as a guest. <Link className="font-semibold underline" href={signInHref(`/events/${encodeURIComponent(slug)}/checkout`)}>Sign in instead</Link></p>}
        <div><h2 className="font-semibold text-slate-900">1. Ticket quantity</h2>
          <label className="mt-3 block text-sm font-semibold">{isGroupBundle ? "Bundles" : "Quantity"} <select aria-label={isGroupBundle ? "Bundle quantity" : "Ticket quantity"} value={quantityValid ? quantity : ""} onChange={(e) => selectQuantity(e.target.value)} className="ml-3 rounded-lg border border-slate-200 px-3 py-2"><option value="" disabled>Choose quantity</option>{Array.from({ length: remaining }, (_, i) => i + 1).map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
          {isGroupBundle && <p className="mt-2 text-sm text-slate-600">Group Bundle — Buy 4 Get 1 Free. Each bundle includes 5 separate passes; total passes: {quantityValid ? quantity * 5 : 0}.</p>}
          {tier && availability?.available && !quantityValid && <p role="alert" className="mt-2 text-sm text-rose-700">Choose a quantity between 1 and {remaining} {isGroupBundle ? "bundles" : "tickets"} for this ticket.</p>}
        </div>
        <div ref={attendeeFormRef} aria-labelledby="attendee-information-heading" className="scroll-mt-6">
          <h2 id="attendee-information-heading" className="font-semibold text-slate-900">2. Attendee information</h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <input className="ui-input" aria-label="Full name" autoComplete="name" required placeholder="Full name" value={attendee.name} onChange={(e) => setAttendee({ ...attendee, name: e.target.value })} />
            <input className="ui-input" aria-label="Email for ticket" autoComplete="email" required type="email" placeholder="Email for ticket" value={attendee.email} onChange={(e) => setAttendee({ ...attendee, email: e.target.value })} />
            <input className="ui-input" aria-label="Payment phone" autoComplete="tel" required type="tel" placeholder="Payment phone (254...)" value={attendee.phone} onChange={(e) => setAttendee({ ...attendee, phone: e.target.value })} />
            <input className="ui-input" aria-label="City or county (optional)" autoComplete="address-level2" placeholder="City or county (optional)" value={attendee.location} onChange={(e) => setAttendee({ ...attendee, location: e.target.value })} />
          </div>
        </div>
        <div><h2 className="font-semibold text-slate-900">3. Pay securely</h2><div className="mt-3 flex flex-wrap gap-3">{paymentProviders.map((provider) => <button key={provider} type="button" onClick={() => setPaymentMethod(provider)} className={`rounded-xl border p-3 font-semibold ${paymentMethod === provider ? "border-emerald-500 bg-emerald-50 text-emerald-800" : "border-slate-200"}`}>{PAYMENT_PROVIDER_LABELS[provider] || provider}</button>)}</div>
          {providersLoading && <p role="status" className="mt-2 text-sm text-slate-500">Loading available payment methods…</p>}
          {providersError && <p role="alert" className="mt-2 text-sm text-rose-700">{providersError}</p>}
          {!providersLoading && !providersError && !paymentProviders.length && <p role="alert" className="mt-2 text-sm text-rose-700">No payment methods are currently available. Please try again later.</p>}
        </div>
      </section>
      <aside className="h-fit rounded-2xl border border-slate-200 bg-slate-50 p-5 lg:sticky lg:top-6">
        <Ticket className="h-5 w-5 text-violet-600" />
        <h2 className="mt-3 font-bold text-slate-900">Order summary</h2>
        <div className="mt-4 space-y-3 text-sm">
          <div className="flex justify-between"><span>{tier?.name || "Select a tier"} x {quantity}</span><span>KES {subtotal.toLocaleString()}</span></div>
          {discount > 0 && <div className="flex justify-between text-emerald-700"><span>Coupon ({discount}%)</span><span>- KES {(subtotal * discount / 100).toLocaleString()}</span></div>}
          {ambassadorDiscount > 0 && <div className="flex justify-between text-emerald-700"><span>Ambassador discount ({ambassadorDiscount}%)</span><span>- KES {(subtotal * ambassadorDiscount / 100).toLocaleString()}</span></div>}
          <div className="flex justify-between"><span>Service fees</span><span>KES 0</span></div>
          <div className="flex justify-between border-t pt-3 text-base font-bold text-slate-900"><span>Total</span><span>KES {total.toLocaleString()}</span></div>
        </div>
        <div className="mt-4 space-y-3">
          <div className="flex gap-2">
            <input
              className="min-w-0 flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm"
              placeholder="Coupon code"
              value={couponCode}
              disabled={isGroupBundle}
              onChange={(e) => { setCouponCode(e.target.value.toUpperCase()); setDiscount(0); }}
            />
            <button disabled={isGroupBundle} onClick={applyCoupon} className="rounded-lg border border-slate-200 bg-white px-3 text-sm font-bold disabled:opacity-50">Apply</button>
          </div>
          <div>
            <label htmlFor="ambassador-promo-code" className="mb-1 block text-sm font-semibold">Ambassador / promo code</label>
            <div className="flex gap-2">
              <input
                id="ambassador-promo-code"
                className="min-w-0 flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm"
                value={ambassadorPromoCode}
                onChange={(e) => {
                  setAmbassadorPromoCode(e.target.value.toUpperCase());
                  setAmbassadorDiscount(0);
                  setAmbassadorPromoValid(false);
                }}
              />
              <button onClick={applyAmbassadorPromoCode} className="rounded-lg border border-slate-200 bg-white px-3 text-sm font-bold">Apply</button>
            </div>
            {ambassadorPromoValid && <p className="mt-1 text-xs text-emerald-700">{ambassadorDiscount ? "Ambassador discount applied." : "Ambassador attribution code recognized."}</p>}
          </div>
          <div>
            <label htmlFor="contestant-referral-code" className="mb-1 block text-sm font-semibold">Contestant referral code</label>
            <div className="flex gap-2">
              <input
                id="contestant-referral-code"
                className="min-w-0 flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm"
                value={contestantReferralCode}
                onChange={(e) => { setContestantReferralCode(e.target.value.toUpperCase()); setContestantReferralValid(false); }}
              />
              <button onClick={applyContestantReferralCode} className="rounded-lg border border-slate-200 bg-white px-3 text-sm font-bold">Apply</button>
            </div>
            {contestantReferralValid && <p className="mt-1 text-xs text-emerald-700">Contestant referral recorded. Ticket price is unchanged.</p>}
          </div>
        </div>
        <p className="mt-4 flex gap-2 text-xs text-slate-500"><LockKeyhole className="h-4 w-4 shrink-0" />Your tickets are issued once payment is confirmed and sent to your email.</p>
        <PaymentAvailability>
        <button disabled={processing || providersLoading || Boolean(providersError) || !paymentMethod || !tier || !availability?.available || !quantityValid} onClick={pay} className="mt-5 w-full rounded-xl bg-slate-900 px-4 py-3 font-semibold text-white disabled:opacity-50">
            <Smartphone className="mr-2 inline h-4 w-4" />{processing ? "Starting payment..." : `Pay KES ${total.toLocaleString()} with ${PAYMENT_PROVIDER_LABELS[paymentMethod] || "payment method"}`}
          </button>
        </PaymentAvailability>
        <p className="mt-3 flex items-center gap-2 text-xs text-emerald-700"><CheckCircle2 className="h-4 w-4" />Ticket authenticity guaranteed</p>
      </aside>
    </div>
  </main>;
}

export default function EventCheckoutPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-3xl px-4 py-16 text-slate-500">Loading secure checkout...</div>}>
      <EventCheckoutContent />
    </Suspense>
  );
}
