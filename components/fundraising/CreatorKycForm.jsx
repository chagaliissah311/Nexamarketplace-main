'use client';

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@clerk/nextjs";
import { ArrowLeft, Check, FileUp, LoaderCircle, ShieldCheck } from "lucide-react";

const documentFields = [
  { kind: "id_document", label: "National ID / passport", accept: "image/jpeg,image/png,image/webp,application/pdf" },
  { kind: "selfie", label: "Selfie holding your ID", accept: "image/jpeg,image/png,image/webp" },
  { kind: "beneficiary_proof", label: "Proof you can represent the beneficiary", accept: "image/jpeg,image/png,image/webp,application/pdf" },
];

export default function CreatorKycForm() {
  const { isLoaded, isSignedIn } = useAuth();
  const [submission, setSubmission] = useState(null);
  const [idNumber, setIdNumber] = useState("");
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [phoneVerified, setPhoneVerified] = useState(false);
  const [phoneCodeDisplayed, setPhoneCodeDisplayed] = useState(false);
  const [displayedCode, setDisplayedCode] = useState("");
  const [files, setFiles] = useState({});
  const [isSendingCode, setIsSendingCode] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!isLoaded || !isSignedIn) return;
    fetch("/api/fundraising/kyc", { cache: "no-store" })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Unable to load KYC status");
        setSubmission(result.submission);
      })
      .catch((caughtError) => setError(caughtError.message));
  }, [isLoaded, isSignedIn]);

  async function sendCode() {
    setError("");
    setMessage("");
    setDisplayedCode("");
    setIsSendingCode(true);
    try {
      const response = await fetch("/api/fundraising/kyc/phone/send", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ phone }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Unable to send verification code");
      if (result.debugCode) {
        setPhoneCodeDisplayed(true);
        setDisplayedCode(String(result.debugCode));
      } else {
        setPhoneCodeDisplayed(false);
        setMessage(`A code was sent to the number ending in ${result.phoneLastFour}.`);
      }
    } catch (caughtError) {
      setError(caughtError.message);
    } finally {
      setIsSendingCode(false);
    }
  }

  async function verifyCode() {
    setError("");
    setIsVerifying(true);
    try {
      const response = await fetch("/api/fundraising/kyc/phone/verify", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ phone, code: otp }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Unable to verify phone");
      setPhoneVerified(true);
      setDisplayedCode("");
      setMessage(phoneCodeDisplayed ? "Code accepted. Your phone number has not been confirmed by SMS." : "Phone number verified.");
    } catch (caughtError) {
      setError(caughtError.message);
    } finally {
      setIsVerifying(false);
    }
  }

  async function uploadFile(kind, file) {
    if (!file) return;
    setError("");
    const authResponse = await fetch("/api/fundraising/kyc/upload", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind, contentType: file.type, size: file.size }),
    });
    const upload = await authResponse.json();
    if (!authResponse.ok) throw new Error(upload.error || "Unable to authorize private upload");
    const response = await fetch(upload.uploadUrl, {
      method: "PUT",
      headers: upload.requiredHeaders,
      body: file,
    });
    if (!response.ok) throw new Error("Private document upload failed");
    setFiles((current) => ({ ...current, [kind]: upload.storageKey }));
  }

  async function submitKyc(event) {
    event.preventDefault();
    setError("");
    setIsSubmitting(true);
    try {
      const response = await fetch("/api/fundraising/kyc", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idNumber, phone, files }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "KYC submission failed");
      setSubmission(result.submission);
      setIdNumber("");
      setMessage("Your verification is in the review queue.");
    } catch (caughtError) {
      setError(caughtError.message);
    } finally {
      setIsSubmitting(false);
    }
  }

  if (!isLoaded) return <main className="mx-auto max-w-3xl px-4 py-12"><div className="h-80 animate-pulse rounded-2xl bg-slate-100" /></main>;
  if (!isSignedIn) return <main className="mx-auto max-w-3xl px-4 py-12"><p className="rounded-xl border border-slate-200 bg-white p-6">Sign in to verify your fundraiser and enable payouts.</p></main>;

  return (
    <main className="min-h-screen bg-[#f7f8f4] px-4 py-8 text-slate-900 sm:py-12">
      <div className="mx-auto max-w-3xl">
        <Link href="/fundraising/create" className="inline-flex items-center gap-2 text-sm font-semibold text-emerald-800"><ArrowLeft size={16} /> Campaign setup</Link>
        <div className="mt-5 flex items-start gap-4 border-b border-slate-200 pb-6">
          <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-emerald-100 text-emerald-900"><ShieldCheck size={25} aria-hidden="true" /></span>
          <div><p className="text-xs font-bold uppercase tracking-[0.16em] text-emerald-800">Creator verification</p><h1 className="mt-1 text-3xl font-bold">Verify your identity</h1><p className="mt-2 text-sm leading-6 text-slate-600">Payouts are enabled after your identity, phone, and beneficiary documents are reviewed. Documents are private and only available to authorized admins.</p></div>
        </div>

        {submission ? (
          <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-6">
            <p className="text-sm text-slate-500">Application status</p>
            <p className="mt-1 text-xl font-bold capitalize text-slate-900">{submission.status.replaceAll("_", " ")}</p>
            {submission.reviewNote ? <p className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">{submission.reviewNote}</p> : null}
            {submission.status === "pending" || submission.status === "approved" ? <p className="mt-3 text-sm text-slate-600">{submission.status === "pending" ? "Your documents are being reviewed." : "Your creator profile is verified for payouts."}</p> : null}
            {submission.status === "rejected" || submission.status === "needs_more_info" ? <button type="button" onClick={() => { setSubmission(null); setPhoneVerified(false); setFiles({}); }} className="mt-4 min-h-10 rounded-lg bg-slate-900 px-4 text-sm font-semibold text-white">Submit updated documents</button> : null}
          </section>
        ) : (
          <form onSubmit={submitKyc} className="mt-6 space-y-6 rounded-2xl border border-slate-200 bg-white p-5 sm:p-7">
            <div>
              <label htmlFor="kyc-id-number" className="block text-sm font-semibold text-slate-800">National ID / passport number</label>
              <input id="kyc-id-number" autoComplete="off" value={idNumber} onChange={(event) => setIdNumber(event.target.value)} required minLength={6} maxLength={16} className="mt-2 min-h-11 w-full rounded-lg border border-slate-300 px-3 text-base outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-100" />
              <p className="mt-1 text-xs text-slate-500">Encrypted before storage. Admins see only the last four digits.</p>
            </div>

            <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
              <div><label htmlFor="kyc-phone" className="block text-sm font-semibold text-slate-800">Kenyan phone number</label><input id="kyc-phone" type="tel" autoComplete="tel" value={phone} onChange={(event) => { setPhone(event.target.value); setPhoneVerified(false); setPhoneCodeDisplayed(false); setDisplayedCode(""); setOtp(""); }} placeholder="0712 345 678" required className="mt-2 min-h-11 w-full rounded-lg border border-slate-300 px-3 text-base outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-100" /></div>
              <button type="button" onClick={sendCode} disabled={isSendingCode || !phone} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-slate-300 px-4 text-sm font-semibold text-slate-800 disabled:opacity-50">{isSendingCode ? <LoaderCircle className="animate-spin" size={16} /> : null}Send code</button>
            </div>
            {displayedCode ? <div role="status" className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-left text-amber-950"><p className="text-sm font-semibold">Your verification code (no SMS sent)</p><p className="mt-2 font-mono text-3xl font-bold tracking-[0.3em]">{displayedCode}</p><p className="mt-2 text-sm">This on-screen code does not confirm ownership of the phone number.</p></div> : null}
            {!phoneVerified ? <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end"><div><label htmlFor="kyc-otp" className="block text-sm font-semibold text-slate-800">Verification code</label><input id="kyc-otp" inputMode="numeric" autoComplete="one-time-code" value={otp} onChange={(event) => setOtp(event.target.value.replace(/\D/g, "").slice(0, 6))} maxLength={6} className="mt-2 min-h-11 w-full rounded-lg border border-slate-300 px-3 text-base tracking-[0.25em] outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-100" /></div><button type="button" onClick={verifyCode} disabled={isVerifying || otp.length !== 6} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 text-sm font-semibold text-white disabled:opacity-50">{isVerifying ? <LoaderCircle className="animate-spin" size={16} /> : null}Verify phone</button></div> : <p className="inline-flex items-center gap-2 text-sm font-semibold text-emerald-800"><Check size={17} /> {phoneCodeDisplayed ? "Code accepted; phone not confirmed" : "Phone verified"}</p>}

            <div className="space-y-4">
              {documentFields.map((field) => (
                <label key={field.kind} className="block rounded-xl border border-dashed border-slate-300 p-4 hover:border-emerald-600">
                  <span className="flex items-center gap-2 text-sm font-semibold text-slate-800"><FileUp size={17} className="text-emerald-800" />{field.label}</span>
                  <input type="file" accept={field.accept} required={!files[field.kind]} onChange={async (event) => { try { await uploadFile(field.kind, event.target.files?.[0]); } catch (caughtError) { setError(caughtError.message); } }} className="mt-3 block w-full text-sm text-slate-600 file:mr-3 file:min-h-9 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:text-xs file:font-semibold" />
                  <span className="mt-2 block text-xs text-slate-500">{files[field.kind] ? "Uploaded to private storage" : "Private upload · JPG, PNG, WebP or PDF · Max 10 MB"}</span>
                </label>
              ))}
            </div>

            {error ? <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800">{error}</p> : null}
            {message ? <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{message}</p> : null}
            <button type="submit" disabled={isSubmitting || !phoneVerified || documentFields.some((field) => !files[field.kind])} className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-800 px-5 text-sm font-bold text-white hover:bg-emerald-900 disabled:cursor-not-allowed disabled:opacity-50">{isSubmitting ? <LoaderCircle className="animate-spin" size={17} /> : null}Submit KYC for review</button>
          </form>
        )}
      </div>
    </main>
  );
}