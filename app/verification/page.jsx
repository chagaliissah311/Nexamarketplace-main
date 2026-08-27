"use client";

import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { uploadToImageKit } from "@/lib/imageKitClientUpload";
import { StoreVerifiedBadge } from "@/components/VerifiedBadge";

const MAX_DOCUMENT_BYTES = 15 * 1024 * 1024;
const ACCEPTED_DOCUMENT_TYPES = ["application/pdf", "image/jpeg", "image/png", "image/webp"];

export default function VerificationPage() {
  const [current, setCurrent] = useState(null);
  const [eligible, setEligible] = useState(null);
  const [allowedTypes, setAllowedTypes] = useState([]);
  const [busy, setBusy] = useState(false);
  const [document, setDocument] = useState(null);
  const [form, setForm] = useState({ profileType: "", legalName: "", phone: "" });

  useEffect(() => {
    fetch("/api/user/verification")
      .then((response) => response.json())
      .then((data) => {
        const verification = data.verification || null;
        const types = data.allowedTypes || [];
        setCurrent(verification);
        setEligible(Boolean(data.eligible));
        setAllowedTypes(types);
        if (verification || types.length) {
          setForm({
            profileType: types.includes(verification?.profileType) ? verification.profileType : types[0],
            legalName: verification?.metadata?.legalName || "",
            phone: verification?.metadata?.phone || "",
          });
        }
      })
      .catch(() => setEligible(false));
  }, []);

  async function submit(event) {
    event.preventDefault();
    if (!document) return toast.error("Choose a verification document");
    if (!ACCEPTED_DOCUMENT_TYPES.includes(document.type)) {
      return toast.error("Upload a PDF, JPG, PNG, or WebP document");
    }
    if (document.size > MAX_DOCUMENT_BYTES) {
      return toast.error("The document must be 15 MB or smaller");
    }

    setBusy(true);
    try {
      const uploaded = await uploadToImageKit(document, "/verification-documents");
      const response = await fetch("/api/user/verification", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, documentUrl: uploaded.url }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Submission failed");
      setCurrent(data.verification);
      setDocument(null);
      toast.success("Verification submitted");
    } catch (error) {
      toast.error(error.message || "Submission failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto max-w-2xl px-4 py-10">
      <h1 className="text-3xl font-bold">Profile verification</h1>
      <p className="mt-2 text-sm text-slate-500">
        Verification shows what NexaAfriqa has checked; it is not a legal guarantee.
      </p>
      {eligible === false && (
        <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-5 text-sm text-slate-600">
          Verification becomes available after you create a store or are approved for a contributor publishing portal.
        </div>
      )}
      {eligible && current && (
        <div className="mt-5 rounded-xl border bg-slate-50 p-4 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <strong>Status:</strong> {current.identityStatus} · {current.profileType}
            <StoreVerifiedBadge verification={current} />
          </div>
          {current.identityStatus === "APPROVED" && (
            <p className="mt-2 text-slate-600">Your verified badge is now shown to shoppers on your store and products.</p>
          )}
        </div>
      )}
      {eligible && current?.identityStatus !== "APPROVED" && <form onSubmit={submit} className="mt-6 space-y-4 rounded-2xl border bg-white p-6">
        <label className="block text-sm font-medium">
          Account type
          <select value={form.profileType} onChange={(event) => setForm({ ...form, profileType: event.target.value })} className="mt-1 w-full rounded-lg border px-3 py-2">
            {allowedTypes.map((value) => <option key={value}>{value.replace("_", " ")}</option>)}
          </select>
        </label>
        <label className="block text-sm font-medium">
          Legal name
          <input required value={form.legalName} onChange={(event) => setForm({ ...form, legalName: event.target.value })} className="mt-1 w-full rounded-lg border px-3 py-2" />
        </label>
        <label className="block text-sm font-medium">
          Phone
          <input required type="tel" value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} className="mt-1 w-full rounded-lg border px-3 py-2" />
        </label>
        <label className="block text-sm font-medium">
          Verification document
          <input
            required
            type="file"
            accept="application/pdf,image/jpeg,image/png,image/webp"
            onChange={(event) => setDocument(event.target.files?.[0] || null)}
            className="mt-1 block w-full rounded-lg border px-3 py-2 text-sm file:mr-3 file:rounded-md file:border-0 file:bg-slate-100 file:px-3 file:py-2 file:font-medium"
          />
          <span className="mt-1 block text-xs text-slate-500">
            PDF, JPG, PNG, or WebP, up to 15 MB. The secure HTTPS URL is created automatically.
          </span>
        </label>
        <button disabled={busy} className="w-full rounded-lg bg-slate-900 py-2.5 font-semibold text-white disabled:opacity-50">
          {busy ? "Uploading and submitting…" : "Submit for review"}
        </button>
      </form>}
    </main>
  );
}
