"use client";

import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { uploadToImageKit } from "@/lib/imageKitClientUpload";
import { StoreVerifiedBadge } from "@/components/VerifiedBadge";
import AsyncState from "@/components/ui/AsyncState";

const MAX_DOCUMENT_BYTES = 15 * 1024 * 1024;
const ACCEPTED_DOCUMENT_TYPES = ["application/pdf", "image/jpeg", "image/png", "image/webp"];

export default function VerificationPage() {
  const [current, setCurrent] = useState(null);
  const [eligible, setEligible] = useState(null);
  const [allowedTypes, setAllowedTypes] = useState([]);
  const [loadError, setLoadError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [document, setDocument] = useState(null);
  const [form, setForm] = useState({ profileType: "", legalName: "", phone: "" });

  useEffect(() => {
    fetch("/api/user/verification")
      .then((response) => {
        if (!response.ok) throw new Error("Unable to load verification");
        return response.json();
      })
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
      .catch(() => setLoadError(true));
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
      const uploaded = await uploadToImageKit(document, "/verification-documents", { privateFile: true });
      if (!uploaded.fileId || !uploaded.filePath) {
        throw new Error("The document upload did not return a valid private file. Please try again.");
      }
      const response = await fetch("/api/user/verification", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          documentFileId: uploaded.fileId,
          documentFilePath: uploaded.filePath,
        }),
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
      {eligible === null && !loadError && <div className="mt-6"><AsyncState type="loading" title="Loading verification" message="Checking your publishing-account eligibility." /></div>}
      {loadError && <div className="mt-6"><AsyncState type="error" title="Verification unavailable" message="We could not load your verification details. Refresh the page and try again." /></div>}
      {eligible === false && (
        <div className="ui-status mt-6 text-slate-600">
          Verification becomes available after you create a store or are approved for a contributor publishing portal.
        </div>
      )}
      {eligible && current && (
        <div className={`ui-status mt-5 ${current.identityStatus === "APPROVED" ? "ui-status-success" : current.identityStatus === "REJECTED" ? "ui-status-danger" : "ui-status-warning"}`}>
          <div className="flex flex-wrap items-center gap-2">
            <strong>Status:</strong> {current.identityStatus} · {current.profileType}
            <StoreVerifiedBadge verification={current} />
          </div>
          {current.identityStatus === "APPROVED" && (
            <p className="mt-2 text-slate-600">Your verified badge is now shown to shoppers on your store and products.</p>
          )}
          {current.identityStatus === "PENDING" && <p className="mt-2">Your documents are awaiting an administrator review.</p>}
          {current.identityStatus === "REJECTED" && <p className="mt-2">{current.auditLogs?.[0]?.reason || "Your application needs changes."} Update the details below and submit a new private document.</p>}
        </div>
      )}
      {eligible && (!current || current.identityStatus === "REJECTED") && <form onSubmit={submit} className="ui-card mt-6 space-y-5 p-6">
        <label className="ui-label">
          Account type
          <select value={form.profileType} onChange={(event) => setForm({ ...form, profileType: event.target.value })} className="ui-input">
            {allowedTypes.map((value) => <option key={value} value={value}>{value.replaceAll("_", " ")}</option>)}
          </select>
        </label>
        <label className="ui-label">
          Legal name
          <input required value={form.legalName} onChange={(event) => setForm({ ...form, legalName: event.target.value })} className="ui-input" />
        </label>
        <label className="ui-label">
          Phone
          <input required type="tel" value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} className="ui-input" />
        </label>
        <label className="ui-label">
          Verification document
          <input
            required
            type="file"
            accept="application/pdf,image/jpeg,image/png,image/webp"
            onChange={(event) => setDocument(event.target.files?.[0] || null)}
            className="ui-input block text-sm file:mr-3 file:rounded-md file:border-0 file:bg-slate-100 file:px-3 file:py-2 file:font-medium"
          />
          <span className="mt-1 block text-xs text-slate-500">
            PDF, JPG, PNG, or WebP, up to 15 MB. The secure HTTPS URL is created automatically.
          </span>
        </label>
        <button disabled={busy} className="ui-button ui-button-primary w-full">
          {busy ? "Uploading and submitting…" : "Submit for review"}
        </button>
      </form>}
    </main>
  );
}
