'use client';

import { PAYMENT_MAINTENANCE_ENABLED } from "@/lib/paymentMaintenance";
import PaymentAvailability from "@/components/PaymentAvailability";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useAuth } from "@clerk/nextjs";
import { ArrowRight, Check, CircleAlert, PartyPopper, Smartphone } from "lucide-react";
import { calculateFundraisingDonationFees } from "@/lib/fundraisingDonationFees.shared.js";
import { useFundraisingPreferences } from "./FundraisingPreferences";

const presets = [100, 500, 1000, 2500];

function formatKes(cents, locale = "en") {
  return new Intl.NumberFormat(locale === "sw" ? "sw-KE" : "en-KE", { maximumFractionDigits: 0 }).format(Number(cents || 0) / 100);
}

function formatKenyanPhone(value) {
  const digits = value.replace(/\D/g, "");
  const international = digits.startsWith("254");
  const national = international
    ? digits.slice(3, 12)
    : /^[17]/.test(digits)
      ? `0${digits.slice(0, 9)}`
      : digits.slice(0, 10);
  const prefix = international ? "+254 " : "";
  const groups = international ? [national.slice(0, 3), national.slice(3, 6), national.slice(6, 9)] : [national.slice(0, 4), national.slice(4, 7), national.slice(7, 10)];
  return prefix + groups.filter(Boolean).join(" ");
}

function ConfettiMark() {
  return <div className="relative mx-auto grid size-16 place-items-center rounded-full bg-emerald-100 text-emerald-800"><PartyPopper size={30} aria-hidden="true" /><span className="absolute -right-1 -top-1 size-2 rounded-full bg-amber-400" /><span className="absolute -left-1 top-2 size-2 rounded-full bg-rose-400" /><span className="absolute bottom-0 right-2 size-2 rounded-full bg-sky-400" /></div>;
}

