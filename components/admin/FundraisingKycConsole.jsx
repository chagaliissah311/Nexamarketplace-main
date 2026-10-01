'use client';

import { useEffect, useState } from "react";
import Link from "next/link";
import { Check, FileKey2, LoaderCircle, RotateCcw, X } from "lucide-react";

const documentKinds = [["id_document", "Identity document"], ["selfie", "Selfie"], ["beneficiary_proof", "Beneficiary proof"]];

export default function FundraisingKycConsole() {
  const [submissions, setSubmissions] = useState([]);
  const [notes, setNotes] = useState({});
  const [phoneConfirmations, setPhoneConfirmations] = useState({});
  const [isLoading, setIsLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState("");

  async function loadQueue() {
    try {
      const response = await fetch("/api/admin/fundraising/kyc?status=pending", { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Unable to load KYC queue");
      setSubmissions(result.submissions || []);
    } catch (caughtError) {
      setError(caughtError.message);
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => { loadQueue(); }, []);

  async function decide(submissionId, status) {
    setBusyId(submissionId);
    setError("");
    try {
      const response = await fetch("/api/admin/fundraising/kyc", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          submissionId,
          status,
          reviewNote: notes[submissionId] || "",
          phoneManuallyVerified: phoneConfirmations[submissionId] === true,
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "KYC review failed");
      setSubmissions((current) => current.filter((submission) => submission.id !== submissionId));
    } catch (caughtError) {
      setError(caughtError.message);
    } finally {
      setBusyId(null);
    }
  }

  if (isLoading) return <div className="h-64 animate-pulse rounded-2xl bg-slate-100" />;
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-slate-200 pb-5"><div><p className="text-xs font-bold uppercase tracking-[0.16em] text-emerald-800">Fundraising</p><h1 className="mt-1 text-2xl font-bold">Creator KYC</h1></div><Link href="/admin/fundraising" className="text-sm font-semibold text-emerald-800 hover:underline">Campaign moderation</Link></div>
      {error ? <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{error}</p> : null}
      {submissions.length ? submissions.map((submission) => (
        <article key={submission.id} className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div><span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-900">Pending</span><h2 className="mt-3 text-lg font-bold">{submission.applicant.name}</h2><p className="text-sm text-slate-600">{submission.applicant.email}</p></div>
            <div className="text-right"><p className="text-xs text-slate-500">National ID ending</p><p className="font-mono font-semibold">•••• {submission.idNumberLastFour}</p><p className="mt-1 text-xs text-slate-700">Phone: {submission.phoneNumber || "Not provided"}</p><p className="mt-1 text-xs text-emerald-800">{submission.phoneVerifiedAt ? "Verified by SMS" : submission.phoneManuallyVerifiedAt ? "Manually confirmed" : "Manual confirmation required"}</p></div>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">{documentKinds.map(([kind, label]) => <a key={kind} href={`/api/admin/fundraising/kyc/${encodeURIComponent(submission.id)}/documents?kind=${kind}`} target="_blank" rel="noreferrer" className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-slate-300 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"><FileKey2 size={14} />{label}</a>)}</div>
          {!submission.phoneVerifiedAt && !submission.phoneManuallyVerifiedAt ? <label className="mt-5 flex items-start gap-2 text-sm text-slate-800"><input type="checkbox" checked={phoneConfirmations[submission.id] === true} onChange={(event) => setPhoneConfirmations((current) => ({ ...current, [submission.id]: event.target.checked }))} className="mt-0.5 size-4 accent-emerald-800" /><span>I confirmed this phone number directly with the applicant. Required before approval can enable payouts.</span></label> : null}
          <label htmlFor={`kyc-note-${submission.id}`} className="mt-5 block text-xs font-semibold text-slate-700">Review note</label>
          <textarea id={`kyc-note-${submission.id}`} rows={2} maxLength={1000} value={notes[submission.id] || ""} onChange={(event) => setNotes((current) => ({ ...current, [submission.id]: event.target.value }))} placeholder="Required for rejection or more information" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-100" />
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" disabled={busyId === submission.id || (!submission.phoneVerifiedAt && !submission.phoneManuallyVerifiedAt && phoneConfirmations[submission.id] !== true)} onClick={() => decide(submission.id, "approved")} className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-emerald-800 px-4 text-sm font-semibold text-white hover:bg-emerald-900 disabled:opacity-50">{busyId === submission.id ? <LoaderCircle className="animate-spin" size={15} /> : <Check size={15} />}Approve</button>
            <button type="button" disabled={busyId === submission.id} onClick={() => decide(submission.id, "needs_more_info")} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-amber-300 px-4 text-sm font-semibold text-amber-900 hover:bg-amber-50 disabled:opacity-50"><RotateCcw size={15} />Request more info</button>
            <button type="button" disabled={busyId === submission.id} onClick={() => decide(submission.id, "rejected")} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-rose-200 px-4 text-sm font-semibold text-rose-800 hover:bg-rose-50 disabled:opacity-50"><X size={15} />Reject</button>
          </div>
        </article>
      )) : <div className="border-y border-slate-200 py-12 text-center"><p className="font-semibold text-slate-900">No KYC submissions waiting for review</p></div>}
    </div>
  );
}