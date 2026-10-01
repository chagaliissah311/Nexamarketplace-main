'use client';
import { useState } from "react";
import { useRouter } from "next/navigation";
import { updateCampaignAction } from "@/app/actions/fundraising";
import BeneficiaryPhotoUpload from "./BeneficiaryPhotoUpload";
export default function BeneficiaryPhotoEditor({ campaignId, initialUrl }) {
  const [photo, setPhoto] = useState({ url: initialUrl || "", fileId: undefined });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const router = useRouter();
  async function save() {
    setBusy(true); setMessage("");
    try { await updateCampaignAction(campaignId, { beneficiaryPhotoFileId: photo.fileId }); setMessage("Photo saved to draft."); router.refresh(); }
    catch (error) { setMessage(error.message || "Unable to save photo."); } finally { setBusy(false); }
  }
  return <details className="mt-4"><summary className="cursor-pointer font-semibold">Add or replace beneficiary photo</summary><div className="mt-3"><BeneficiaryPhotoUpload value={photo.url} onChange={setPhoto} onBusyChange={setBusy} /><button type="button" disabled={busy || photo.fileId === undefined} onClick={save} className="mt-3 rounded-lg bg-emerald-800 px-4 py-2 text-white disabled:opacity-50">Save photo to draft</button><p role="status" className="mt-2 text-sm">{message}</p></div></details>;
}