export default function CampaignDonateForm({ campaignId, slug, feeConfig, initialDonationId = null }) {
  const { t, locale } = useFundraisingPreferences();
  const { isLoaded, isSignedIn } = useAuth();
  const [amount, setAmount] = useState("500");
  const [paymentProvider, setPaymentProvider] = useState("mpesa");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [donorMessage, setDonorMessage] = useState("");
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [coverFees, setCoverFees] = useState(false);
  const [showInLeaderboard, setShowInLeaderboard] = useState(false);
  const [smsConsent, setSmsConsent] = useState(false);
  const [campaignUpdatesConsent, setCampaignUpdatesConsent] = useState(false);
  const [isMonthly, setIsMonthly] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [phase, setPhase] = useState(initialDonationId ? "waiting" : "form");
  const [donationId, setDonationId] = useState(initialDonationId);
  const [statusMessage, setStatusMessage] = useState("");
  const [error, setError] = useState("");
  const idempotencyKey = useRef(null);
  const quote = calculateFundraisingDonationFees({
    amountCents: Math.max(0, Number(amount) || 0) * 100,
    paymentProvider,
    coverFees,
    config: feeConfig,
  });

  useEffect(() => {
    if (phase !== "waiting" || !donationId) return undefined;
    let active = true;
    let timeoutId;

    async function checkStatus() {
      try {
        const response = await fetch(`/api/fundraising/donations/${encodeURIComponent(donationId)}`, { cache: "no-store" });
        if (!response.ok) throw new Error("Status check unavailable");
        const donation = await response.json();
        if (!active) return;
        if (["mpesa", "pesapal", "payhero"].includes(donation.paymentProvider)) setPaymentProvider(donation.paymentProvider);
        if (donation.status === "confirmed") {
          setPhase("success");
          return;
        }
        if (["failed", "refunded"].includes(donation.status)) {
          setPhase("failure");
          return;
        }
        setStatusMessage("We’re checking with your payment provider. Please approve the prompt if it is still open.");
      } catch {
        if (active) setStatusMessage("Still checking securely. Keep this page open; we’ll update it when the provider confirms.");
      }

      if (active) timeoutId = window.setTimeout(checkStatus, 3000);
    }

    checkStatus();
    return () => {
      active = false;
      window.clearTimeout(timeoutId);
    };
  }, [donationId, phase]);

  async function startDonation(event) {
    event.preventDefault();
    if (PAYMENT_MAINTENANCE_ENABLED) return;
    setError("");
    const amountKes = Number(amount);
    if (!Number.isSafeInteger(amountKes) || amountKes < 10 || amountKes > 10_000_000) {
      setError("Enter a whole amount between KES 10 and KES 10,000,000.");
      return;
    }
    if (["mpesa", "payhero"].includes(paymentProvider) && !phone.trim()) {
      setError(`Enter the ${paymentProvider === "payhero" ? "PayHero" : "M-Pesa"} number to receive the payment prompt.`);
      return;
    }
    if (paymentProvider === "pesapal" && !email.trim() && !phone.trim()) {
      setError("Add an email address or phone number for checkout.");
      return;
    }
    if (smsConsent && !phone.trim()) {
      setError("Add a phone number to receive the SMS confirmation.");
      return;
    }
    if (campaignUpdatesConsent && !email.trim()) {
      setError("Add an email address to receive campaign updates.");
      return;
    }

    setIsSubmitting(true);
    try {
      idempotencyKey.current ||= window.crypto.randomUUID();
      const isRecurring = paymentProvider === "mpesa" && isMonthly;
      const endpoint = isRecurring ? "/api/fundraising/recurring" : paymentProvider === "mpesa" ? "/api/fundraising/donations" : paymentProvider === "payhero" ? "/api/payhero/fundraising/checkout" : "/api/fundraising/donations/pesapal";
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Idempotency-Key": idempotencyKey.current },
        body: JSON.stringify({
          campaignId,
          amountCents: amountKes * 100,
          donorName: null,
          donorEmail: email.trim() || null,
          donorMessage: donorMessage.trim() || null,
          isAnonymous,
          coverFees,
          showInLeaderboard: showInLeaderboard && !isAnonymous,
          ...(!isRecurring && smsConsent ? { smsConsent: true } : {}),
          ...(!isRecurring && campaignUpdatesConsent ? { campaignUpdatesConsent: true } : {}),
          ...(phone.trim() ? { phone: phone.trim() } : {}),
        }),
      });
      const result = await response.json();
      if (!response.ok) {
        if (result.donationId) {
          setDonationId(result.donationId);
          setPhase("waiting");
          setStatusMessage("Your payment request is being checked. Please do not submit another payment.");
          return;
        }
        throw new Error(result.error || "Donation checkout could not be started.");
      }

      if (paymentProvider === "pesapal" && result.redirectUrl) {
        window.location.assign(result.redirectUrl);
        return;
      }
      if (!result.donationId) throw new Error("Payment started but a status reference was not returned. Please contact support before trying again.");
      setDonationId(result.donationId);
      setPhase("waiting");
      setStatusMessage(paymentProvider === "pesapal" ? "Waiting for Pesapal to verify your payment." : `A ${paymentProvider === "payhero" ? "PayHero" : "M-Pesa"} payment prompt has been sent to your phone. Approve it to complete your donation.`);
    } catch (caughtError) {
      setError(caughtError.message || "Donation checkout could not be started.");
    } finally {
      setIsSubmitting(false);
    }
  }

  function retryDonation() {
    idempotencyKey.current = null;
    setDonationId(null);
    setStatusMessage("");
    setError("");
    setPhase("form");
  }

  return (
    <section id="donate" data-testid="campaign-donation-form" data-campaign-id={campaignId} aria-label={t("supportCampaign")} className="scroll-mt-24 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      {phase === "success" ? (
        <div className="py-3 text-center" role="status" aria-live="polite">
          <div className="animate-[bounce_1s_ease-in-out_1]"><ConfettiMark /></div>
          <h2 className="mt-5 text-2xl font-bold text-slate-900">{t("donationConfirmed")}</h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">{t("thankYou")}</p>
          <p className="mt-4 inline-flex items-center gap-2 rounded-full bg-emerald-50 px-4 py-2 text-sm font-semibold text-emerald-900"><Check size={16} aria-hidden="true" /> Payment verified by {paymentProvider === "mpesa" ? "M-Pesa" : paymentProvider === "payhero" ? "PayHero" : "Pesapal"}</p>
        </div>
      ) : phase === "failure" ? (
        <div className="py-3 text-center" role="alert">
          <span className="mx-auto grid size-12 place-items-center rounded-full bg-rose-50 text-rose-700"><CircleAlert size={24} aria-hidden="true" /></span>
          <h2 className="mt-4 text-xl font-bold text-slate-900">{t("donationFailed")}</h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">The provider reported that this payment failed. You can try again with a new payment request.</p>
          <button type="button" onClick={retryDonation} className="mt-5 min-h-11 rounded-xl bg-slate-900 px-5 text-sm font-semibold text-white hover:bg-slate-700">{t("retryDonation")}</button>
        </div>
      ) : phase === "waiting" ? (
        <div className="py-4 text-center" role="status" aria-live="polite">
          <span className="mx-auto grid size-14 place-items-center rounded-full bg-emerald-50 text-emerald-800"><Smartphone size={25} aria-hidden="true" /></span>
          <h2 className="mt-4 text-xl font-bold text-slate-900">{t("checkPhone")}</h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">{paymentProvider === "pesapal" ? "Waiting for Pesapal to verify your payment." : `Approve the ${paymentProvider === "payhero" ? "PayHero" : "M-Pesa"} prompt to finish your donation.`}</p>
          <div className="mx-auto mt-5 flex max-w-xs items-center justify-center gap-2 text-sm font-medium text-emerald-800"><span className="size-2 animate-pulse rounded-full bg-emerald-600" /> {t("waitingPayment")}</div>
          <p className="mt-3 text-xs leading-5 text-slate-500">{statusMessage || "Checking the server for your verified payment status…"}</p>
          <p className="mt-3 text-xs text-slate-400">This may take a minute. Do not send another payment while this request is pending.</p>
        </div>
      ) : (
        <>
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-emerald-700">{t("makeDifference")}</p>
              <h2 className="mt-2 text-xl font-semibold text-slate-900">{t("supportCampaign")}</h2>
            </div>
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-emerald-50 text-emerald-700"><Smartphone size={19} aria-hidden="true" /></span>
          </div>

          {!isLoaded ? <p className="mt-5 text-sm text-slate-500">Loading secure checkout…</p> : !isSignedIn ? (
            <div className="mt-5">
              <p className="text-sm leading-6 text-slate-600">Sign in to make a secure donation through M-Pesa, PayHero, or card checkout.</p>
              <Link href={`/sign-in?redirect_url=${encodeURIComponent(`/fundraising/${slug}#donate`)}`} className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-xl bg-slate-900 px-4 text-sm font-semibold text-white hover:bg-slate-700">
                Sign in to donate <ArrowRight size={16} aria-hidden="true" />
              </Link>
            </div>
          ) : (
            <form onSubmit={startDonation} className="mt-5 space-y-4">
              <fieldset>
                <legend className="mb-2 text-sm font-medium text-slate-700">{t("chooseAmount")}</legend>
                <div className="grid grid-cols-4 gap-2">
                  {presets.map((preset) => (
                    <button key={preset} type="button" onClick={() => setAmount(String(preset))} aria-pressed={amount === String(preset)} className={`min-h-10 rounded-lg border px-2 text-sm font-semibold ${amount === String(preset) ? "border-emerald-700 bg-emerald-50 text-emerald-800" : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"}`}>
                      {preset.toLocaleString("en-KE")}
                    </button>
                  ))}
                </div>
                <label className="mt-3 block text-sm font-medium text-slate-700" htmlFor="donation-amount">{t("customAmount")}</label>
                <input id="donation-amount" type="number" inputMode="numeric" min="10" max="10000000" step="1" required value={amount} onChange={(event) => setAmount(event.target.value)} className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 px-3 text-base outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-100" />
              </fieldset>

              {paymentProvider === "mpesa" ? (
                <label className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700">
                  <input type="checkbox" checked={isMonthly} onChange={(event) => { setIsMonthly(event.target.checked); if (event.target.checked) setSmsConsent(false); }} className="mt-0.5 size-4 shrink-0 rounded border-slate-300 accent-emerald-700" />
                  <span><strong className="block text-slate-900">{t("monthlyDonation")}</strong><span className="mt-1 block text-xs leading-5 text-slate-600">{t("monthlyDonationDetails")}</span></span>
                </label>
              ) : null}

              <fieldset>
                <legend className="mb-2 text-sm font-medium text-slate-700">{t("paymentMethod")}</legend>
                <div className="grid grid-cols-3 gap-2">
                  <button type="button" onClick={() => setPaymentProvider("mpesa")} aria-pressed={paymentProvider === "mpesa"} className={`min-h-10 rounded-lg border text-sm font-semibold ${paymentProvider === "mpesa" ? "border-emerald-700 bg-emerald-50 text-emerald-800" : "border-slate-200 text-slate-700 hover:bg-slate-50"}`}>M-Pesa</button>
                  <button type="button" onClick={() => setPaymentProvider("pesapal")} aria-pressed={paymentProvider === "pesapal"} className={`min-h-10 rounded-lg border text-sm font-semibold ${paymentProvider === "pesapal" ? "border-emerald-700 bg-emerald-50 text-emerald-800" : "border-slate-200 text-slate-700 hover:bg-slate-50"}`}>Card / Pesapal</button>
                  <button type="button" onClick={() => setPaymentProvider("payhero")} aria-pressed={paymentProvider === "payhero"} className={`min-h-10 rounded-lg border text-sm font-semibold ${paymentProvider === "payhero" ? "border-emerald-700 bg-emerald-50 text-emerald-800" : "border-slate-200 text-slate-700 hover:bg-slate-50"}`}>PayHero</button>
                </div>
              </fieldset>

              <div>
                <label className="block text-sm font-medium text-slate-700" htmlFor="donation-phone">{t("phoneNumber")} {paymentProvider === "mpesa" || paymentProvider === "payhero" ? `(${t("required")})` : `(${t("optional")})`}</label>
                <input id="donation-phone" type="tel" inputMode="tel" autoComplete="tel" value={phone} onChange={(event) => setPhone(formatKenyanPhone(event.target.value))} required={paymentProvider === "mpesa" || paymentProvider === "payhero"} placeholder="0712 345 678" className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 px-3 text-base outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-100" />
              </div>
              {!isMonthly && <label className="flex items-start gap-3 text-sm text-slate-700">
                <input type="checkbox" checked={smsConsent} onChange={(event) => setSmsConsent(event.target.checked)} className="mt-0.5 size-4 shrink-0 rounded border-slate-300 accent-emerald-700" />
                <span>{t("smsConsent")}</span>
              </label>}
              {!isMonthly && <label className="flex items-start gap-3 text-sm text-slate-700">
                <input type="checkbox" checked={campaignUpdatesConsent} onChange={(event) => setCampaignUpdatesConsent(event.target.checked)} className="mt-0.5 size-4 shrink-0 rounded border-slate-300 accent-emerald-700" />
                <span>{t("emailUpdatesConsent")}</span>
              </label>}
              <div>
                <label className="block text-sm font-medium text-slate-700" htmlFor="donation-email">{t("emailAddress")}</label>
                <input id="donation-email" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 px-3 text-base outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-100" />
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-sm font-medium text-slate-700" htmlFor="donation-message">{t("optionalMessage")}</label>
                  <textarea id="donation-message" maxLength={280} rows={2} value={donorMessage} onChange={(event) => setDonorMessage(event.target.value)} className="mt-1 w-full resize-y rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-100" placeholder="Add a note of support" />
                  <p className="mt-1 text-right text-xs text-slate-500">{donorMessage.length}/280</p>
                </div>
                <label className="flex items-center gap-3 text-sm text-slate-700">
                  <input type="checkbox" checked={isAnonymous} onChange={(event) => { setIsAnonymous(event.target.checked); if (event.target.checked) setShowInLeaderboard(false); }} className="size-4 rounded border-slate-300 accent-emerald-700" />
                  {t("anonymousDonation")}
                </label>
                <label className={`flex items-center gap-3 text-sm ${isAnonymous ? "text-slate-400" : "text-slate-700"}`}>
                  <input type="checkbox" checked={showInLeaderboard} disabled={isAnonymous} onChange={(event) => setShowInLeaderboard(event.target.checked)} className="size-4 rounded border-slate-300 accent-emerald-700" />
                  {t("leaderboardOptIn")}
                </label>
              </div>

              <fieldset className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <legend className="px-1 text-sm font-semibold text-slate-800">{t("feeBreakdown")}</legend>
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between gap-3"><span className="text-slate-600">{t("yourDonation")}</span><span>KES {formatKes(amount ? Number(amount) * 100 : 0, locale)}</span></div>
                  <div className="flex justify-between gap-3"><span className="text-slate-600">{t("platformFee")}</span><span>KES {formatKes(quote.platformFeeCents, locale)}</span></div>
                  <div className="flex justify-between gap-3"><span className="text-slate-600">{paymentProvider === "mpesa" ? "M-Pesa" : paymentProvider === "payhero" ? "PayHero" : "Pesapal"} {t("providerFee")}</span><span>KES {formatKes(quote.providerFeeCents, locale)}</span></div>
                  <label className="flex items-start gap-2 border-t border-slate-200 pt-2 text-slate-700">
                    <input type="checkbox" checked={coverFees} onChange={(event) => setCoverFees(event.target.checked)} className="mt-0.5 size-4 shrink-0 rounded border-slate-300 accent-emerald-700" />
                    <span>{t("coverFees")}</span>
                  </label>
                  <div className="flex justify-between gap-3 border-t border-slate-200 pt-2 font-semibold text-slate-900"><span>{t("beneficiaryReceives")}</span><span>KES {formatKes(quote.beneficiaryAmountCents, locale)}</span></div>
                  <div className="flex justify-between gap-3 text-base font-bold text-emerald-900"><span>{t("youPay")}</span><span>KES {formatKes(quote.chargeAmountCents, locale)}</span></div>
                </div>
              </fieldset>

              {error ? <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p> : null}
              <PaymentAvailability><button type="submit" disabled={isSubmitting} className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 px-5 text-sm font-bold text-white transition hover:bg-emerald-800 disabled:cursor-wait disabled:opacity-60">
                {isSubmitting ? t("startSecureCheckout") : paymentProvider === "mpesa" || paymentProvider === "payhero" ? t("sendMpesaPrompt") : t("continueToPay", { amount: formatKes(quote.chargeAmountCents, locale) })}
                {!isSubmitting ? <ArrowRight size={17} aria-hidden="true" /> : null}
              </button></PaymentAvailability>
              <p className="text-center text-xs leading-5 text-slate-500">Fee rates use the configured fundraising policy; provider fees may vary by account tariff.</p>
            </form>
          )}
        </>
      )}
    </section>
  );
}
