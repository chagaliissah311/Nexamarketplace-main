'use client';

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@clerk/nextjs";
import { ArrowLeft, Check, FileUp, LoaderCircle, ShieldCheck } from "lucide-react";
import { KYC_RELAY_MAX_BYTES, KYC_RELAY_MAX_LABEL } from "@/lib/kycUpload.shared";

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
  const [files, setFiles] = useState({});
  const [uploading, setUploading] = useState({});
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

  async function uploadFile(kind, file) {
    if (!file) return;
    setError("");
    if (file.size <= 0 || file.size > KYC_RELAY_MAX_BYTES) throw new Error(`Choose a document smaller than ${KYC_RELAY_MAX_LABEL}.`);
    if (!documentFields.find((field) => field.kind === kind)?.accept.split(",").includes(file.type)) throw new Error("Choose a JPG, PNG, WebP or an allowed PDF document.");
    setUploading((current) => ({ ...current, [kind]: true }));
    setFiles((current) => { const next = { ...current }; delete next[kind]; return next; });
    try {
      const body = new FormData();
      body.append("kind", kind); body.append("file", file);
      const response = await fetch("/api/fundraising/kyc/upload", { method: "POST", body });
      const upload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(upload.error || (response.status === 413 ? "Choose a document smaller than 4 MB." : "Private document upload failed. Please try again."));
      setFiles((current) => ({ ...current, [kind]: upload.storageKey }));
    } catch (caught) {
      if (caught instanceof TypeError) throw new Error("Could not reach the upload service. Check your connection and try again.");
      throw caught;
    } finally { setUploading((current) => ({ ...current, [kind]: false })); }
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
          <div><p className="text-xs font-bold uppercase tracking-[0.16em] text-emerald-800">Creator verification</p><h1 className="mt-1 text-3xl font-bold">Verify your identity</h1><p className="mt-2 text-sm leading-6 text-slate-600">Payouts are enabled after an admin reviews your identity, phone number, and beneficiary documents. Documents are private and only available to authorized admins.</p></div>
        </div>

        {submission ? (
          <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-6">
            <p className="text-sm text-slate-500">Application status</p>
            <p className="mt-1 text-xl font-bold capitalize text-slate-900">{submission.status.replaceAll("_", " ")}</p>
            <p className="mt-2 text-sm text-slate-600">Phone review: {submission.phoneVerifiedAt ? "Verified by SMS" : submission.phoneManuallyVerifiedAt ? "Confirmed by an admin" : "Pending admin review"}</p>
            {submission.reviewNote ? <p className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">{submission.reviewNote}</p> : null}
            {submission.status === "pending" || submission.status === "approved" ? <p className="mt-3 text-sm text-slate-600">{submission.status === "pending" ? "Your documents are being reviewed." : "Your creator profile is verified for payouts."}</p> : null}
            {submission.status === "rejected" || submission.status === "needs_more_info" ? <button type="button" onClick={() => { setSubmission(null); setFiles({}); }} className="mt-4 min-h-10 rounded-lg bg-slate-900 px-4 text-sm font-semibold text-white">Submit updated documents</button> : null}
          </section>
        ) : (
          <form onSubmit={submitKyc} className="mt-6 space-y-6 rounded-2xl border border-slate-200 bg-white p-5 sm:p-7">
            <div>
              <label htmlFor="kyc-id-number" className="block text-sm font-semibold text-slate-800">National ID / passport number</label>
              <input id="kyc-id-number" autoComplete="off" value={idNumber} onChange={(event) => setIdNumber(event.target.value)} required minLength={6} maxLength={16} className="mt-2 min-h-11 w-full rounded-lg border border-slate-300 px-3 text-base outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-100" />
              <p className="mt-1 text-xs text-slate-500">Encrypted before storage. Admins see only the last four digits.</p>
            </div>

            <div>
              <label htmlFor="kyc-phone" className="block text-sm font-semibold text-slate-800">Kenyan phone number</label>
              <input id="kyc-phone" type="tel" autoComplete="tel" value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="0712 345 678" required className="mt-2 min-h-11 w-full rounded-lg border border-slate-300 px-3 text-base outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-100" />
              <p className="mt-1 text-xs text-slate-500">An admin will review this number; an SMS code is not required.</p>
            </div>

            <div className="space-y-4">
              {documentFields.map((field) => (
                <label key={field.kind} className="block rounded-xl border border-dashed border-slate-300 p-4 hover:border-emerald-600">
                  <span className="flex items-center gap-2 text-sm font-semibold text-slate-800"><FileUp size={17} className="text-emerald-800" />{field.label}</span>
                  <input type="file" accept={field.accept} disabled={uploading[field.kind]} required={!files[field.kind]} onChange={async (event) => { try { await uploadFile(field.kind, event.target.files?.[0]); } catch (caughtError) { setError(caughtError.message); } }} className="mt-3 block w-full text-sm text-slate-600 file:mr-3 file:min-h-9 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:text-xs file:font-semibold" />
                  <span className="mt-2 block text-xs text-slate-500">{uploading[field.kind] ? "Uploading securely…" : files[field.kind] ? "Uploaded to private storage" : `Private upload · JPG, PNG, WebP or PDF · Max ${KYC_RELAY_MAX_LABEL}`}</span>
                </label>
              ))}
            </div>

            {error ? <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800">{error}</p> : null}
            {message ? <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{message}</p> : null}
            <button type="submit" disabled={isSubmitting || Object.values(uploading).some(Boolean) || documentFields.some((field) => !files[field.kind])} className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-800 px-5 text-sm font-bold text-white hover:bg-emerald-900 disabled:cursor-not-allowed disabled:opacity-50">{isSubmitting ? <LoaderCircle className="animate-spin" size={17} /> : null}Submit KYC for review</button>
          </form>
        )}
      </div>
    </main>
  );
}
