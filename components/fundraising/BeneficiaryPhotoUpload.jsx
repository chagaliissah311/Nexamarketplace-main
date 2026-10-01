'use client';
import Image from "next/image";
import { useState } from "react";
import { useAuth } from "@clerk/nextjs";
import { uploadToImageKit } from "@/lib/imageKitClientUpload";

export default function BeneficiaryPhotoUpload({ value, onChange, onBusyChange }) {
  const { userId } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function upload(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    setError("");
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 5 * 1024 * 1024 || !file.size) {
      setError("Choose a JPG, PNG or WebP photo, up to 5 MB."); return;
    }
    if (!userId) { setError("Sign in before uploading a photo."); return; }
    setBusy(true); onBusyChange?.(true);
    try {
      const result = await uploadToImageKit(file, `/fundraising/beneficiaries/${userId}`);
      onChange({ url: result.url, fileId: result.fileId });
    } catch (caught) { setError(caught.message || "Photo upload failed. Please try again."); }
    finally { setBusy(false); onBusyChange?.(false); event.target.value = ""; }
  }
  return <fieldset className="rounded-xl border border-slate-200 p-4"><legend className="px-2 font-semibold">Beneficiary photo</legend><p className="mb-3 text-sm text-slate-600">Show well-wishers who they are supporting. This photo will be public. Upload it only with the beneficiary’s permission; use a guardian’s permission for a child. Do not upload ID documents here.</p>{value && <Image src={value} alt="Beneficiary photo preview" width={240} height={240} className="mb-3 aspect-square rounded-xl object-cover" />}<label className="block text-sm font-medium">{value ? "Replace photo" : "Upload a photo"}<input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={upload} className="mt-2 block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-emerald-50 file:px-3 file:py-2" /></label><p className="mt-2 text-xs text-slate-500">JPG, PNG or WebP · up to 5 MB</p>{value && <button type="button" disabled={busy} onClick={() => onChange({ url: "", fileId: "" })} className="mt-3 text-sm text-rose-800 underline">Remove photo</button>}{busy && <p role="status" className="mt-2 text-sm">Uploading beneficiary photo…</p>}{error && <p role="alert" className="mt-2 text-sm text-rose-800">{error}</p>}</fieldset>;
}
